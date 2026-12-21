// The DialKit panel in a local Studio's view preview, loaded only there (index.tsx). It is DialKit's own panel, in
// Studio's color mode; its Save writes tuned values into the view's code through DialKit's Vite helper (vite.ts).
// Studio curates its look (STYLE), adds the hide shortcut, and answers the app's request for live values, which
// Remove keeps.
import 'dialkit/styles.css';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { DialRoot, DialStore, type ControlMeta } from 'dialkit';
import {
  CHANNEL,
  isHidden,
  isToggleShortcut,
  sameTarget,
  setHidden,
  subscribeHidden,
  type ChannelMessage,
  type Panels,
  type Target,
} from './shared';

const HOST = 'data-studio-dialkit';

// Studio's sliders icon (Hugeicons SlidersHorizontalIcon, MIT), the one DialKit's menu items use, for the collapsed
// panel button in place of DialKit's own, so the button matches the rest of Studio's outline set.
const SLIDERS = [
  'M3.99963 5.00055L9.99963 5.00031',
  'M12.9996 5.00031L19.9996 5.00031',
  'M15.9996 9.00031L15.9996 15.0003',
  'M9.99963 2.00031L9.99963 8.00031',
  'M11.9996 16.0003L11.9996 22.0003',
  'M15.9996 12.0001L19.9996 12.0003',
  'M3.99963 12.0005L12.9996 12.0003',
  'M11.9996 19.0003L19.9996 19.0003',
  'M3.99963 19.0005L8.99963 19.0003',
];
const slidersMask = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.5' stroke-linecap='round'>${SLIDERS.map(d => `<path d='${d}'/>`).join('')}</svg>`,
)}")`;

// Studio's curation of DialKit's panel (README.md): Studio's popover look, one white (dark: near-black) card with a
// hairline ring and a large shadow, and a hairline between groups, where DialKit 3 draws each group as its own flat
// gray card with no shadow (the values are Studio's theme tokens written out, since the panel renders inside the view,
// under the view's own system); one line in a group with no dials yet, in place of its controls; the outline sliders
// icon when collapsed; and the playback speed button only where there is motion to slow. These
// select DialKit's class names, so check them after each DialKit upgrade.
const STYLE = `
  .dialkit-root[data-theme='light'] { --dial-glass-bg: oklch(1 0 0); --dial-border: oklch(0.145 0 0 / 0.1); --dial-shadow: 0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1); --dial-shadow-collapsed: var(--dial-shadow); }
  .dialkit-root[data-theme='dark'] { --dial-glass-bg: oklch(0.205 0 0); --dial-border: oklch(1 0 0 / 0.1); --dial-shadow: 0 10px 15px -3px rgb(0 0 0 / 0.4), 0 4px 6px -4px rgb(0 0 0 / 0.4); --dial-shadow-collapsed: var(--dial-shadow); }
  .dialkit-root .dialkit-panel { --join: 0px; --panel-gap: 1px; }
  .dialkit-root .dialkit-panel .dialkit-panel-inner:not([data-bubble]):not([data-morphing]) { border-radius: var(--edge); background: linear-gradient(var(--dial-border), var(--dial-border)), var(--dial-glass-bg); box-shadow: 0 0 0 1px var(--dial-border), var(--dial-shadow) !important; transition: box-shadow 0.2s ease-out; }
  .dialkit-root .dialkit-panel-controls:not(:has(> .dialkit-folder-content .dialkit-folder-inner > *)) > .dialkit-folder-header :is(.dialkit-panel-section-toolbar-clip, .dialkit-panel-actions) { display: none; }
  .dialkit-root .dialkit-panel-controls:not(:has(> .dialkit-folder-content .dialkit-folder-inner > *)) > .dialkit-folder-header::after { content: 'No dials yet. Ask your agent to add some.'; display: block; padding: 0 var(--panel-inset, 0) 12px; font-size: 13px; line-height: 1.5; color: var(--dial-text-label); }
  .dialkit-root .dialkit-panel-inner[data-collapsed='true'] .dialkit-panel-icon { visibility: hidden; }
  .dialkit-root .dialkit-panel-inner[data-collapsed='true']::after { content: ''; position: absolute; top: 12px; right: 12px; width: 16px; height: 16px; background: var(--dial-text-focus); -webkit-mask: ${slidersMask} center / contain no-repeat; mask: ${slidersMask} center / contain no-repeat; pointer-events: none; }
  html:not([data-studio-dialkit-motion]) .dialkit-speed { display: none; }
`;

// DialKit's speed button slows timelines and progress dials' playback; without either it has nothing to do.
const hasMotion = (controls: ControlMeta[]): boolean =>
  controls.some(control => control.type === 'progress' || hasMotion(control.children ?? []));
const showsSpeed = () =>
  DialStore.getPanels('timeline').length > 0 || DialStore.getPanels('panel').some(panel => hasMotion(panel.controls));

const target = (): Target | null => {
  try {
    return JSON.parse(document.documentElement.dataset.previewTarget ?? '');
  } catch {
    return null;
  }
};
const livePanels = (): Panels =>
  DialStore.getPanels('panel').map(panel => ({ name: panel.name, values: DialStore.getValues(panel.id) }));

export function start() {
  if (document.querySelector(`[${HOST}]`)) return;
  const host = document.createElement('div');
  host.setAttribute(HOST, '');
  document.body.append(host);
  const style = document.createElement('style');
  style.textContent = STYLE;
  document.head.append(style);
  const motion = () => document.documentElement.toggleAttribute('data-studio-dialkit-motion', showsSpeed());
  motion();
  DialStore.subscribeGlobal(motion);
  createRoot(host).render(<StudioDials />);
  const channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = ({ data }: MessageEvent<ChannelMessage>) => {
    if (data?.kind === 'request' && sameTarget(data.target, target()))
      channel.postMessage({ kind: 'values', id: data.id, panels: livePanels() } satisfies ChannelMessage);
  };
  window.addEventListener('keydown', event => {
    if (!isToggleShortcut(event)) return;
    event.preventDefault();
    setHidden(!isHidden());
  });
}

function StudioDials() {
  const hidden = useSyncExternalStore(subscribeHidden, isHidden);
  const dark = useDarkTheme();
  return hidden ? null : <DialRoot theme={dark ? 'dark' : 'light'} />;
}

// Studio's theme reaches the preview as a class on its root element.
function useDarkTheme() {
  const read = () => document.documentElement.classList.contains('dark');
  const [dark, setDark] = useState(read);
  useEffect(() => {
    const observer = new MutationObserver(() => setDark(read()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);
  return dark;
}
