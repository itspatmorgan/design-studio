// A module that offers more while another module is on asks the platform (isEnabled in the app, moduleEnabled in Node)
// and declares it in module.ts (`worksWith`). This holds the two to each other, so a relationship between modules is
// always written down: every module its code asks about is declared, and every declared module is asked about.
import fs from 'node:fs';
import path from 'node:path';

const ASK = /\b(?:isEnabled|moduleEnabled)\(\s*([^)]*?)\s*\)/g;
const LITERAL = /^(['"`])([a-z][a-z0-9-]*)\1$/;
const SOURCE = /\.[cm]?[jt]sx?$/;
const TEST = /\.(?:test|spec)\.[cm]?[jt]sx?$/;

function* sources(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* sources(file);
    else if (SOURCE.test(entry.name) && !TEST.test(entry.name)) yield file;
  }
}

/** Problems between a module's `worksWith` and the modules its code asks about. `dir` is the module's folder. */
export function worksWithProblems({ id, dir, spec, root }) {
  const declared = new Set(Object.keys(spec?.worksWith ?? {}));
  const asked = new Set();
  const problems = [];
  for (const file of sources(path.join(root, dir))) {
    const where = path.relative(root, file);
    for (const [, arg] of fs.readFileSync(file, 'utf8').matchAll(ASK)) {
      const literal = LITERAL.exec(arg);
      if (!literal) {
        problems.push(`${where}: name the module by its ID, like isEnabled('media'), so its worksWith can be checked.`);
        continue;
      }
      const other = literal[2];
      if (other === id) continue;
      asked.add(other);
      if (!declared.has(other))
        problems.push(
          `${where} asks whether ${other} is on. Add it to worksWith in ${dir}module.ts, with what it adds.`,
        );
    }
  }
  for (const other of declared)
    if (!asked.has(other))
      problems.push(
        `${dir}module.ts: worksWith names ${other}, but nothing in the module asks whether it's on. Remove it.`,
      );
  return [...new Set(problems)];
}
