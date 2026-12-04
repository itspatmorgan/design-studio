import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./check-scope.js', import.meta.url));

test('the working-tree scope check warns about out-of-scope edits and never blocks', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-scope-worktree-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const git = args => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const write = (relative, content) => {
    const file = path.join(root, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  };
  const check = () => spawnSync(process.execPath, [script, '--worktree'], { cwd: root, encoding: 'utf8' });
  git(['init', '-q']);
  git(['config', 'user.name', 'Fixture']);
  git(['config', 'user.email', 'fixture@example.test']);

  const empty = check();
  assert.equal(empty.status, 0, 'a repository with no commits has nothing to compare');
  assert.equal(empty.stdout + empty.stderr, '');

  write('studio.config.json', JSON.stringify({ usage: 'team', systems: ['product'] }));
  write('src/systems/product/system.ts', "export default { role:'prototype', status:'active' };");
  git(['add', '.']);
  git(['-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'Team studio']);

  const clean = check();
  assert.equal(clean.status, 0);
  assert.equal(clean.stdout + clean.stderr, '', 'a clean tree stays silent');

  write('src/systems/product/system.ts', "export default { role:'prototype', status:'active', extra:true };");
  write('src/systems/product/new.ts', 'export {};');
  const edited = check();
  assert.equal(edited.status, 0, 'the local check warns but never blocks');
  assert.match(edited.stdout, /system: src\/systems\/product\/system\.ts/);
  assert.match(edited.stdout, /system: src\/systems\/product\/new\.ts/, 'untracked files count');
  assert.match(edited.stderr, /Warning only/);

  write('studio.config.json', JSON.stringify({ usage: 'personal', systems: ['product'] }));
  git(['add', '.']);
  git(['-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'Personal studio']);
  write('src/systems/product/system.ts', "export default { role:'prototype', status:'active' };");
  const personal = check();
  assert.equal(personal.status, 0);
  assert.equal(personal.stdout + personal.stderr, '', 'personal studios skip team scope');
});
