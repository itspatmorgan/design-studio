// `pnpm media test`: whether a gateway does what Media needs of it (README.md, Another host). It says nothing about how the
// gateway is built or where its files are, so it's the test for one written for another host, and what setup runs last.
import crypto from 'node:crypto';
import { authorization } from './media.ts';

export type Access = {
  read: boolean;
  write: boolean;
  pictures: boolean;
  remove: boolean;
  public: boolean;
  version?: string;
};
export type Result = { rule: string; problem?: string /** Why this couldn't be tried from here. */; untried?: string };

type Listed = { sha256?: string; name?: string; size: number; uploaded: string };

// Always the same bytes, so testing twice leaves at most one stored copy.
const SAMPLE = Buffer.from('Design Studio tests its media gateway with this file.\n');
const hashOf = (bytes: Buffer) => crypto.createHash('sha256').update(bytes).digest('hex');

/** What the gateway says a caller may do. */
export async function readAccess(gateway: string, headers: Record<string, string> = {}): Promise<Access> {
  const res = await fetch(`${gateway}/access`, { headers });
  const said = (await res.json().catch(() => undefined)) as Record<string, unknown> | undefined;
  const whole = said && ['read', 'write', 'pictures', 'remove', 'public'].every(key => typeof said[key] === 'boolean');
  if (!res.ok || !whole)
    throw new Error(
      `GET /access should answer { read, write, pictures, remove, public }, each true or false, and answered ${res.status}.`,
    );
  return said as Access;
}

/** Tries every rule and returns each with what went wrong. Needs this machine's GitHub access to allow uploading. */
export async function testGateway(gateway: string, visibility: 'private' | 'public'): Promise<Result[]> {
  const results: Result[] = [];
  const rule = async (name: string, run: () => Promise<string | undefined>) => {
    let problem: string | undefined;
    try {
      problem = await run();
    } catch (e) {
      problem = (e as Error).message;
    }
    results.push(problem ? { rule: name, problem } : { rule: name });
    return !problem;
  };
  const me = await authorization(gateway);
  const at = (hash: string) => `${gateway}/files/${hash}`;
  const put = (hash: string, bytes: Buffer, headers: Record<string, string>) =>
    fetch(at(hash), {
      method: 'PUT',
      headers: { ...headers, 'content-length': String(bytes.length) },
      body: new Uint8Array(bytes),
    });
  const refused = (status: number) => status === 401 || status === 403;
  const sample = hashOf(SAMPLE);
  let mine: Access | undefined;

  await rule('Says what a caller may do', async () => {
    mine = await readAccess(gateway, me);
    if (!mine.read || !mine.write || !mine.pictures)
      return 'Your GitHub access should allow reading and uploading, and doesn’t here.';
  });
  if (!mine?.write) return results;

  // Some cloud agents' networks add the person's credential to every request to the gateway, so a request without one can't
  // be made there. A gateway that lets anyone in would look the same, so say it wasn't tried instead of guessing.
  const proxied = Boolean(process.env.HTTPS_PROXY || process.env.https_proxy);
  const known = proxied && (await readAccess(gateway).catch(() => undefined))?.write;
  const untried = (rule: string) =>
    void results.push({
      rule,
      untried:
        'This network may add your credential to every request. Run `pnpm media test` on a computer to check it.',
    });

  if (known) untried('Refuses an upload from someone unknown');
  else
    await rule('Refuses an upload from someone unknown', async () => {
      const theirs = await readAccess(gateway);
      if (theirs.write || theirs.pictures || theirs.remove) return '/access lets anyone upload or delete.';
      const { status } = await put(sample, SAMPLE, {});
      if (!refused(status)) return `An upload with no credential got ${status}; it should get 401 or 403.`;
    });
  await rule('Refuses bytes that aren’t the file named', async () => {
    const hash = hashOf(crypto.randomBytes(32));
    const { ok } = await put(hash, SAMPLE, me);
    const stored = await fetch(at(hash), { method: 'HEAD', headers: me });
    if (ok || stored.status !== 404) return 'A file was stored under a hash that isn’t its own.';
  });
  const kept = await rule('Stores a file and gives back the same bytes', async () => {
    const sent = await put(sample, SAMPLE, me);
    if (!sent.ok) return `The upload got ${sent.status}: ${(await sent.text()).slice(0, 200)}`;
    const head = await fetch(at(sample), { method: 'HEAD', headers: me });
    if (!head.ok) return `HEAD for a stored file got ${head.status}.`;
    const got = await fetch(at(sample), { headers: me });
    if (!got.ok || !Buffer.from(await got.arrayBuffer()).equals(SAMPLE))
      return `The file came back different (${got.status}).`;
  });
  if (!kept) return results;
  const reader = visibility === 'private' ? 'Refuses a reader who is unknown' : 'Lets anyone read';
  if (known) untried(reader);
  else
    await rule(reader, async () => {
      const { status } = await fetch(at(sample));
      if (visibility === 'private' && !refused(status))
        return `Reading with no credential got ${status}; it should get 401 or 403.`;
      if (visibility === 'public' && status !== 200)
        return `Reading with no credential got ${status}; it should get 200.`;
    });
  let link: string | undefined;
  await rule('Plays a file on a published site', async () => {
    const asked = await fetch(`${gateway}/links/${sample}.mp4`, { headers: me });
    if (!asked.ok) return `GET /links got ${asked.status}.`;
    link = ((await asked.json().catch(() => ({}))) as { address?: string }).address;
    if (!link || !URL.canParse(link)) return 'GET /links should answer { address }.';
    const whole = await fetch(link);
    if (!whole.ok || !Buffer.from(await whole.arrayBuffer()).equals(SAMPLE))
      return `Its address, with no credential, got ${whole.status}; it should give the file.`;
    if (whole.headers.get('content-type') !== 'video/mp4')
      return 'An address ending in .mp4 should answer as video/mp4.';
    if (whole.headers.get('access-control-allow-origin') !== '*') return 'Any site should be able to read the address.';
    const part = await fetch(link, { headers: { range: 'bytes=7-12' } });
    const range = `bytes 7-12/${SAMPLE.length}`;
    if (part.status !== 206 || part.headers.get('content-range') !== range)
      return `Part of a file got ${part.status}; it should get 206 and "${range}". Safari plays nothing without it.`;
    if (!Buffer.from(await part.arrayBuffer()).equals(SAMPLE.subarray(7, 13)))
      return 'Part of a file came back different.';
    if (visibility === 'private' && !known && !refused((await fetch(`${gateway}/links/${sample}.mp4`)).status))
      return 'Someone unknown can ask for an address.';
  });
  // A real picture's name, of nothing any card wants, so cleanup takes it if nothing below does.
  const picture = `${gateway}/pictures/${sample}-light.webp`;
  await rule('Keeps cards’ pictures, and replaces one', async () => {
    for (const bytes of [SAMPLE, Buffer.from(SAMPLE).reverse()]) {
      const sent = await fetch(picture, {
        method: 'PUT',
        headers: { ...me, 'content-length': String(bytes.length) },
        body: new Uint8Array(bytes),
      });
      if (!sent.ok) return `Keeping a picture got ${sent.status}: ${(await sent.text()).slice(0, 200)}`;
      const head = await fetch(picture, { method: 'HEAD', headers: me });
      if (!head.ok) return `HEAD for a kept picture got ${head.status}.`;
      const got = await fetch(picture, { headers: me, cache: 'no-store' });
      if (!got.ok || !Buffer.from(await got.arrayBuffer()).equals(bytes))
        return `The picture came back different (${got.status}).`;
    }
    const missing = await fetch(`${gateway}/pictures/${hashOf(crypto.randomBytes(32))}-light.webp`, { headers: me });
    if (missing.status !== 404) return `A picture that isn’t kept got ${missing.status}; it should get 404.`;
  });
  // Only an Admin may list and delete. For anyone else, cleanup takes the test file later.
  if (mine.remove)
    await rule('Lists what’s stored, and deletes', async () => {
      const kinds = [
        { list: 'files', url: at(sample), is: (each: Listed) => each.sha256 === sample },
        { list: 'pictures', url: picture, is: (each: Listed) => each.name === `${sample}-light.webp` },
      ];
      for (const { list, url, is } of kinds) {
        let found = false;
        let cursor: string | null = '';
        while (cursor !== null && !found) {
          const res: Response = await fetch(
            `${gateway}/${list}${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
            { headers: me },
          );
          if (!res.ok) return `GET /${list} got ${res.status}.`;
          const page = (await res.json()) as Record<string, Listed[]> & { cursor: string | null };
          const listed = page[list]?.find(is);
          if (listed && (listed.size !== SAMPLE.length || Number.isNaN(Date.parse(listed.uploaded))))
            return `GET /${list} should give each one’s size, and when it was uploaded as a date.`;
          found = Boolean(listed);
          cursor = page.cursor;
        }
        if (!found) return `What was just stored isn’t in GET /${list}.`;
        const { ok, status } = await fetch(url, { method: 'DELETE', headers: me });
        if (!ok) return `DELETE got ${status}.`;
        const gone = await fetch(url, { method: 'HEAD', headers: me });
        if (gone.status !== 404) return `Something deleted still answers ${gone.status}.`;
      }
      if (link && (await fetch(link, { cache: 'no-store' })).ok) return 'A deleted file still plays at its address.';
    });
  return results;
}
