// What the module says about a visual in a few words, the same wherever a card shows one. Plain functions, so the build and
// the browser share them.
import { FORMATS } from './lib/formats.ts';
import { leadOf } from './exportPlan.ts';
import type { Visual, VisualType, VisualVersion } from './visuals.ts';

/** A version's name: v01 for launch-post/v01.tsx. */
export const fileOfVersion = (version: Pick<VisualVersion, 'path'>) =>
  version.path
    .split('/')
    .at(-1)!
    .replace(/\.tsx$/, '');

/** What it is: its visual type, or only that it's a visual when it has none, and its size: "Product scene · 1120×720". */
export const sizeAndType = (visual: Visual, visualType: VisualType | undefined) => {
  const format = FORMATS[leadOf(visual).format];
  return `${visualType?.label ?? 'Visual'} · ${format.width}×${format.height}`;
};

/** Which version its card shows, whether it's the one in use, and how many there are: "Picked v03, live · 8 versions",
 *  "Picked v04 · v03 live · 8 versions" while a new pick waits to be put to use, or "No pick yet · 3 versions". The rest of
 *  the review (what's rejected, what's in the running) is the visual's own page's to show. */
export const standingOf = (visual: Visual) => {
  const count = `${visual.versions.length} ${visual.versions.length === 1 ? 'version' : 'versions'}`;
  const { selected, live } = visual;
  const pick = !selected
    ? 'No pick yet'
    : live?.studioId === selected.studioId
      ? `Picked ${fileOfVersion(selected)}, live`
      : `Picked ${fileOfVersion(selected)}`;
  return [pick, live && live.studioId !== selected?.studioId && `${fileOfVersion(live)} live`, count]
    .filter(Boolean)
    .join(' · ');
};
