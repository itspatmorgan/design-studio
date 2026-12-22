// App UI preferences, saved in localStorage so they survive a reload.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { flushSync } from 'react-dom';

const COLOR_MODE_KEY = 'design-studio:color-mode'; // "light" | "dark"; unset = follow the system
const SECTION_NAV_KEY = 'design-studio:section-nav'; // "open" | "closed"
const SECTION_NAV_WIDTH_KEY = 'design-studio:section-nav-width'; // pixels
const SHOW_ALL_FILES_KEY = 'design-studio:show-all-files'; // "shown" | "hidden"

const systemMode = () => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

// Studio follows the device's light or dark mode unless you pick one in search (⌘K, Appearance). Rendered
// systems resolve it within their ThemeScope.
export type ColorPreference = 'light' | 'dark' | 'system';
const savedPreference = (): ColorPreference => {
  const saved = localStorage.getItem(COLOR_MODE_KEY);
  return saved === 'light' || saved === 'dark' ? saved : 'system';
};

export function useColorMode() {
  const [preference, setPreferenceState] = useState(savedPreference);
  const [system, setSystem] = useState(systemMode);
  const colorMode = preference === 'system' ? system : preference;

  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', colorMode === 'dark');
  }, [colorMode]);

  useEffect(() => {
    const query = matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setSystem(systemMode());
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  const setPreference = useCallback((next: ColorPreference) => {
    const apply = () =>
      flushSync(() => {
        if (next === 'system') localStorage.removeItem(COLOR_MODE_KEY);
        else localStorage.setItem(COLOR_MODE_KEY, next);
        setPreferenceState(next);
      });
    // Cross-fade when the browser supports it and motion is welcome.
    if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.startViewTransition(apply);
    } else apply();
  }, []);

  return { colorMode, preference, setPreference };
}

// The color mode preference, for the search palette's Appearance commands.
export const ColorModeContext = createContext<{
  preference: ColorPreference;
  setPreference: (preference: ColorPreference) => void;
}>({ preference: 'system', setPreference: () => {} });

// True when focus is in a text field, so shortcuts don't steal keystrokes.
export const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

// Phone width: below Tailwind's `sm`. The shell turns its rail into a top bar and the section navigation
// into a sheet, and views whose system declares no screen this narrow are scaled to fit (view/ViewFrame.tsx).
const PHONE_QUERY = '(max-width: 639px)';
export function usePhone() {
  return useSyncExternalStore(
    listener => {
      const query = matchMedia(PHONE_QUERY);
      query.addEventListener('change', listener);
      return () => query.removeEventListener('change', listener);
    },
    () => matchMedia(PHONE_QUERY).matches,
  );
}

// The section navigation's open/closed state, shared by every section (Prototypes, the system content,
// Systems, and any module's section). ⌘; (Ctrl+; on Windows) and the rail's toggle change it. On a phone it
// is a sheet over the page instead: closed until asked for, not saved, and closed again by Escape or by
// going somewhere (App.tsx, SectionNav.tsx).
export function useSectionNav() {
  const phone = usePhone();
  const [open, setOpen] = useState(() => localStorage.getItem(SECTION_NAV_KEY) !== 'closed');
  const [sheet, setSheet] = useState(false);

  useEffect(() => {
    localStorage.setItem(SECTION_NAV_KEY, open ? 'open' : 'closed');
  }, [open]);

  const toggle = useCallback(() => (phone ? setSheet(o => !o) : setOpen(o => !o)), [phone]);
  const close = useCallback(() => setSheet(false), []);
  // Leaving phone width closes the sheet, so it doesn't reappear by itself on the way back.
  useEffect(() => {
    if (!phone) setSheet(false);
  }, [phone]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const inSourceEditor = e.target instanceof HTMLElement && Boolean(e.target.closest('.cm-editor'));
      if (
        e.key !== ';' ||
        !(e.metaKey || e.ctrlKey) ||
        e.altKey ||
        e.shiftKey ||
        e.repeat ||
        e.isComposing ||
        (isTyping(e.target) && !inSourceEditor)
      )
        return;
      e.preventDefault();
      e.stopPropagation();
      toggle();
    };
    // Handle the reserved navigation shortcut before the editor's own key handling.
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [toggle]);

  useEffect(() => {
    if (!phone || !sheet) return;
    const onKeyDown = (e: KeyboardEvent) => e.key === 'Escape' && setSheet(false);
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phone, sheet]);

  return { open: phone ? sheet : open, toggle, close, phone };
}

// Whether the prototype navigation lists every file, not just what the app opens (dev only). Shared
// by the tree that shows it and the menu that switches it, and the same for every prototype.
const showAllListeners = new Set<() => void>();
export function useShowAllFiles() {
  const showAll = useSyncExternalStore(
    listener => {
      showAllListeners.add(listener);
      return () => {
        showAllListeners.delete(listener);
      };
    },
    () => localStorage.getItem(SHOW_ALL_FILES_KEY) === 'shown',
  );
  const toggle = useCallback(() => {
    localStorage.setItem(SHOW_ALL_FILES_KEY, localStorage.getItem(SHOW_ALL_FILES_KEY) === 'shown' ? 'hidden' : 'shown');
    showAllListeners.forEach(listener => listener());
  }, []);
  return [showAll, toggle] as const;
}

// Whether the section navigation is showing, and how to close its phone sheet. Each SectionNav (shell/nav/)
// reads it and hides itself.
export const SectionNavContext = createContext<{ open: boolean; close: () => void }>({ open: true, close: () => {} });
export const useSectionNavState = () => useContext(SectionNavContext);

// A SectionNav tells the shell it is on the page, hidden or not, so the rail shows the toggle
// exactly when there is a navigation to toggle.
export const SectionNavPresenceContext = createContext<(present: boolean) => void>(() => {});

// The section navigation's width, the same for every section. Drag its right edge (or focus the edge and use the
// arrow keys) to resize; double-click or Enter resets it. Saved when you let go.
export const NAV_WIDTH = { default: 220, min: 180, max: 420 };
const clampWidth = (w: number) => Math.min(NAV_WIDTH.max, Math.max(NAV_WIDTH.min, Math.round(w)));

export function useSectionNavWidth() {
  const [width, setWidth] = useState(() => {
    const saved = Number(localStorage.getItem(SECTION_NAV_WIDTH_KEY));
    return saved ? clampWidth(saved) : NAV_WIDTH.default;
  });
  const [resizing, setResizing] = useState(false);

  useEffect(() => {
    if (!resizing) localStorage.setItem(SECTION_NAV_WIDTH_KEY, String(width));
  }, [width, resizing]);

  // While dragging, keep the resize cursor everywhere and stop text from being selected.
  useEffect(() => {
    if (!resizing) return;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    return () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [resizing]);

  const handleProps = {
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      // Capture the pointer so the drag keeps its events over a preview iframe, whose window would otherwise
      // receive them, and always ends on release.
      const handle = e.currentTarget;
      handle.setPointerCapture(e.pointerId);
      const startX = e.clientX;
      const startWidth = width;
      setResizing(true);
      const onMove = (m: PointerEvent) => setWidth(clampWidth(startWidth + m.clientX - startX));
      const onEnd = () => {
        setResizing(false);
        handle.removeEventListener('pointermove', onMove);
        handle.removeEventListener('lostpointercapture', onEnd);
      };
      handle.addEventListener('pointermove', onMove);
      handle.addEventListener('lostpointercapture', onEnd);
    },
    onDoubleClick: () => setWidth(NAV_WIDTH.default),
    onKeyDown: (e: ReactKeyboardEvent<HTMLElement>) => {
      const step = e.shiftKey ? 24 : 8;
      const next = {
        ArrowLeft: width - step,
        ArrowRight: width + step,
        Home: NAV_WIDTH.min,
        End: NAV_WIDTH.max,
        Enter: NAV_WIDTH.default,
      }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      setWidth(clampWidth(next));
    },
  };

  return { width, resizing, handleProps };
}
