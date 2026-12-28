// How a module appears in the app: the button on the rail, the routes it adds, and what it adds to the
// ⌘K palette. A module with these has an app.tsx in its folder (<module folder>/app.tsx) that
// exports a ModuleApp as its default. The shell finds them with a glob, so the app runs with any of
// them removed, and reads them in `order`: the rail, the palette and the routes all follow the list.
import type { ComponentType } from 'react';
import type { IconSvgElement } from '@hugeicons/react';
import type { AnyRoute, NavigateOptions } from '@tanstack/react-router';
import { compatible, type ModuleSpec, type PlacedFolderArtifact } from '@/platform/core/modules';
import type { Artifact, Manifest, Prototype, PrototypeInfo } from '@/platform/app/data/types';
import type { ArtifactAction, ArtifactActionContext } from '@/platform/app/data/fileTypeModule';
import type { CreationDialog } from '@/platform/app/files/FileTree';
import { MODULES } from '@/platform/app/data/modules';
import { installModuleApps } from '@/platform/app/extensions';
import { isEnabled } from '@/platform/app/data/config';

// What the palette gives a module to draw its entries: the manifest, the open prototype or section item and the open
// file (so the entry for the page you're on can be marked current), and a function that goes somewhere and closes the
// palette. A module draws its entries with PaletteItem (#studio/ui), and its group without dividers: the shell adds those.
export type PaletteContext = {
  manifest: Manifest;
  current: Prototype | undefined;
  isOpen: (item: Artifact) => boolean;
  go: (to: NavigateOptions) => void;
};

// One entry a module adds to a prototype's "…" menu (on its card and in its navigation).
// `display` marks one that changes how the open prototype shows rather than the prototype itself: it appears only in
// the prototype's own navigation menu, beside "Hide other files", with its keyboard `shortcut` if it has one.
export type PrototypeAction = {
  label: string;
  icon: IconSvgElement;
  onSelect: () => void;
  destructive?: boolean;
  display?: boolean;
  shortcut?: string;
};

// How one file stands with the module that keeps it: a few words for it ("In the cloud") and its tone, which the places
// that show it turn into a mark: `done` (nothing to do), `pending` (on its way: an upload) or `problem` (needs a step).
export type FileStatus = { label: string; tone: 'done' | 'pending' | 'problem' };

// One of a module's folder artifacts as its components get it: the prototype it's in, and what its build said about it.
export type FolderArtifactProps = { proto: Prototype; folder: PlacedFolderArtifact };

// A page a module adds to prototypes, beside Overview and above the artifacts in their navigation: something about the
// whole prototype that isn't one of its artifacts, such as the files exported from it. It opens at /prototypes/<id>/<page>.
export type PrototypePage = {
  // Its place in the address, unlike any other module's page: "exports".
  id: string;
  label: string;
  icon: IconSvgElement;
  // Whether this prototype has it.
  shown: (context: { proto: Prototype; manifest: Manifest }) => boolean;
  Page: ComponentType<{ proto: Prototype }>;
};

// What a module's app.tsx declares: how it shows in the rail, on the front page, in search, and in its items' pages.
export type ModuleApp = {
  // Local creation workflows do not appear on published viewing sites.
  localOnly?: boolean;
  // A short navigation label when the module's full name describes a broader capability.
  navLabel?: string;
  icon: IconSvgElement;
  // Use none for contributions without a navigation destination. Otherwise, where its rail button sits, and its place among the others: low first, in the rail, the palette and the routes.
  rail: 'top' | 'bottom' | 'none';
  order: number;
  // Routes it adds under the root route. Their addresses start with the module's section key, so
  // /examples opens an optional module. Links to them are written loosely, since the router's types
  // are made from the app's own routes.
  routes?: (root: AnyRoute) => AnyRoute[];
  // Entries it adds to a prototype's "…" menu, among the ones that change it (Edit, Archive). `editable` is
  // whether you may change this prototype. It's a hook: the shell calls every module's, in the same order each
  // time, since the modules that are on don't change while the app runs.
  useActions?: (proto: PrototypeInfo, can: { editable: boolean }) => PrototypeAction[];
  // Entries it adds to an item's menu in the file tree, for file types it doesn't own (a type adds its own in
  // open.tsx). It returns the ones that fit this item, with IDs that start with the module's ID; the menu
  // checks each one's availability again before running it (src/platform/context/file-types.md).
  artifactActions?: (context: ArtifactActionContext & { manifest: Manifest }) => readonly ArtifactAction[];
  // What the module shows on the app's front page: a block of its own, usually a few of its items with a link to
  // all of them (draw it with HomeSection, src/platform/app/items/HomeSection.tsx). It decides what is useful to show and
  // may draw nothing. Leave it out for a module whose page the rail already reaches and has nothing to add.
  overview?: ComponentType<{ manifest: Manifest }>;
  // Where its overview sits on the front page, low first, when that differs from `order`: while you run the app locally
  // (where your own work comes first) and on the deployed site (where what colleagues come for does).
  homeOrder?: { local?: number; deployed?: number };
  // Groups of its own in the palette, in the modules' `order`, each entry a PaletteItem. The shell lists every place on the
  // rail itself.
  palette?: ComponentType<PaletteContext>;
  // The browser half of its folder artifact (ModuleSpec.folderArtifact). `Page` opens one, in place of the viewer, at the
  // address of any of its files (`item`), beside the prototype's navigation. `create` makes one, from the "+" over a
  // prototype's artifacts. The rest draws one on its prototype's Overview, where the platform draws the card: `Cover`, its
  // picture; `Menu`, its "…" menu (an ActionMenu); `Mark`, a small mark at the end of the card's last line; and
  // `Selection`, what can be done with several at once: with it, cards can be selected, and it draws the bar's actions.
  folderArtifact?: {
    icon: IconSvgElement;
    Page: ComponentType<FolderArtifactProps & { item: Artifact }>;
    create?: { label: string; Dialog: CreationDialog };
    Cover: ComponentType<FolderArtifactProps>;
    Menu?: ComponentType<FolderArtifactProps>;
    Mark?: ComponentType<FolderArtifactProps>;
    Selection?: ComponentType<{ proto: Prototype; folders: readonly PlacedFolderArtifact[] }>;
  };
  prototypePages?: readonly PrototypePage[];
  // How files stand with a module that keeps them somewhere besides Git, for the places that list
  // files (a module's own pages). Given repository paths, it returns a status for the ones it
  // keeps and leaves the rest out. It's a hook: called in the same order every render, as useActions is. Read it with
  // useFileStatus (extensions.ts).
  useFileStatus?: (paths: readonly string[]) => Readonly<Record<string, FileStatus>>;
  /** @stable Where the shared Documentation address (/documentation) opens, instead of the Context & Skills browser. Receives the manifest; return undefined to leave the default. */
  landing?: (manifest: Manifest) => string | undefined;
};

const apps = import.meta.glob<ModuleApp>('/__studio_modules__/app.tsx', { eager: true, import: 'default' });
const idOf = (path: string) => path.split('/').at(-2)!;

export type InstalledModule = { spec: ModuleSpec; app: ModuleApp };

// The modules that are installed, on, work with this platform, and have an app, in order.
const moduleApps: InstalledModule[] = Object.entries(apps)
  .flatMap(([path, app]) => {
    const spec = MODULES.find(m => m.id === idOf(path));
    return spec && isEnabled(spec.id) && compatible(spec) && (!app.localOnly || import.meta.env.DEV)
      ? [{ spec, app }]
      : [];
  })
  .sort((a, b) => a.app.order - b.app.order);

// Readers get them through extensions.ts, so nothing else imports this file and every module's app with it.
installModuleApps(moduleApps);
