// What a page is drawn from: a file, and everything it imports, all the way down. A cover's key (covers.ts) is made from
// this, so a picture is taken again when something it draws changes, and never because something beside it did.
// - Code counts as what it compiles to: comments, types and formatting change nothing.
// - A file that only passes exports on (an index) is followed to the ones used, so using one part of a library doesn't
//   depend on the rest of it.
// - Stylesheets count without their comments, with what they import and the files they name.
// - An installed package counts as its version. One kept in the studio (a system's own) is followed like any other code.
// - The studio's own code (what #studio/* and the platform's modules give a view) counts only as being used: it runs a
//   page more than it draws one, and following it would tie every picture to the app.
// - A glob counts as the whole folder it looks in.
// - A file kept outside Git (ModuleBuild.keeps) counts as its manifest's entry, so it needn't be here.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import type { ModuleBuild } from '../../core/modules/index.ts';
import { dependencyResolver, inside } from './imports.js';
import { moduleBuilds } from './module-builds.js';

const ROOT = fs.realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..'));
const PLATFORM = path.join(ROOT, 'src', 'platform');
const SKIP = new Set(['node_modules', '.git', '.DS_Store']);
const CODE = /\.[cm]?[jt]sx?$/;
const ALL = '*';

const sha = (data: string | Buffer) => crypto.createHash('sha256').update(data).digest('hex');
const nameOf = (file: string) => path.relative(ROOT, file).split(path.sep).join('/');

// What the disk says of each path, asked once while `once` runs.
let asked: Map<string, unknown> | undefined;
/** Runs `work`, which works out many keys and changes no files, asking the disk about each file only once: the pictures of a
 * studio's artifacts are mostly drawn from the same files. */
export function once<T>(work: () => T): T {
  asked = new Map();
  try {
    return work();
  } finally {
    asked = undefined;
  }
}
function ask<T>(question: string, file: string, answer: (file: string) => T): T {
  if (!asked) return answer(file);
  const key = `${question}\0${file}`;
  if (!asked.has(key)) asked.set(key, answer(file));
  return asked.get(key) as T;
}
const exists = (file: string) => ask('exists', file, fs.existsSync);
const statOf = (file: string) => ask('stat', file, f => fs.statSync(f));

// Something worked out from a file, kept while its size and modification time stay the same, so working out every key
// again (as the dev server does after each change) reads only what changed.
function perFile<T>(read: (file: string) => T) {
  const known = new Map<string, { size: number; mtime: number; value: T }>();
  return (file: string): T => {
    const { size, mtimeMs } = statOf(file);
    const had = known.get(file);
    if (had && had.size === size && had.mtime === mtimeMs) return had.value;
    const value = read(file);
    known.set(file, { size, mtime: mtimeMs, value });
    return value;
  };
}

const bytesOf = perFile(file => sha(fs.readFileSync(file)));

type Link = { source: string; names: string[] };
/** `passes` is set for a file that only passes exports on: each one's name here, and its name where it comes from. */
type Read = { hash: string; links: Link[]; globs: string[]; passes?: { as: string; name: string; source: string }[] };

// Without what follows a file's name, such as ?url. A leading # is the studio's own API.
const withoutQuery = (source: string) => source.replace(/(?!^)[?#].*$/, '');
const text = (node: ts.Node | undefined) => (node && ts.isStringLiteralLike(node) ? node.text : undefined);

const readCode = perFile((file): Read => {
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    fileName: file,
    compilerOptions: {
      target: ts.ScriptTarget.ESNext,
      module: ts.ModuleKind.ESNext,
      jsx: ts.JsxEmit.Preserve,
      removeComments: true,
    },
  });
  const tree = ts.createSourceFile('compiled.jsx', outputText, ts.ScriptTarget.Latest, false, ts.ScriptKind.JSX);
  const links: Link[] = [];
  const globs: string[] = [];
  const passes: NonNullable<Read['passes']> = [];
  let passesOnly = true;
  for (const node of tree.statements) {
    const source =
      ts.isImportDeclaration(node) || ts.isExportDeclaration(node) ? text(node.moduleSpecifier) : undefined;
    if (ts.isExportDeclaration(node) && source !== undefined) {
      const clause = node.exportClause;
      const named = clause && ts.isNamedExports(clause) ? clause.elements : undefined;
      if (named) for (const e of named) passes.push({ as: e.name.text, name: (e.propertyName ?? e.name).text, source });
      else passes.push({ as: clause && ts.isNamespaceExport(clause) ? clause.name.text : ALL, name: ALL, source });
      links.push({ source, names: named ? named.map(e => (e.propertyName ?? e.name).text) : [ALL] });
      continue;
    }
    // `export {}` is what a file of types alone compiles to.
    if (ts.isExportDeclaration(node) && node.exportClause && ts.isNamedExports(node.exportClause)) {
      if (!node.exportClause.elements.length) continue;
    }
    passesOnly = false;
    if (ts.isImportDeclaration(node) && source !== undefined) {
      const clause = node.importClause;
      const bound = clause?.namedBindings;
      links.push({
        source,
        names:
          !clause || (bound && ts.isNamespaceImport(bound))
            ? [ALL]
            : [
                ...(clause.name ? ['default'] : []),
                ...(bound && ts.isNamedImports(bound) ? bound.elements.map(e => (e.propertyName ?? e.name).text) : []),
              ],
      });
    }
  }
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      const [first] = node.arguments;
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        const source = text(first);
        // One worked out as it runs could be anything beside it.
        if (source !== undefined) links.push({ source, names: [ALL] });
        else globs.push('./*');
      } else if (
        ts.isPropertyAccessExpression(node.expression) &&
        ts.isMetaProperty(node.expression.expression) &&
        node.expression.name.text === 'glob'
      ) {
        for (const each of first && ts.isArrayLiteralExpression(first) ? first.elements : first ? [first] : [])
          globs.push(text(each) ?? './*');
      }
    } else if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'URL') {
      // new URL('./picture.png', import.meta.url)
      const [first, base] = node.arguments ?? [];
      const source = text(first);
      if (source !== undefined && base && ts.isPropertyAccessExpression(base) && ts.isMetaProperty(base.expression))
        links.push({ source: /^[./]/.test(source) ? source : `./${source}`, names: [ALL] });
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return { hash: sha(outputText), links, globs, ...(passesOnly && passes.length && { passes }) };
});

const readStyles = perFile((file): Read => {
  const css = fs
    .readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/ ?([{};]) ?/g, '$1')
    .trim();
  const links: Link[] = [];
  for (const found of css.matchAll(/(?:@import\s+(?:url\(\s*)?|url\(\s*)(?:(["'])(.*?)\1|([^"')\s]+))/g)) {
    const source = found[2] ?? found[3]!;
    // An address, or a mark in the page, isn't a file here.
    if (!source || /^(?:[a-z]+:|\/|#)/i.test(source)) continue;
    links.push({ source, names: [ALL] });
  }
  return { hash: sha(css), links, globs: [] };
});

// Folders whose files a module keeps somewhere besides Git, and the file in each that says what they are.
const keptFolders = () =>
  new Map(
    (moduleBuilds() as [string, ModuleBuild][]).flatMap(([, { keeps }]) =>
      keeps ? [[keeps.folder, keeps.manifest] as const] : [],
    ),
  );
const manifestOf = perFile(file => JSON.parse(fs.readFileSync(file, 'utf8')) as { files?: Record<string, unknown> });

// A file in a kept folder: its entry in the folder's manifest, whether or not it's here.
function keptLine(file: string, kept: ReadonlyMap<string, string>): string | undefined {
  const parts = nameOf(file).split('/');
  const at = parts.findIndex(part => kept.has(part));
  if (at < 0) return undefined;
  const manifest = path.join(ROOT, ...parts.slice(0, at + 1), kept.get(parts[at]!)!);
  if (!exists(manifest)) return `${nameOf(file)}\0not kept`;
  const entry = manifestOf(manifest).files?.[parts.slice(at + 1).join('/')];
  return `${nameOf(file)}\0${entry ? JSON.stringify(entry) : bytesOf(manifest)}`;
}

function folderLines(dir: string, kept: ReadonlyMap<string, string>, lines: string[] = []): string[] {
  if (!exists(dir)) return lines;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (SKIP.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const manifest = kept.get(entry.name);
      if (!manifest) folderLines(full, kept, lines);
      else if (exists(path.join(full, manifest)))
        lines.push(`${nameOf(path.join(full, manifest))}\0${bytesOf(path.join(full, manifest))}`);
    } else if (entry.isFile()) lines.push(`${nameOf(full)}\0${bytesOf(full)}`);
  }
  return lines;
}

// An installed package, by the name and version in its real path.
const packageLine = (file: string) => {
  const [, version] = /node_modules\/\.pnpm\/([^/]+)\//.exec(file.split(path.sep).join('/')) ?? [];
  return version && `package\0${version}`;
};
const nameInPackage = (source: string) => /^(@[^/]+\/[^/]+|[^/]+)(?:\/(.*))?$/.exec(source)!;

// The nearest installed copy of a package an import names, as Node finds one.
function packageFolder(source: string, from: string): string | undefined {
  const name = nameInPackage(source)[1]!;
  for (let dir = path.dirname(from); inside(dir, ROOT); dir = path.dirname(dir)) {
    const found = path.join(dir, 'node_modules', name);
    if (exists(found)) return fs.realpathSync(found);
  }
  return undefined;
}

// A file in a package kept in the studio that isn't code, such as a stylesheet, through its `exports`.
function packageFile(folder: string, source: string): string | undefined {
  const wanted = nameInPackage(source)[2];
  const manifest = path.join(folder, 'package.json');
  if (!wanted || !exists(manifest)) return undefined;
  const exported = Object.entries(
    (JSON.parse(fs.readFileSync(manifest, 'utf8')).exports ?? {}) as Record<string, unknown>,
  )
    .filter((e): e is [string, string] => typeof e[1] === 'string')
    .sort(([a], [b]) => b.length - a.length);
  for (const [key, target] of [...exported, ['./*', './*'] as const]) {
    const [head, tail] = key.split('*') as [string, string?];
    const asked = `./${wanted}`;
    if (tail === undefined ? asked !== key : !(asked.startsWith(head) && asked.endsWith(tail))) continue;
    const file = path.join(
      folder,
      target.replaceAll('*', () => asked.slice(head.length, asked.length - (tail?.length ?? 0))),
    );
    if (exists(file) && fs.statSync(file).isFile()) return file;
  }
  return undefined;
}

const compiled = dependencyResolver(ROOT) as (source: string, importer: string) => string | null;
const resolved = new Map<string, string>();
/** The file an import names, or a line that stands for it: an installed package, or one that isn't here. */
const resolve = (source: string, from: string) =>
  ask(`from ${path.dirname(from)}`, withoutQuery(source), () => find(source, from));
function find(source: string, from: string): { file: string } | { line: string } {
  const clean = withoutQuery(source);
  const at = `${path.dirname(from)}\0${clean}`;
  const known = resolved.get(at);
  if (known && exists(known)) return { file: known };
  const beside = path.resolve(path.dirname(from), clean);
  const local = /^[./@]/.test(clean) && !/^@[^/]/.test(clean);
  let file: string | null | undefined;
  if (!local) {
    // Installed packages first: the version is all that's needed, and most imports are these.
    const folder = !clean.startsWith('@module/') && !clean.startsWith('#') ? packageFolder(clean, from) : undefined;
    const line = folder && packageLine(folder + path.sep);
    if (line) return { line };
    if (folder) file = packageFile(folder, clean);
  }
  file ??= compiled(clean, from);
  if (!file || !exists(file)) return { line: `${local ? nameOf(file ?? beside) : clean}\0missing` };
  const line = packageLine(file);
  if (line) return { line };
  resolved.set(at, file);
  return { file };
}

/** The contents of the files and folders something is drawn from, as lines that are the same on every machine. A code or
 * style file brings everything it imports. One in `importsOf` brings only that: its own contents count some other way. */
export function drawnFrom(inputs: string[], importsOf: string[] = []): string[] {
  const kept = keptFolders();
  const lines = new Set<string>();
  const seen = new Set<string>();

  const follow = (source: string, from: string, names: string[]) => {
    const found = resolve(source, from);
    if ('line' in found) {
      // A kept file that hasn't been fetched is known by its manifest.
      const beside = path.resolve(path.dirname(from), withoutQuery(source));
      lines.add((source.startsWith('.') && keptLine(beside, kept)) || found.line);
    } else if (inside(found.file, PLATFORM) && !inside(found.file, path.join(PLATFORM, 'systems')))
      lines.add(`platform\0${source}`);
    else visit(found.file, names);
  };
  const bring = (file: string, read: Read) => {
    for (const { source, names } of read.links) follow(source, file, names);
    for (const glob of read.globs) {
      const folder = glob
        .replace(/^!/, '')
        .split('*')[0]!
        .replace(/[^/]*$/, '');
      const dir = folder.startsWith('/') ? path.join(ROOT, 'src', folder) : path.resolve(path.dirname(file), folder);
      const line = keptLine(path.join(dir, '*'), kept);
      for (const each of line ? [line] : folderLines(dir, kept)) lines.add(each);
    }
  };
  const visit = (file: string, names: string[]) => {
    const line = keptLine(file, kept);
    if (line) return void lines.add(line);
    const read = CODE.test(file) ? readCode(file) : file.endsWith('.css') ? readStyles(file) : undefined;
    if (!read) return void lines.add(`${nameOf(file)}\0${bytesOf(file)}`);
    if (read.passes && !names.includes(ALL)) {
      for (const name of names) {
        if (seen.has(`${file}\0${name}`)) continue;
        seen.add(`${file}\0${name}`);
        const named = read.passes.find(p => p.as === name);
        // One that isn't named comes through an `export *`, so it could be from any of them.
        if (named) follow(named.source, file, [named.name]);
        else for (const each of read.passes.filter(p => p.as === ALL)) follow(each.source, file, [name]);
      }
      return;
    }
    if (seen.has(file)) return;
    seen.add(file);
    lines.add(`${nameOf(file)}\0${read.hash}`);
    bring(file, read);
  };

  for (const input of inputs) {
    if (!exists(input)) lines.add(`${nameOf(input)}\0missing`);
    else if (statOf(input).isDirectory()) for (const line of folderLines(input, kept)) lines.add(line);
    else visit(input, [ALL]);
  }
  for (const file of importsOf) if (exists(file)) bring(file, readCode(file));
  return [...lines].sort();
}
