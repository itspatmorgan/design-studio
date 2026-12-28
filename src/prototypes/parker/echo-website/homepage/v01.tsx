/** @studio-id 4jbjnqhqnabfmsek */
import { Frame, defineVisual } from '@module/visuals';
import { LinkPreview } from '../_components/preview';

export const visual = defineVisual({
  format: 'link-preview',
  type: 'link-preview',
  direction: 'Too much to read in a small preview. Fill it with our cobalt, make the headline larger, and crop in on the inbox.',
});

export default function HomepagePreview() {
  return (
    <Frame format={visual.format}>
      <LinkPreview tone="light" />
    </Frame>
  );
}
