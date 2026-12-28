// @module/visuals: the public library prototypes import. A visual is a view whose module also exports `visual`, made with
// defineVisual: its format, its visual type and where the version stands. Plain values, two layout components and useFormat
// (which reads the view's address through @module/prototypes), so the same entry serves while the module is off (off.ts).
export { FORMATS, aspectOf, formatOf, type Format, type FormatId } from './formats';
export { Frame } from './Frame';
export { Stage } from './Stage';
export { defineVisual, type VisualMeta } from './visual';
export { useFormat } from './useFormat';
