// Where visuals are kept: in prototypes, src/prototypes/<person>/<id>/. Here a prototype's ID is that path, "samples/launch",
// which the command line and prompts name. A plain function, so the build, the routes, the command line and the browser share it.

/** A prototype's folder in the repository, from its ID. */
export const prototypeDir = (prototype: string) => `src/prototypes/${prototype}`;
