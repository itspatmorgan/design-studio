// How Media says a file stands, asked the way the app asks (#studio/server), in a made-up studio.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { callRoute } from '#studio/server';
import routes from './server.ts';

const FOLDER = 'src/prototypes/ana/onboarding/hosted-media';

function studio(t: { after(done: () => void): void }) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'media-status-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const write = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  };
  const entry = (text: string) => ({ sha256: createHash('sha256').update(text).digest('hex'), size: text.length });
  write(`${FOLDER}/kept.webp`, 'kept');
  write(`${FOLDER}/exports/démo clip.webp`, 'new drawing');
  write(`${FOLDER}/new.webp`, 'new');
  write('src/prototypes/ana/onboarding/images/plain.webp', 'in Git');
  write(
    `${FOLDER}/media.json`,
    JSON.stringify({
      files: { 'kept.webp': entry('kept'), 'exports/démo clip.webp': entry('old drawing'), 'gone.webp': entry('gone') },
    }),
  );
  return root;
}

const asker = { key: 'ana', id: 'a'.repeat(16), role: 'contributor' as const };
const ask = (root: string, body: unknown) => callRoute(routes, 'status', { root, asker, body });

test('a hosted file says whether it matches what the team has; a file in Git says nothing', async t => {
  const root = studio(t);
  const files = ['kept.webp', 'exports/démo clip.webp', 'new.webp', 'gone.webp'].map(name => `${FOLDER}/${name}`);
  const { status, body } = await ask(root, {
    paths: [...files, 'src/prototypes/ana/onboarding/images/plain.webp', `${FOLDER}/never.webp`],
  });
  assert.equal(status, 200);
  assert.deepEqual(body, {
    files: {
      [files[0]]: 'uploaded',
      [files[1]]: 'changed here',
      [files[2]]: 'not uploaded',
      [files[3]]: 'missing here',
    },
    ready: false,
  });
});

test('a path outside the repository is refused', async t => {
  const root = studio(t);
  for (const paths of [['../hosted-media/a.png'], ['/etc/hosted-media/a.png'], ['a/../../b'], 'a', [1]])
    assert.equal((await ask(root, { paths })).status, 400, JSON.stringify(paths));
});
