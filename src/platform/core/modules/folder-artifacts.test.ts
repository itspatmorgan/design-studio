import { test } from 'node:test';
import assert from 'node:assert/strict';
import { folderArtifactOf, leadOf, folderArtifactProblems, moduleProblems, type FolderArtifact } from './index.ts';

const folder = (path: string, lead: string): FolderArtifact => ({
  path,
  lead,
  label: path,
  description: '',
  standing: '',
});
const files = [
  { path: 'launch/hero/01.tsx', studioId: 'one' },
  { path: 'launch/hero/02.tsx', studioId: 'two' },
  { path: 'launch/heroes.tsx', studioId: 'three' },
];

test('a folder artifact names a file inside it, and none is inside another', () => {
  assert.deepEqual(folderArtifactProblems([folder('launch/hero', 'two')], files), []);
  assert.match(folderArtifactProblems([folder('launch/hero', 'three')], files)[0]!, /isn't the permanent ID of a file/);
  assert.match(
    folderArtifactProblems([folder('launch', 'one'), folder('launch/hero', 'one')], files)[0]!,
    /already part of launch/,
  );
  assert.equal(folderArtifactProblems([{ ...folder('launch/hero', 'one'), label: ' ' }], files).length, 1);
});

test('a file belongs to the folder artifact it is in, not to one whose name it starts with', () => {
  const placed = [{ ...folder('launch/hero', 'one'), module: 'animations' }];
  assert.equal(folderArtifactOf(placed, 'launch/hero/02.tsx')?.path, 'launch/hero');
  assert.equal(folderArtifactOf(placed, 'launch/heroes.tsx'), undefined);
  assert.equal(folderArtifactOf(undefined, 'launch/hero/02.tsx'), undefined);
});

test('any file in a folder artifact is stood for by its lead, and any other file by itself', () => {
  const prototype = { artifacts: files, folders: [{ ...folder('launch/hero', 'two'), module: 'animations' }] };
  assert.deepEqual(
    files.map(file => leadOf(prototype, file).studioId),
    ['two', 'two', 'three'],
  );
  assert.equal(leadOf({ artifacts: files }, files[0]!).studioId, 'one');
});

test('a module declares its folder artifact in full', () => {
  const spec = {
    id: 'animations',
    label: 'Animations',
    version: '0.1.0',
    requires: '0.7.1',
    lib: false,
    optional: true,
  };
  const declared = (folderArtifact: unknown) => moduleProblems({ ...spec, folderArtifact }, 'animations');
  assert.deepEqual(declared({ data: ['frames.json'] }), []);
  assert.deepEqual(declared({ data: [] }), []);
  for (const wrong of [null, {}, { data: ['meta.json'] }, { data: ['a/b.json'] }, { data: 'frames.json' }])
    assert.equal(declared(wrong).length, 1, JSON.stringify(wrong));
});
