// What cleanup keeps and what it deletes, on a made-up history in a throwaway Git repository: a stored file stays while a
// branch, a recent commit (or the one before it), or this working copy lists it, and anything younger than keepDays stays.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { purge, reachable, sortPictures, sortStored } from './cleanup.ts';

const DAY = 24 * 60 * 60 * 1000;
const hash = (letter: string) => letter.repeat(64);

function repository() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-media-cleanup-'));
  const git = (args: string[], daysAgo = 0) =>
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.test', ...args], {
      cwd: root,
      stdio: 'pipe',
      env: {
        ...process.env,
        GIT_AUTHOR_DATE: new Date(Date.now() - daysAgo * DAY).toISOString(),
        GIT_COMMITTER_DATE: new Date(Date.now() - daysAgo * DAY).toISOString(),
      },
    });
  git(['init', '-q', '-b', 'main']);
  const folder = path.join(root, 'src/thing/hosted-media');
  const host = (files: Record<string, string>) => {
    fs.mkdirSync(folder, { recursive: true });
    const entries = Object.fromEntries(
      Object.entries(files).map(([name, letter]) => [name, { sha256: hash(letter), size: 1 }]),
    );
    fs.writeFileSync(path.join(folder, 'media.json'), JSON.stringify({ files: entries }));
  };
  const commit = (daysAgo: number) => {
    git(['add', '-A']);
    git(['commit', '-q', '-m', 'change'], daysAgo);
  };
  return { root, git, folder, host, commit, done: () => fs.rmSync(root, { recursive: true, force: true }) };
}

test('a file stays while a branch, a recent commit or this copy lists it', () => {
  const repo = repository();
  try {
    // a and b were replaced long ago: nothing reaches a, and b is replaced too.
    repo.host({ 'a.mp4': 'a' });
    repo.commit(90);
    repo.host({ 'b.mp4': 'b' });
    repo.commit(80);
    // c was used until a commit two days ago: still reachable, through that commit's parent.
    repo.host({ 'c.mp4': 'c' });
    repo.commit(60);
    repo.host({ 'd.mp4': 'd' });
    repo.commit(2);
    // e is only on another branch's tip.
    repo.git(['checkout', '-q', '-b', 'feature']);
    repo.host({ 'd.mp4': 'd', 'e.mp4': 'e' });
    repo.commit(70);
    repo.git(['checkout', '-q', 'main']);
    // f is uploaded here but not committed yet.
    repo.host({ 'd.mp4': 'd', 'f.mp4': 'f' });
    const used = reachable(repo.root, 30);
    assert.deepEqual(
      [...'abcdef'].filter(letter => used.has(hash(letter))),
      ['c', 'd', 'e', 'f'],
    );
  } finally {
    repo.done();
  }
});

test('an unused file is deleted only once it is older than keepDays', () => {
  const now = Date.parse('2026-12-07T00:00:00Z');
  const at = (days: number) => new Date(now - days * DAY).toISOString();
  const files = [
    { sha256: hash('a'), size: 1, uploaded: at(90) },
    { sha256: hash('b'), size: 1, uploaded: at(5) },
    { sha256: hash('c'), size: 1, uploaded: at(90) },
  ];
  const report = sortStored(files, new Set([hash('c')]), 30, now);
  assert.deepEqual(
    report.removable.map(f => f.sha256),
    [hash('a')],
  );
  assert.deepEqual(
    report.recent.map(f => f.sha256),
    [hash('b')],
  );
  assert.deepEqual(
    report.inUse.map(f => f.sha256),
    [hash('c')],
  );
});

test('a picture stays while a card wants its key, or until it is older than keepDays', () => {
  const now = Date.parse('2026-12-07T00:00:00Z');
  const picture = (letter: string, version: string, days: number) => ({
    name: `${hash(letter)}-${version}.webp`,
    size: 1,
    uploaded: new Date(now - days * DAY).toISOString(),
  });
  const wanted = [picture('a', 'light', 90), picture('a', 'darksmall', 90)];
  const recent = picture('b', 'light', 5);
  const unwanted = picture('c', 'light', 90);
  const report = sortPictures([...wanted, recent, unwanted], new Set([hash('a')]), 30, now);
  assert.deepEqual(report.inUse, wanted);
  assert.deepEqual(report.recent, [recent]);
  assert.deepEqual(report.removable, [unwanted]);
});

test('purge asks first, and refuses while another hosted file is the same file', async () => {
  const repo = repository();
  const options = { gateway: 'http://127.0.0.1:9', repo: 'owner/studio', keepDays: 30 };
  try {
    repo.host({ 'clip.mp4': 'a', 'copy.mp4': 'a', 'other.mp4': 'b' });
    fs.writeFileSync(path.join(repo.folder, 'other.mp4'), 'x');
    await assert.rejects(
      purge(repo.root, 'src/thing/hosted-media/clip.mp4', options, true),
      /also hosted as .*copy\.mp4/,
    );
    // Unconfirmed, it says what it would do and changes nothing.
    const { done } = await purge(repo.root, 'src/thing/hosted-media/other.mp4', options);
    assert.equal(done, false);
    assert.ok(fs.existsSync(path.join(repo.folder, 'other.mp4')));
  } finally {
    repo.done();
  }
});
