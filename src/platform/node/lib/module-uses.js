// What keeps a module from being turned off or removed, beyond code that imports its library: its uses.ts (default
// export, ModuleUses in src/platform/core/modules/index.ts) returns a sentence for each thing that still needs it, such
// as files it keeps outside Git, which no clone could fetch without it. Loaded synchronously, like a module's build.ts.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { moduleDirOf } from './module-folders.js';

const require = createRequire(import.meta.url);

export function moduleUses(root, id) {
  const file = path.join(root, moduleDirOf(root, id), 'uses.ts');
  return fs.existsSync(file) ? require(file).default({ root }) : [];
}
