/** @studio-id q7wm3xk9td5hbn2r */
import { FORMATS, Frame, defineVisual, useFormat } from '@module/visuals';
import { EchoArt } from '../_components/echo-art';

// The launch announcement's picture, drawn once and laid out twice: wide for the article, tall for a social post.
export const visual = defineVisual({ format: 'cover', alsoAt: ['social-portrait'], type: 'article-cover' });

export default function LaunchPost() {
  const format = useFormat(visual);
  return (
    <Frame format={format}>
      <EchoArt width={FORMATS[format].width} height={FORMATS[format].height} />
    </Frame>
  );
}
