// Files a module keeps outside Git (ModuleBuild.keeps) hold it in place. Without its manifest beside them, the copies in a
// test's studio are ordinary files, so a test does this just before turning the module off or removing it.
import fs from 'node:fs';
import path from 'node:path';
import { moduleBuilds } from '../module-builds.js';

export function releaseKeptFiles(dir, id) {
  for (const [module, build] of moduleBuilds())
    if (module === id && build.keeps)
      for (const file of fs.globSync(`{src,public}/**/${build.keeps.folder}/${build.keeps.manifest}`, { cwd: dir }))
        fs.rmSync(path.join(dir, file));
}
