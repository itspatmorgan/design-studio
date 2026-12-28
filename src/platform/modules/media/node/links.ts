// Video, sound and very large files on the published site. A site's host may take only small files (Cloudflare: 25 MB) and
// may not answer for part of one, without which Safari plays nothing. So a build leaves these out of dist/, and importing
// one gives the address the gateway serves it at (gateway/worker.js, /play), wherever the site itself is hosted. On a
// computer, the dev server plays the file itself.
import fs from 'node:fs';
import path from 'node:path';
import { accessHint, authorization, hashFile, hostedFolderOf, readManifest, send } from './media.ts';

const PLAYED = new Set(['.mp4', '.m4v', '.mov', '.webm', '.mp3', '.m4a', '.aac', '.wav', '.ogg', '.flac']);
const MOST_CARRIED = 25 * 1000 * 1000;

/** The address a published site uses for a hosted file, or nothing when the site carries a copy: one that's neither played
 * nor over 25 MB, or a version only this computer has. */
export async function publishedAddress(gateway: string, file: string): Promise<string | undefined> {
  const folder = hostedFolderOf(file);
  if (!folder || !fs.existsSync(file)) return undefined;
  const extension = path.extname(file).toLowerCase();
  if (!PLAYED.has(extension) && fs.statSync(file).size <= MOST_CARRIED) return undefined;
  const entry = readManifest(folder).files[path.relative(folder, file).split(path.sep).join('/')];
  if (!entry || entry.sha256 !== (await hashFile(file))) return undefined;
  const res = await send(`${gateway}/links/${entry.sha256}${extension || '.bin'}`, {
    headers: await authorization(gateway),
  });
  if (!res.ok)
    throw new Error(`media: no address to publish ${path.basename(file)} at: ${res.status}. ${accessHint(res.status)}`);
  return ((await res.json()) as { address: string }).address;
}
