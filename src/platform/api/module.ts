// #studio/module: module declarations and the platform version. Safe in browser and Node code.
// Team modules (src/modules/<id>/) import platform code only through #studio/* (src/platform/context/modules.md).

/** The declaration a module's module.ts exports as its default. */
export type { ModuleSpec } from '../core/modules/index.ts';
/** Declares a module's dev-server routes (server.ts, default export): who may call each, its input check, and its work. */
export { defineRoutes, RouteError, objectInput } from '../core/modules/routes.ts';
/** A module's routes, one route, and what a route is handed: who is asking, its item, and the section's files. */
export type {
  ModuleRoutes,
  Route,
  RouteAllow,
  RouteAsker,
  RouteContent,
  RouteContext,
  RouteItem,
} from '../core/modules/routes.ts';
/** The default export of a module's check.ts, run by pnpm check while the module is enabled. */
export type { ModuleCheck } from '../core/modules/index.ts';
/** The default export of a module's uses.ts: what still needs the module, which keeps it from being turned off or removed. */
export type { ModuleUses } from '../core/modules/index.ts';
/** The default export of a module's build.ts: the data it adds to the manifest, folders the dev server watches, and the source files it exposes. */
export type { ArtifactDescription, FolderArtifact, ModuleBuild, PlacedFolderArtifact } from '../core/modules/index.ts';
/** A picture a module's build asks for, of a file in a prototype it adds artifacts to. */
export type { ModuleCoverRequest } from '../core/cover.ts';
/** A module's build.ts `pictures`: cards' pictures kept for everyone, somewhere besides Git. */
export type { PictureStore } from '../core/modules/index.ts';
/** The platform contract version this copy offers; a module's `requires` names the oldest it works with. */
export { PLATFORM_VERSION } from '../core/modules/index.ts';
/** The resolved studio configuration used by settings clients and validators. */
export type { StudioConfig } from '../core/config.ts';
/** Validates declared Admin assignments against the current contributor inventory. */
export { adminProblems } from '../core/config.ts';

/** A lazy JSON asset and its repository-relative dependency watches. */
export type { BuildAsset } from '../core/modules/index.ts';
