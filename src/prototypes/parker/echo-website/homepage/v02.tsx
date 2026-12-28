/** @studio-id ec2rtmkgvmq387hr */
import { Frame, defineVisual } from '@module/visuals';
import { LinkPreview } from '../_components/preview';

export const visual = defineVisual({ format: 'link-preview', type: 'link-preview', status: 'selected' });

export default function HomepagePreview() {
  return (
    <Frame format={visual.format}>
      <LinkPreview tone="cobalt" />
    </Frame>
  );
}
