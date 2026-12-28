// What the enabled modules contribute to the app, read one way: extensions(point). The module registry (modules.ts)
// loads every module's app.tsx and hands the list over here once, as the app starts (StudioRoot.tsx loads it before
// the router), so code that reads contributions, including code the public API exports to modules (the item menu,
// artifact resolution), never imports the registry and every module's app with it. The points are listed in context/modules.md.
import { folderArtifactOf, type ModuleSpec, type PlacedFolderArtifact } from '@/platform/core/modules';
import type { Manifest, Prototype } from '@/platform/app/data/types';
import type { ArtifactActionContext } from '@/platform/app/data/fileTypeModule';
import type { FileStatus, InstalledModule, ModuleApp, PrototypePage } from '@/platform/app/modules';

let installed: readonly InstalledModule[] = [];

/** Called once, by modules.ts, with the enabled modules' apps in `order`. */
export const installModuleApps = (apps: readonly InstalledModule[]) => {
  const problem = pageProblem(apps);
  if (problem) throw new Error(problem);
  installed = apps;
};

/** Every enabled module that contributes to `point`, in the modules' `order`, with what it contributes. */
export function extensions<P extends keyof ModuleApp>(
  point: P,
): { spec: ModuleSpec; value: NonNullable<ModuleApp[P]> }[] {
  return installed.flatMap(({ spec, app }) => (app[point] == null ? [] : [{ spec, value: app[point]! }]));
}

/** The enabled modules with an app, in `order`: for the rail and the places that list modules themselves. */
export const installedModules = (): readonly InstalledModule[] => installed;

/** The browser half of a folder artifact (ModuleApp.folderArtifact), from the module that added it. */
export const folderArtifactApp = (folder: PlacedFolderArtifact) =>
  extensions('folderArtifact').find(({ spec }) => spec.id === folder.module)?.value;

/** The folder artifact a prototype's file opens in, with the page that shows it, or undefined for a file that opens in
 * the viewer. */
export function folderArtifactAt(proto: Prototype, path: string) {
  const folder = folderArtifactOf(proto.folders, path);
  const app = folder && folderArtifactApp(folder);
  return folder && app && { folder, app };
}

/** What is wrong with the pages modules add to prototypes: each has a place of its own in the address. */
function pageProblem(modules: readonly InstalledModule[]) {
  const taken = new Map<string, string>();
  for (const { spec, app } of modules)
    for (const { id } of app.prototypePages ?? []) {
      const other = taken.get(id);
      if (other)
        return `The ${spec.id} module's page "${id}" is already ${other}'s. Give it another id (prototypePages).`;
      taken.set(id, `the ${spec.id} module`);
    }
}

/** The pages the enabled modules add to this prototype (ModuleApp.prototypePages), in the modules' order. */
export const prototypePagesOf = (proto: Prototype, manifest: Manifest): PrototypePage[] =>
  extensions('prototypePages').flatMap(({ value }) => value.filter(page => page.shown({ proto, manifest })));

/** What the enabled modules add to an item's menu in the file tree (ModuleApp.artifactActions), each kept to its IDs. */
export const contributedArtifactActions = (context: ArtifactActionContext, manifest: Manifest) =>
  extensions('artifactActions').flatMap(({ spec, value }) =>
    value({ ...context, manifest }).filter(action => action.id.startsWith(`${spec.id}.`)),
  );

/** The modules with something for the front page, in the order they show there. */
export const homeExtensions = (local: boolean): readonly InstalledModule[] =>
  installed
    .filter(({ app }) => app.overview)
    .sort(
      (a, b) =>
        (a.app.homeOrder?.[local ? 'local' : 'deployed'] ?? a.app.order) -
        (b.app.homeOrder?.[local ? 'local' : 'deployed'] ?? b.app.order),
    );

/** The address a module's section opens at, like "/examples". */
export const sectionPath = (spec: ModuleSpec) => `/${spec.section!.key}`;
/** Whether a pathname is inside the module's section: /examples and /examples/sample. */
export const inSection = (spec: ModuleSpec, pathname: string) =>
  Boolean(spec.section) && (pathname === sectionPath(spec) || pathname.startsWith(`${sectionPath(spec)}/`));

const NO_STATUS: Readonly<Record<string, FileStatus>> = {};

/** How the files at these repository paths stand with the modules that keep them somewhere besides Git
 * (ModuleApp.useFileStatus), by path: empty when no module keeps any of them. A hook: every contributing module's hook
 * runs on each render, in `order`, since the modules that are on don't change while the app runs. */
export function useFileStatus(paths: readonly string[]): Readonly<Record<string, FileStatus>> {
  const all = extensions('useFileStatus').map(({ value }) => value(paths));
  return all.length ? Object.assign({}, ...all) : NO_STATUS;
}
