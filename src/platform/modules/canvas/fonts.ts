// Excalidraw fetches its fonts from a CDN unless it's told where they are. The studio serves them itself (vite.ts), so a
// canvas looks right offline and on a network that blocks the CDN. Imported before a canvas draws. A downloaded prototype
// has no files beside it, so it still uses the CDN, as Chinese, Japanese and Korean text does anywhere (13 MB of fonts).
import { downloaded } from '@/platform/app/data/downloaded';
import { FONTS_PATH } from './fontsPath';

declare global {
  interface Window {
    EXCALIDRAW_ASSET_PATH?: string;
  }
}

if (!downloaded) window.EXCALIDRAW_ASSET_PATH = `${import.meta.env.BASE_URL}${FONTS_PATH}/`;
