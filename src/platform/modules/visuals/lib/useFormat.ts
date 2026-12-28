import { useSearchParams } from '@module/prototypes';
import type { FormatId } from './formats';
import type { VisualMeta } from './visual';

/** The format a visual is being drawn at: its `format`, or one of its `alsoAt` when its address asks for it
 *  (`?format=social-portrait`), as the Visuals stage and an export do. A view with several formats lays itself out for
 *  the one this returns:
 *
 *    const format = useFormat(visual);
 *    return <Frame format={format}>{format === 'social-portrait' ? <Tall /> : <Wide />}</Frame>;
 */
export function useFormat(visual: VisualMeta): FormatId {
  const asked = useSearchParams().get('format');
  return asked && visual.alsoAt?.includes(asked as FormatId) ? (asked as FormatId) : visual.format;
}
