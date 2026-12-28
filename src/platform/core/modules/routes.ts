// The contract for a module's dev-server routes (<module folder>/server.ts, default export: defineRoutes({ … })),
// served at POST /__studio/<module>/<route> while the app runs locally; the published site has no server. Each route
// says who may call it, checks its input, and does its work with what the platform hands it: who is asking, the item
// it is about, and `content`, the module's section files, written with the same authority CI checks
// (node/lib/module-routes.ts). It answers with an object, or throws a RouteError with the sentence a person or agent
// should act on; anything else thrown is answered as a 400 with its message.
//
// No types reach the browser from here: a route's client sends JSON with callModule and reads { error } on failure.

/** Who is asking: their contributor key, their permanent contributor ID, and their role in this studio. Each is null
 * when nobody is set up. */
export type RouteAsker = { key: string | null; id: string | null; role: 'admin' | 'contributor' | null };

/** Who may call a route. `anyone`: no one needs to be set up. `contributor`: a registered contributor.
 * `item-editor`: whoever may change the item the route names (its `item`), as it stood before the change: a section
 * item's maintainers (its meta.json), or a prototype's owner and the Admins. `admin`: one of the studio's Admins. */
export type RouteAllow = 'anyone' | 'contributor' | 'item-editor' | 'admin';

/** The item a route is about, found by its permanent ID: one of the module's section items or, for a module with a folder
 * artifact (ModuleSpec.folderArtifact), a prototype. */
export type RouteItem = {
  /** Its permanent ID (meta.json studioId). */
  id: string;
  /** Its folder's name. */
  folder: string;
  /** Its folder's path in the repository, such as src/prototypes/samples/onboarding. */
  path: string;
  /** Its own files, with paths relative to its folder. Reading is open; only whoever may change the item writes them. */
  files: RouteContent;
  /** Its meta.json, as read before the change. */
  meta: Record<string, unknown>;
};

/** The files of a folder a route works in: the module's section, or one item (RouteItem.files). For the section, paths are
 * relative to the section folder, and reading is open;
 * writing follows the section's authority: a file the module declares it owns at the section's top (ModuleSpec
 * section.owns) is changed by Admins; a file inside an item by that item's maintainers; a new item's folder by any
 * contributor, who must list themself as a maintainer in its meta.json. Writes are atomic. */
export type RouteContent = {
  /** The folder's absolute path, for reading. */
  dir: string;
  /** A file's text, or undefined when there's none. */
  read(file: string): string | undefined;
  /** Writes a file, making its folder if needed. */
  write(file: string, text: string): void;
  /** Changes a file's text: `change` gets its current text (undefined for none) and returns the new text. Writes only
   * when that differs. */
  update(file: string, change: (text: string | undefined) => string): void;
  /** Changes a JSON file: `change` gets its parsed value (undefined for none) and returns the new value, written with
   * two-space indentation and a final newline. */
  updateJson<T>(file: string, change: (value: T | undefined) => T): void;
};

export type RouteContext<Input> = {
  input: Input;
  asker: RouteAsker;
  /** The item `item` names, for a route that names one. */
  item: RouteItem | null;
  /** The module's section files, for a module with a section folder. */
  content: RouteContent | null;
  /** The repository's root folder. */
  root: string;
  /** Whether another module is on, for a route that does more with it, such as isEnabled('media'). Ask before doing
   *  the work, so a route refuses at once rather than after it. The module declares each one it asks about in its
   *  module.ts (`worksWith`), as for the app's isEnabled. */
  isEnabled(id: string): boolean;
};

export type Route<Input = unknown> = {
  allow: RouteAllow;
  /** Checks the request's JSON and returns it typed, or throws a RouteError (400) saying what's wrong. */
  input(body: unknown): Input;
  /** The permanent ID of the item the route is about, from its input. Required for `item-editor`. */
  item?(input: NoInfer<Input>): string;
  run(context: RouteContext<NoInfer<Input>>): object | Promise<object>;
};

// biome-ignore lint/suspicious/noExplicitAny: each route keeps its own input type.
export type ModuleRoutes = Record<string, Route<any>>;

/** Declares a module's routes (server.ts, default export). Each route's input type comes from its `input` check. */
export const defineRoutes = <Inputs extends Record<string, unknown>>(
  routes: { [K in keyof Inputs]: Route<Inputs[K]> },
) => routes as ModuleRoutes;

/** An answer that isn't a success: the sentence to act on, its HTTP status (400 unless said), and any fields a client
 * reads beside the sentence, such as { code: 'changed' } for a source that changed on disk (a 409). */
export class RouteError extends Error {
  status: number;
  detail: Record<string, unknown>;
  constructor(message: string, status = 400, detail: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.detail = detail;
  }
}

/** A plain object from the request's JSON, or a RouteError saying `what` is invalid. */
export function objectInput(body: unknown, what = 'request'): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new RouteError(`Invalid ${what}.`);
  return body as Record<string, unknown>;
}
