// How the shell frames the page: the one place that decides what of the studio is around it (README of the prototypes
// module, "Frames"). App.tsx draws the rail or the immersive bar by it (MainNav.tsx), and the section navigation
// (shell/nav/SectionNav.tsx) is a column beside the page or a panel over it.
//   studio      docked: the rail, and each section's navigation fixed beside the page
//   immersive   floating: the page gets the whole window, with a small floating bar for the places, search and the
//               page's navigation, which opens over the page when asked for
//   downloaded  a downloaded prototype: its navigation, and nothing else of the studio, which isn't there
// The studio declares which of studio and immersive a page opens in, in a local studio and on the published site
// (studio.config.json `frame`): typically docked locally, where you build, and floating on the published site, where
// people view. Anyone, visitors included, can switch on every page (Dock navigation on the immersive bar, Float navigation
// on the rail), and the browser remembers it for every page, so the way back is always where the choice was made. It's
// never in an address, so every link opens as the studio or the person chose.
import { createContext, useCallback, useContext, useState } from 'react';
import { CONFIG } from '@/platform/app/data/config';
import { downloaded } from '@/platform/app/data/downloaded';
import { FRAMES, type FrameName } from '@/platform/core/config';

export type Frame = FrameName | 'downloaded';

type FrameState = {
  frame: Frame;
  /** Whether switching is offered: on every page of the studio. */
  switchable: boolean;
  /** Switch between studio and immersive, remembered by this browser. */
  toggle: () => void;
};

export const FrameContext = createContext<FrameState>({ frame: 'studio', switchable: false, toggle: () => {} });
export const useFrame = () => useContext(FrameContext);

// The person's own choice, if they made one, remembered by the browser like the navigation's open or closed.
const CHOICE_KEY = 'design-studio:frame';
function chosen(): FrameName | null {
  try {
    const value = localStorage.getItem(CHOICE_KEY);
    return (FRAMES as readonly (string | null)[]).includes(value) ? (value as FrameName) : null;
  } catch {
    return null;
  }
}

/** The frame the studio declares here: its local one in a local studio, its published one on the deployed site. */
const declaredFrame = (): FrameName => CONFIG.frame[import.meta.env.DEV ? 'local' : 'published'];

/** The frame App.tsx provides. A studio page embedded in another page never takes the person's choice, which belongs to
 * the page around it. */
export function useFrameState(): FrameState {
  const [choice, setChoice] = useState<FrameName | null>(() => (window.top === window ? chosen() : null));
  const own = choice ?? declaredFrame();
  const toggle = useCallback(() => {
    const next = own === 'studio' ? 'immersive' : 'studio';
    try {
      localStorage.setItem(CHOICE_KEY, next);
    } catch {}
    setChoice(next);
  }, [own]);
  // A downloaded prototype has no studio to come back to, so it has one frame.
  return { frame: downloaded ? 'downloaded' : own, switchable: !downloaded, toggle };
}
