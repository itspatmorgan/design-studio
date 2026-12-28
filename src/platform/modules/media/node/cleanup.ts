// Keeping the bucket clean, so deleting a hosted file means it's gone, not kept somewhere forever.
//
// Deleting a file here drops it from its folder's media.json at once; the bucket's copy goes later, once nothing can reach
// it, the way Git clears objects nothing points to. A stored file is kept while any of these lists it:
// - a media.json at the tip of any branch, local or fetched (an open pull request's preview builds from its branch);
// - a media.json in any commit from the last `keepDays` days, or the commit before one (so a revert, or an older
//   preview, still renders for that long after a file stopped being used);
// - a media.json in this working copy, committed or not (a file uploaded on save but not committed yet).
// And a stored file younger than `keepDays` is always kept, whatever lists it, so nothing uploaded mid-change goes.
//
// `prune` reports what it would delete and deletes only when asked; the weekly cleanup workflow
// (.github/workflows/media-cleanup.yml) asks. `purge` deletes one file everywhere now, for something shared by mistake.
// Both need an Admin of the repository, or that workflow run from the default branch (gateway/worker.js).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  authorization,
  FOLDER,
  hostedFolderOf,
  hostedFolders,
  MANIFEST,
  readManifest,
  updateManifest,
  type Manifest,
} from './media.ts';

const DAY = 24 * 60 * 60 * 1000;

export type Stored = { sha256: string; size: number; uploaded: string };
export type PruneReport = {
  stored: Stored[];
  inUse: Stored[];
  /** Unused, but younger than keepDays: kept for now. */
  recent: Stored[];
  /** Unused and older than keepDays: what cleanup deletes. */
  removable: Stored[];
};

const git = (root: string, args: string[]) =>
  execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

const isManifest = (file: string) => file === `${FOLDER}/${MANIFEST}` || file.endsWith(`/${FOLDER}/${MANIFEST}`);

function hashesOf(manifest: Manifest, into: Set<string>) {
  for (const entry of Object.values(manifest.files ?? {})) into.add(entry.sha256);
}

/** Every stored file something can still reach: branch tips, recent commits and this working copy (see above). */
export function reachable(root: string, keepDays: number, now = Date.now()): Set<string> {
  if (git(root, ['rev-parse', '--is-shallow-repository']).trim() === 'true')
    throw new Error(
      'This clone is shallow, so older commits can’t be read: fetch the whole history (fetch-depth: 0) first.',
    );
  const commits = new Set(
    git(root, ['for-each-ref', '--format=%(objectname)', 'refs/heads', 'refs/remotes']).split('\n').filter(Boolean),
  );
  const since = new Date(now - keepDays * DAY).toISOString();
  for (const line of git(root, ['log', '--all', `--since=${since}`, '--format=%H %P']).split('\n')) {
    // A recent commit, and the one before it: what it replaced was in use until then.
    for (const sha of line.split(' ').filter(Boolean)) commits.add(sha);
  }
  const blobs = new Set<string>();
  for (const commit of commits) {
    for (const line of git(root, ['ls-tree', '-r', commit]).split('\n')) {
      const [meta, file] = line.split('\t');
      if (file && isManifest(file)) blobs.add(meta!.split(' ')[2]!);
    }
  }
  const hashes = new Set<string>();
  // A manifest's contents are read once however many commits share it.
  for (const blob of blobs) hashesOf(JSON.parse(git(root, ['cat-file', 'blob', blob])) as Manifest, hashes);
  for (const folder of hostedFolders(root)) hashesOf(readManifest(folder), hashes);
  return hashes;
}

async function caller(gateway: string, repo: string) {
  const res = await fetch(`${gateway}/access`, { headers: await authorization(gateway) });
  const access = (await res.json()) as { remove?: boolean };
  if (!access.remove)
    throw new Error(`Cleaning the bucket needs an Admin of ${repo}, or the cleanup workflow on the default branch.`);
}

/** What's in the bucket, every page of it. */
export async function stored(gateway: string): Promise<Stored[]> {
  const files: Stored[] = [];
  let cursor: string | null = '';
  while (cursor !== null) {
    const res: Response = await fetch(`${gateway}/files${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`, {
      headers: await authorization(gateway),
    });
    if (!res.ok) throw new Error(`Listing the bucket failed: ${res.status} ${await res.text()}`);
    const page = (await res.json()) as { files: Stored[]; cursor: string | null };
    files.push(...page.files);
    cursor = page.cursor;
  }
  return files;
}

/** Sorts what's stored into in use, recent and removable. Separate from the bucket and Git, so it can be tested alone. */
export function sortStored(files: Stored[], used: Set<string>, keepDays: number, now = Date.now()): PruneReport {
  const report: PruneReport = { stored: files, inUse: [], recent: [], removable: [] };
  for (const file of files) {
    if (used.has(file.sha256)) report.inUse.push(file);
    else if (now - Date.parse(file.uploaded) < keepDays * DAY) report.recent.push(file);
    else report.removable.push(file);
  }
  return report;
}

type Options = { gateway: string; repo: string; keepDays: number; log?: (message: string) => void };

/** Works out what nothing reaches any more, and deletes it from the bucket when `apply`. */
export async function prune(root: string, { gateway, repo, keepDays, log = console.log }: Options, apply = false) {
  await caller(gateway, repo);
  const report = sortStored(await stored(gateway), reachable(root, keepDays), keepDays);
  if (apply) {
    const remove = async (path: string) => {
      const res = await fetch(`${gateway}/${path}`, { method: 'DELETE', headers: await authorization(gateway) });
      if (!res.ok) throw new Error(`Deleting ${path} failed: ${res.status} ${await res.text()}`);
    };
    for (const file of report.removable) await remove(`files/${file.sha256}`);
    if (report.removable.length) log(`media: deleted ${count(report.removable)} nothing uses any more.`);
  }
  return report;
}

/** Deletes one hosted file everywhere now: here, from its manifest, and from the bucket. Older commits that list it will
 * find it missing. Refuses while another manifest here still uses the same file. */
export async function purge(root: string, file: string, { gateway, repo }: Options, confirmed = false) {
  const full = path.resolve(root, file);
  const folder = hostedFolderOf(full);
  if (!folder) throw new Error(`${file} isn't in a ${FOLDER}/ folder.`);
  const name = path.relative(folder, full).split(path.sep).join('/');
  const entry = readManifest(folder).files[name];
  if (!entry) throw new Error(`${file} isn't listed in its folder's ${MANIFEST}.`);
  const others = hostedFolders(root).flatMap(other =>
    Object.entries(readManifest(other).files)
      .filter(([n, e]) => e.sha256 === entry.sha256 && !(other === folder && n === name))
      .map(([n]) => path.relative(root, path.join(other, n))),
  );
  if (others.length) throw new Error(`The same file is also hosted as ${others.join(', ')}: delete those first.`);
  if (!confirmed) return { entry, done: false };
  await caller(gateway, repo);
  const res = await fetch(`${gateway}/files/${entry.sha256}`, {
    method: 'DELETE',
    headers: await authorization(gateway),
  });
  if (!res.ok) throw new Error(`Deleting it from the bucket failed: ${res.status} ${await res.text()}`);
  fs.rmSync(full, { force: true });
  updateManifest(folder, files => delete files[name]);
  return { entry, done: true };
}

export const count = (files: { size: number }[]) => {
  const bytes = files.reduce((sum, f) => sum + f.size, 0);
  return `${files.length} ${files.length === 1 ? 'file' : 'files'} (${(bytes / 1024 / 1024).toFixed(1)} MB)`;
};
