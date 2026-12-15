// The DialKit panel in a local Studio's view preview, loaded only there (index.tsx). It is DialKit's own panel, in
// Studio's color mode; its Save changes writes tuned values into the view's code through DialKit's Vite helper
// (vite.ts). Studio adds the hide shortcut and answers the app's request for live values, which Remove keeps.
import 'dialkit/styles.css';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { DialRoot, DialStore } from 'dialkit';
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
