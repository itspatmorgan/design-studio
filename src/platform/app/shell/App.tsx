import { useCallback, useEffect, useMemo, useState } from 'react';
import { HeadContent, Outlet } from '@tanstack/react-router';
import MainNav from '@/platform/app/shell/MainNav';
import { cn } from '#studio/runtime';
import { TooltipProvider } from '@/platform/systems/studio/components/tooltip';
import { Toaster } from '@/platform/systems/studio/components/toast';
import { CommandPaletteProvider } from '@/platform/app/shell/CommandPalette';
import {
  ColorModeContext,
  SectionNavContext,
  SectionNavPresenceContext,
  useColorMode,
  usePhone,
  useSectionNav,
} from '@/platform/app/shell/appPrefs';

import NavigationProgress from './NavigationProgress';
import { FrameContext, useFrameState } from './frame';
import { useWhere } from './places';

// The root route's layout: the rail (a top bar on a phone) or the immersive bar, the current page, and the ⌘K palette.
export default function App() {
  const { preference, setPreference } = useColorMode();
  const colorModeState = useMemo(() => ({ preference, setPreference }), [preference, setPreference]);
  // What of the studio is around the page (frame.tsx): the rail, the immersive bar, or a downloaded prototype's menu.
  const where = useWhere();
  const frame = useFrameState();
  const phone = usePhone();
  // The section navigation is a sheet over the page on a phone, a panel floating over it immersive, and a column docked
  // beside it in the studio (appPrefs.ts).
  const immersive = frame.frame === 'immersive';
  const sectionNav = useSectionNav(phone ? 'sheet' : immersive ? 'floating' : 'column');
  // How many section navigations are on the page (each SectionNav registers itself), so the rail
  // offers its hide/show toggle exactly when there is one.
  const [navs, setNavs] = useState(0);
  const registerNav = useCallback((present: boolean) => setNavs(n => n + (present ? 1 : -1)), []);
  // Going somewhere closes the phone navigation sheet.
  const { pathname } = where;
  const { close } = sectionNav;
  useEffect(close, [pathname, close]);
  const navState = useMemo(
    () => ({ open: sectionNav.open, close, mode: sectionNav.mode }),
    [sectionNav.open, close, sectionNav.mode],
  );

  return (
    <TooltipProvider>
      <HeadContent />
      <ColorModeContext.Provider value={colorModeState}>
        <SectionNavContext.Provider value={navState}>
          <SectionNavPresenceContext.Provider value={registerNav}>
            <FrameContext.Provider value={frame}>
              <CommandPaletteProvider>
                <div className={phone ? 'flex h-dvh flex-col overflow-hidden' : 'flex h-dvh overflow-hidden'}>
                  <MainNav sectionNav={navs > 0 ? sectionNav : null} phone={phone} where={where} />
                  {/* Immersive, the bar floats over the page's top left, so a page starts below it, by
                      --studio-bar-room, and scrolls up under it. A page that scrolls by itself is a PageScroll, which
                      keeps that room inside what scrolls. A page that fills the window itself (data-full-bleed: a
                      view's own page, a canvas, a system's pages) gets all of it, and keeps its top clear of the bar by
                      that room, or its top left by --studio-bar-inset (ImmersiveBar.tsx). */}
                  <div
                    className={cn(
                      'flex min-h-0 min-w-0 flex-1 flex-col overflow-auto overscroll-contain',
                      immersive &&
                        '[--studio-bar-room:4rem] pt-(--studio-bar-room) has-[[data-full-bleed]]:pt-0 in-data-picturing:[--studio-bar-room:0rem]',
                    )}
                  >
                    <Outlet />
                  </div>
                </div>
              </CommandPaletteProvider>
            </FrameContext.Provider>
          </SectionNavPresenceContext.Provider>
        </SectionNavContext.Provider>
      </ColorModeContext.Provider>
      <NavigationProgress />
      <Toaster />
    </TooltipProvider>
  );
}
