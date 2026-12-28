// Cards' pictures (src/platform/node/lib/cover-pictures.ts), kept in the bucket so each is taken once for everyone. Unlike
// hosted files they have no manifest in Git: a picture's name is the key of what it was drawn from, so the studio knows
// which ones it wants. One that can't be fetched or kept is only a picture taken again, so nothing here fails a build.
import fs from 'node:fs';
import path from 'node:path';
import type { PictureStore } from '#studio/module';
import { authorization, eachAtOnce, send } from './media.ts';

const some = (count: number) => `${count} picture${count === 1 ? '' : 's'}`;

// Each thing that's wrong is said once: the dev server asks again whenever it takes pictures.
const said = new Set<string>();
function warnOnce(out: { warn(message: string): void }, message: string) {
  if (!said.has(message)) out.warn(message);
  said.add(message);
}

/** Fetches the named pictures the bucket has into `dir`, and says how many came. */
export async function fetchPictures(
  gateway: string,
  { names, dir, out }: Parameters<PictureStore['fetch']>[0],
): Promise<number> {
  let fetched = 0;
  try {
    await eachAtOnce(names, async name => {
      const res = await send(`${gateway}/pictures/${name}`, { headers: await authorization(gateway) });
      if (res.status === 404) return;
      if (res.status === 401 || res.status === 403) throw new Error('the gateway doesn’t let this machine read them');
      if (!res.ok) throw new Error(`the gateway answered ${res.status}`);
      // Another process may be fetching the same one.
      const partial = path.join(dir, `.${process.pid}-${name}`);
      fs.writeFileSync(partial, Buffer.from(await res.arrayBuffer()));
      fs.renameSync(partial, path.join(dir, name));
      fetched++;
    });
  } catch (e) {
    warnOnce(out, `media: cards’ pictures weren’t all fetched: ${(e as Error).message}.`);
  }
  if (fetched) out.log(`media: fetched ${some(fetched)} for cards`);
  return fetched;
}

/** Keeps the named pictures from `dir` in the bucket, sending only the ones it doesn't have or that were just taken, and says
 * whether it has them all. Needs push access, or a workflow run from the default branch (gateway/worker.js). */
export async function savePictures(
  gateway: string,
  { names, dir, out, taken }: Parameters<PictureStore['save']>[0],
): Promise<boolean> {
  let sent = 0;
  let all = true;
  try {
    await eachAtOnce(names, async name => {
      const url = `${gateway}/pictures/${name}`;
      if (!taken && (await send(url, { method: 'HEAD', headers: await authorization(gateway) })).ok) return;
      const body = fs.readFileSync(path.join(dir, name));
      const res = await send(url, {
        method: 'PUT',
        headers: { ...(await authorization(gateway)), 'content-length': String(body.length) },
        body,
      });
      if (res.status === 401) throw new Error('the gateway doesn’t accept this machine’s GitHub sign-in');
      if (res.status === 403) throw new Error('keeping them for everyone needs push access to the repository');
      if (!res.ok) throw new Error(`the gateway answered ${res.status}`);
      sent++;
    });
  } catch (e) {
    all = false;
    warnOnce(out, `media: cards’ pictures are only on this machine: ${(e as Error).message}.`);
  }
  if (sent) out.log(`media: kept ${some(sent)} for everyone`);
  return all;
}
