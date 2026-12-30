// Modules: the parts of Design Studio you can add or remove. A module is a folder in a module root, supplied
// (src/platform/modules/<id>/) or the team's (<module folder>/), with a module.ts that says what it is and what it
// adds, so the build, the dev server and the app all read one list instead of each knowing about every module.
// A file type is a module that has a type.ts and an open.tsx (src/platform/context/file-types.md).
// Declarations depend only on Node-neutral roots, identities, and host policy types.
import { validHostSurface, type HostSurfaceSpec } from '../fileTypes.ts';
import { MODULE_ROOTS, TEAM_MODULES_ROOT } from '../roots.ts';
import type { ModuleCoverRequest } from '../cover.ts';

// This copy's API version. A module's `requires` declares the oldest platform it works with.
// Current declarations and #studio/* entries are authoritative; see context/modules.md.
export const PLATFORM_VERSION = '0.10.1';
export const CORE_PAGE_KEYS = ['settings'] as const;

// A bounded schema: every named primitive field is required; module checks may add domain constraints.
export type PreferenceSpec = {
  defaults: Record<string, string | number | boolean>;
  fields: Record<string, 'string' | 'number' | 'boolean'>;
};
export function preferenceProblems(value: unknown, schema: PreferenceSpec): string[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return ['declare a preference object'];
  const object = value as Record<string, unknown>;
  return Object.entries(schema.fields).flatMap(([field, type]) =>
    typeof object[field] !== type || (type === 'number' && !Number.isFinite(object[field]))
      ? [`declare ${field} as ${type}`]
      : [],
  );
}

export type ModuleSpec = {
  id: string; // the folder's name
  label: string; // "Examples"
  version: string; // this module's own version, like "0.1.0"
  description?: string; // one sentence on what it adds, shown when you list or add modules
  // The oldest platform version the module works with, like "0.2.0". Every module declares it. A module that needs
  // a newer one than this copy has is turned off, and `pnpm check` says why, so an old copy never breaks on a new module.
  requires: string;
  // Explicitly declare whether studio.config.json may turn this module off.
  optional: boolean;
  // Explicit host policies; absent/disabled hosts leave retained references unavailable.
  hosts?: readonly HostSurfaceSpec[];
  preferences?: PreferenceSpec;
  // Startup optimization of declared package roots, without arbitrary Vite hooks.
  optimizeDependencies?: readonly string[];
  // Where Studio settings lists the module: one of its groups and a place within it, low first. Without one it is listed with the other modules.
  settings?: { group: 'prototyping' | 'systems' | 'team'; order: number };
  // The top-level area the module adds: its address in the app (/examples) and, if it keeps content, the folder
  // that content lives in, relative to the repo root. The key can't also be a contributor's folder, since both are addresses.
  // `items` says the folder holds files the app opens as items, so each file type lists them (globs.ts):
  // "prototypes" for a folder of prototype-shaped folders, one per id (src/examples/<id>/).
  // Leave it out when the module reads its own files.
  // `policy` says who may change the section's files from the app (src/platform/core/permissions.ts): "maintainers"
  // (the people listed in an item's meta.json) or "open" (anyone running the app; a pull request reviews
  // it). Without one, nobody can: the module's files are changed in the repo.
  // `byPerson` is for the one section whose folders are grouped by the person who owns them
  // (src/prototypes/<person>/<id>/, opening at /prototypes/<person>/<id>), where the others have one folder per id.
  // `owns` names files at the top of the section folder that the module keeps, such as what it features: studio-wide
  // files only the studio's Admins change, in the app, in its routes (content, routes.ts) and in CI (check-scope.js).
  // An edit to one rebuilds the manifest in the dev server, as an edit to an item's meta.json does.
  section?: {
    key: string;
    folder?: string;
    items?: 'prototypes';
    policy?: 'maintainers' | 'open';
    byPerson?: boolean;
    owns?: readonly string[];
  };
  // An artifact type the module adds to prototypes that is a folder of files rather than one file, such as an animation
  // kept as its frames: its module's build says which folders are one (ModuleBuild.manifest `folders`), and each is then
  // one artifact wherever a prototype's artifacts show: one row in its navigation, one card on its Overview, opened in the
  // module's own page (ModuleApp.folderArtifact). It belongs to its prototype, so whoever may change the prototype may
  // change it. A file type (type.ts) is the simpler choice for an artifact that is one file.
  // `data` names the files beside a prototype's meta.json that the build reads, so an edit to one rebuilds the manifest as
  // an edit to meta.json does. Each is JSON, and a duplicate's names its own artifacts where the original's named them by ID.
  folderArtifact?: { data: readonly string[] };
  // Prototypes may import the module's lib/index.ts as `@module/<id>`, the one way a prototype can reach into a
  // module when lib is true (the import guard allows exactly that). Removing an imported module is refused.
  lib: boolean;
  // Context and skill paths relative to this module. A trailing slash supplies a whole skill folder.
  // Optional task conditions generate root AGENTS.md routes for enabled modules.
  instructions?: { path: string; when?: string }[];
  // npm packages owned by the module, as name → version. Integrate dependencies through the root manifest.
  dependencies?: Record<string, string>;
  // Other modules this one offers more with while they're on, as module ID → what it adds, one sentence. It never
  // imports them and works without them. Asking whether a module is on (isEnabled, moduleEnabled) names it here, and
  // `pnpm check` holds the two to each other (worksWithProblems).
  worksWith?: Readonly<Record<string, string>>;
};

// A module's dev-server routes (<module folder>/server.ts) follow the route contract in routes.ts.
export type { ModuleRoutes } from './routes.ts';

// A module can add its own check to `pnpm check` (<module folder>/check.ts, default export): it gets the repo's
// root folder and returns a sentence for each problem it finds, or an empty list. It runs only while the module is on.
export type ModuleCheck = (context: { root: string }) => string[] | Promise<string[]>;

// What still needs a module (<module folder>/uses.ts, default export), beyond code importing its library: a sentence for
// each, saying how to release it, or an empty list. While any remain, turning the module off and removing it are refused.
// Synchronous, since Settings and the CLI run it while planning the change.
export type ModuleUses = (context: { root: string }) => string[];

/**
 * A module can contribute to the build (<module folder>/build.ts, default export) while it is enabled. `manifest` gets
 * the repo root, the IDs of the enabled modules, and a logger. It runs on every manifest build and returns the module's
 * data, stored as `manifest.contributions[<module id>]`, with the count of problems it printed through `out`. `watch`
 * lists folders (relative to the repo root) whose Markdown changes rebuild the manifest in the dev server.
 * `sourceFiles` lists the repo-relative files of that data the Documentation surface may open for editing.
 */
export type BuildAsset = {
  watch: readonly string[];
  load(context: { root: string; enabled: string[] }): unknown | Promise<unknown>;
};
/** What one of a section item's files is where it's shown elsewhere (an embed, a canvas): its name, and for a file
 *  drawn at one fixed size, that size. A module's build gives them by the file's permanent ID (ModuleBuild.manifest). */
export type ArtifactDescription = {
  /** The file's name where it's shown on its own, such as "Hero · Frame 02". */
  label?: string;
  /** The fixed canvas it's drawn on, in CSS pixels, for a file that is drawn at one size. */
  size?: { name: string; width: number; height: number };
};

/** A folder of a prototype that is one artifact (ModuleSpec.folderArtifact), as its module's build reports it. The files in
 *  it stay ordinary artifacts with permanent IDs and addresses; this says they show as one. */
export type FolderArtifact = {
  /** The folder's path in the prototype, such as "launch/hero". It holds the artifact's files and nothing else, since any
   *  other file in it shows nowhere: the module's build says so as an error, and the navigation moves nothing into it. */
  path: string;
  /** The permanent ID of the file that stands for it (leadOf): the one its row and card open, that its picture is of, and
   *  that its prototype's cover shows and address opens when this artifact comes first. */
  lead: string;
  /** Its name in the navigation, where a word for its kind may come first: "Animation · Hero". */
  label: string;
  /** What it is, in a few words, under its name on a card: "Animation · 1120×720". */
  description: string;
  /** Where it stands, in a few words, at a card's foot: "Picked v03, live · 8 versions". */
  standing: string;
};
/** A folder artifact in the manifest (PrototypeInfo.folders): what its module reported, and which module that is. */
export type PlacedFolderArtifact = FolderArtifact & { module: string };

/** Which folder artifact a prototype's file is in, or undefined. */
export const folderArtifactOf = (
  folders: readonly PlacedFolderArtifact[] | undefined,
  file: string,
): PlacedFolderArtifact | undefined => folders?.find(folder => file.startsWith(`${folder.path}/`));

/** The file that stands for this one wherever its prototype's artifacts show one by one: a folder artifact's lead for any
 *  file in it, and otherwise the file itself. */
export function leadOf<A extends { path: string; studioId?: string }>(
  { folders, artifacts }: { folders?: readonly PlacedFolderArtifact[]; artifacts: readonly A[] },
  file: A,
): A {
  const lead = folderArtifactOf(folders, file.path)?.lead;
  return (lead && artifacts.find(a => a.studioId === lead)) || file;
}

/** What is wrong with the folder artifacts a module reports for one prototype, each as a sentence: every one is a folder
 *  with its lead file directly or deeper inside, and none is inside another, since each shows as one row. */
export function folderArtifactProblems(
  folders: readonly FolderArtifact[],
  artifacts: readonly { path: string; studioId?: string }[],
): string[] {
  return folders.flatMap(({ path, lead, label }, at) => {
    const problems: string[] = [];
    if (!label.trim()) problems.push(`${path} needs a name.`);
    if (!artifacts.some(a => a.studioId === lead && a.path.startsWith(`${path}/`)))
      problems.push(`${path} opens "${lead}", which isn't the permanent ID of a file in it.`);
    const other = folders.find((f, i) => i !== at && (path === f.path || path.startsWith(`${f.path}/`)));
    if (other) problems.push(`${path} is already part of ${other.path}, which shows as one artifact.`);
    return problems;
  });
}

export type ModuleBuild<Data = unknown> = {
  /** Runs once before the manifest is built for the dev server or the production build, before anything reads the
   *  working tree, such as downloading files kept outside Git that other modules' builds check for. */
  prepare?(context: {
    root: string;
    /** This build is for publishing, so it should stop, by throwing, rather than go on without something. */
    deploy: boolean;
    out: { log(...args: unknown[]): void; warn(...args: unknown[]): void };
  }): void | Promise<void>;
  assets?: Record<string, BuildAsset>;
  manifest?(context: {
    root: string;
    enabled: string[];
    /** Whether what's being built has a prototype or section item, by its permanent ID: the published site leaves archived
     *  ones out, and a download has one prototype. What a module adds about one goes out with it. */
    includes(studioId: string): boolean;
    out: { log(...args: unknown[]): void; warn(...args: unknown[]): void; error(...args: unknown[]): void };
  }): {
    data: Data;
    errors: number;
    /** The folders of prototypes that are one of the module's artifacts (ModuleSpec.folderArtifact), by the prototype's
     *  permanent ID. */
    folders?: Record<string, FolderArtifact[]>;
    /** What the places that show one of these files elsewhere say of it, by the file's permanent ID. */
    describes?: Record<string, ArtifactDescription>;
    /** The pictures its folder artifacts' cards show (src/platform/node/lib/covers.ts), which the manifest lists in
     *  `covers` by the file's permanent ID. */
    covers?: ModuleCoverRequest[];
    /** The picture a link to a prototype shows when it's shared (src/platform/core/share.ts), where its meta.json leaves
     *  "share" as "auto" and that would show one of the module's folder artifacts. One per prototype, at its own size,
     *  fitted to the card's. */
    shares?: ModuleCoverRequest[];
  };
  watch?: string[];
  sourceFiles?(data: Data | undefined, context: { root: string }): string[];
  /** A folder name whose files it keeps somewhere besides Git, and the file in such a folder that says what they are,
   *  which Git holds. Where the platform fingerprints a folder (a picture's key), that file stands for the rest, since a
   *  clone may not have them all. `takesFiles` says whether a file put in such a folder now would be kept, such as once
   *  its bucket is set up: the platform then saves an image given to the app there, and commits it otherwise. */
  keeps?: { folder: string; manifest: string; takesFiles(): boolean };
  /** Keeps cards' pictures for everyone, somewhere besides Git (src/platform/node/lib/cover-pictures.ts), such as a bucket. */
  pictures?: PictureStore;
};

type Pictures = {
  names: string[];
  dir: string;
  out: { log(message: string): void; warn(message: string): void };
};
/** `fetch` writes the named pictures it has into `dir` and says how many. `save` keeps the named pictures from `dir` and
 *  says whether it has them all now; `taken` ones are new, and replace any it has by the same name. Neither has to: what
 *  one can't do, it says through `out`, and the studio takes the picture again. */
export type PictureStore = {
  fetch(wanted: Pictures): Promise<number>;
  save(here: Pictures & { taken: boolean }): Promise<boolean>;
};

const ID = /^[a-z][a-z0-9-]*$/;
const VERSION = /^\d+\.\d+\.\d+$/;
const KEY = /^[a-z0-9][a-z0-9-]*$/;
const SYSTEM_CONTENT_PATH = /^(context|skills)\/[A-Za-z0-9][A-Za-z0-9._\/-]*$/;
const NPM_NAME = /^(@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/;
const NPM_VERSION = /^[\^~]?\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

// What is wrong with a module's declaration, each as a sentence that says what to fix. `folder` is the
// name of the folder it was found in, which is also its id; `dir` is that folder's path ("src/modules/research/"),
// in the team root unless said otherwise.
export function moduleProblems(spec: unknown, folder: string, dir = `${TEAM_MODULES_ROOT}/${folder}/`): string[] {
  const where = `${dir}module.ts`;
  if (!spec || typeof spec !== 'object') return [`${where} must export a module as its default.`];
  const m = spec as Partial<ModuleSpec>;
  const problems: string[] = [];
  if (m.id !== folder) problems.push(`${where}: id is "${m.id}", but it must match the folder name, "${folder}".`);
  else if (!ID.test(folder))
    problems.push(`${where}: the id should be lowercase letters, numbers, and dashes, starting with a letter.`);
  if (typeof m.label !== 'string' || !m.label.trim()) problems.push(`${where}: add a label, the name people see.`);
  if (typeof m.version !== 'string' || !VERSION.test(m.version))
    problems.push(`${where}: version should look like 0.1.0.`);
  if (m.requires === undefined)
    problems.push(
      `${where}: add requires, the oldest platform version the module works with, like requires: '${PLATFORM_VERSION}'.`,
    );
  else if (typeof m.requires !== 'string' || !VERSION.test(m.requires))
    problems.push(
      `${where}: requires should look like ${PLATFORM_VERSION}, the oldest platform version it works with.`,
    );
  if (m.description !== undefined && (typeof m.description !== 'string' || m.description.length > 200))
    problems.push(`${where}: description should be one short sentence.`);
  if (typeof m.lib !== 'boolean') problems.push(`${where}: declare lib as true or false.`);
  if (
    m.settings !== undefined &&
    !(['prototyping', 'systems', 'team'].includes(m.settings?.group) && Number.isFinite(m.settings?.order))
  )
    problems.push(`${where}: settings must be { group: 'prototyping' | 'systems' | 'team', order: <number> }.`);
  if (typeof m.optional !== 'boolean') problems.push(`${where}: declare optional as true or false.`);
  if (m.preferences !== undefined) {
    const p = m.preferences;
    if (
      !p ||
      !p.fields ||
      typeof p.fields !== 'object' ||
      Array.isArray(p.fields) ||
      !Object.keys(p.fields).length ||
      Object.entries(p.fields).some(
        ([field, type]) => !/^[a-zA-Z][a-zA-Z0-9]*$/.test(field) || !['boolean', 'string', 'number'].includes(type),
      ) ||
      preferenceProblems(p.defaults, p).length ||
      Object.keys(p.defaults).some(field => !Object.hasOwn(p.fields, field))
    )
      problems.push(`${where}: preferences need required primitive fields, matching explicit defaults.`);
  }
  if (m.hosts !== undefined) {
    if (!Array.isArray(m.hosts)) problems.push(`${where}: hosts must be a list of host declarations.`);
    else
      for (const host of m.hosts) {
        if (
          !host ||
          !validHostSurface(host.id) ||
          !((host.id === 'canvas' && folder === 'canvas') || host.id.startsWith(folder + '/')) ||
          host.references !== 'same-prototype' ||
          !Array.isArray(host.scopes) ||
          !host.scopes.length ||
          host.scopes.some((scope: string) => !['prototype', 'systemContent'].includes(scope)) ||
          new Set(host.scopes).size !== host.scopes.length
        )
          problems.push(`${where}: hosts need an owner-prefixed ID, unique scopes, and same-prototype references.`);
      }
  }
  if (m.instructions !== undefined) {
    if (!Array.isArray(m.instructions)) problems.push(`${where}: instructions should be a list of { path, when }.`);
    else
      for (const h of m.instructions) {
        const path = (h as { path?: unknown })?.path;
        if (typeof path !== 'string' || !SYSTEM_CONTENT_PATH.test(path) || path.split('/').includes('..'))
          problems.push(
            `${where}: instructions path "${String(path)}" should be inside context/ or skills/, like "skills/use-${folder}/".`,
          );
        else if ((h as { when?: unknown }).when !== undefined && typeof (h as { when?: unknown }).when !== 'string')
          problems.push(`${where}: instructions "when" for ${path} should be text.`);
      }
  }
  if (m.worksWith !== undefined) {
    const w = m.worksWith;
    if (
      !w ||
      typeof w !== 'object' ||
      Array.isArray(w) ||
      !Object.keys(w).length ||
      Object.entries(w).some(
        ([id, adds]) => !ID.test(id) || id === folder || typeof adds !== 'string' || !adds.trim() || adds.length > 200,
      )
    )
      problems.push(
        `${where}: worksWith names other modules by ID, each with one sentence on what it adds while that module is on, like { media: 'Save to cloud.' }.`,
      );
  }
  if (m.folderArtifact !== undefined) {
    const f = m.folderArtifact as { data?: unknown } | null;
    if (!f || typeof f !== 'object' || !fileNames(f.data))
      problems.push(
        `${where}: folderArtifact names the files beside a prototype's meta.json that its build reads, like { data: ['frames.json'] }, or { data: [] }.`,
      );
  }
  if (m.dependencies !== undefined) {
    const d = m.dependencies;
    if (!d || typeof d !== 'object' || Array.isArray(d))
      problems.push(`${where}: dependencies should be { "package": "^1.0.0" }.`);
    else
      for (const [name, version] of Object.entries(d)) {
        if (!NPM_NAME.test(name)) problems.push(`${where}: dependency "${name}" isn't a valid package name.`);
        else if (typeof version !== 'string' || !NPM_VERSION.test(version))
          problems.push(`${where}: dependency ${name} should have a version like "^1.2.3" or "1.2.3".`);
      }
  }
  if (
    m.optimizeDependencies !== undefined &&
    (!Array.isArray(m.optimizeDependencies) ||
      m.optimizeDependencies.length > 32 ||
      new Set(m.optimizeDependencies).size !== m.optimizeDependencies.length ||
      m.optimizeDependencies.some(
        name => typeof name !== 'string' || !NPM_NAME.test(name) || !Object.hasOwn(m.dependencies ?? {}, name),
      ))
  )
    problems.push(`${where}: optimizeDependencies must list at most 32 unique package roots declared in dependencies.`);
  if (m.section !== undefined) {
    const { key, folder: dir } = m.section as Partial<NonNullable<ModuleSpec['section']>>;
    if (typeof key !== 'string' || !KEY.test(key))
      problems.push(`${where}: section.key should be lowercase letters, numbers, and dashes.`);
    if (dir !== undefined && (typeof dir !== 'string' || !dir || dir.startsWith('/') || dir.split('/').includes('..')))
      problems.push(`${where}: section.folder should be a folder inside the repo, like src/examples.`);
    const policy = (m.section as { policy?: unknown }).policy;
    if (policy !== undefined && policy !== 'maintainers' && policy !== 'open')
      problems.push(`${where}: section.policy should be "maintainers" or "open", or left out.`);
    const items = (m.section as { items?: unknown }).items;
    if (items !== undefined && items !== 'prototypes') problems.push(`${where}: section.items should be "prototypes".`);
    else if (items !== undefined && dir === undefined)
      problems.push(`${where}: a section with items needs a folder to keep them in, like src/examples.`);
    else if (items !== undefined && !(typeof dir === 'string' && /^src\/[a-z0-9][a-z0-9-]*$/.test(dir)))
      problems.push(`${where}: a section with items keeps them in a folder directly under src/, like src/examples.`);
    else if (items === 'prototypes' && dir !== `src/${(m.section as { key?: string }).key}`)
      problems.push(
        `${where}: a section of prototype-shaped folders keeps them in src/ under its own key, like src/examples for "examples".`,
      );
    const byPerson = (m.section as { byPerson?: unknown }).byPerson;
    if (byPerson !== undefined && (byPerson !== true || items !== 'prototypes'))
      problems.push(`${where}: section.byPerson is true, and only for a section with items: "prototypes".`);
    const owns = (m.section as { owns?: unknown }).owns;
    if (
      owns !== undefined &&
      (typeof dir !== 'string' ||
        !Array.isArray(owns) ||
        !owns.length ||
        owns.some(
          name => typeof name !== 'string' || !/^[a-z0-9][a-z0-9.-]*\.[a-z0-9]+$/.test(name) || name === 'meta.json',
        ) ||
        new Set(owns).size !== owns.length)
    )
      problems.push(
        `${where}: section.owns lists file names at the top of the section folder, like ["featured.json"], once each.`,
      );
    if ('standalone' in m.section)
      problems.push(
        `${where}: section.standalone was removed: a page opens on its own in the immersive frame, which studio.config.json "frame" declares.`,
      );
  }
  return problems;
}

// Names of files kept beside a meta.json, once each, and never meta.json itself.
const fileNames = (value: unknown) =>
  Array.isArray(value) &&
  value.every(x => typeof x === 'string' && /^[a-z0-9][a-z0-9.-]*\.[a-z]+$/.test(x) && x !== 'meta.json') &&
  new Set(value).size === value.length;

// Where a module may live. A module's id is its folder name in whichever root holds it, so an id found in both roots
// is ambiguous: a team module must not reuse the id of a supplied one. `found` lists every folder with a module.ts,
// including a duplicate that discovery would otherwise overwrite; `dir` is the folder ("src/modules/research/").
export function moduleRootProblems(found: readonly { id: string; dir: string }[]): string[] {
  const dirs = new Map<string, string[]>();
  for (const { id, dir } of found) dirs.set(id, [...(dirs.get(id) ?? []), dir]);
  return [...dirs]
    .filter(([, where]) => where.length > 1)
    .map(
      ([id, where]) =>
        `${id}: found in ${where.join(' and ')}. A module's id is its folder name, so it can exist in only one of ${MODULE_ROOTS.join(' and ')}. A team module can't reuse a supplied module's id: rename the one in ${TEAM_MODULES_ROOT}/.`,
    );
}

// Problems across the whole list: two modules claiming the same section key or folder.
export function listProblems(specs: readonly ModuleSpec[]): string[] {
  const problems: string[] = [];
  const hosts = new Set<string>();
  for (const m of specs)
    for (const host of m.hosts ?? []) {
      if (hosts.has(host.id)) problems.push(`Host surface ${host.id} is declared more than once.`);
      hosts.add(host.id);
    }
  const keys = new Map<string, string>();
  const dirs = new Map<string, string>();
  for (const m of specs) {
    if (!m.section) continue;
    if ((CORE_PAGE_KEYS as readonly string[]).includes(m.section.key))
      problems.push(
        `The ${m.id} module uses the reserved core page key "${m.section.key}". Give it another section key.`,
      );
    const byKey = keys.get(m.section.key);
    if (byKey)
      problems.push(
        `The ${byKey} and ${m.id} modules both use the section key "${m.section.key}". Give one of them another.`,
      );
    else keys.set(m.section.key, m.id);
    if (m.section.folder === undefined) continue;
    const byDir = dirs.get(m.section.folder);
    if (byDir)
      problems.push(
        `The ${byDir} and ${m.id} modules both keep their files in ${m.section.folder}. Give one of them another folder.`,
      );
    else dirs.set(m.section.folder, m.id);
  }
  return problems;
}

// The section keys of a list of modules: addresses that no contributor's folder can use.
export const sectionKeys = (specs: readonly ModuleSpec[]): string[] =>
  specs.flatMap(m => (m.section ? [m.section.key] : []));

// The folders (relative to the repo) of the modules whose sections hold items of this kind.
export const itemFolders = (specs: readonly ModuleSpec[], items: 'prototypes'): string[] =>
  specs.flatMap(m => (m.section?.items === items && m.section.folder ? [m.section.folder] : []));

const parts = (v: string) => v.split('.').map(Number);
// Whether a module works with this platform: it asks for no newer a version than the platform's.
export function compatible(spec: { requires?: string }, platform: string = PLATFORM_VERSION): boolean {
  if (!spec.requires || !VERSION.test(spec.requires)) return true;
  const [need, have] = [parts(spec.requires), parts(platform)];
  for (let i = 0; i < 3; i++) if (need[i] !== have[i]) return need[i] < have[i];
  return true;
}

// Callers supply enabled modules; incompatible declarations never contribute.
export const optimizedDependencies = (modules: readonly ModuleSpec[]): string[] =>
  [
    ...new Set(modules.filter(module => compatible(module)).flatMap(module => module.optimizeDependencies ?? [])),
  ].sort();
