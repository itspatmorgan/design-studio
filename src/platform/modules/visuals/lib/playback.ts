import { createContext, useCallback, useEffect, useRef, type Context } from 'react';

// A visual that plays in steps hands its playback to the frame around it, so the frame holds only the picture and the
// controls are drawn by whoever is showing it (the stage's playback bar, Playback.tsx).
//
// The contract is a React context a visual's own code reads. It's registered once per page under a shared name, so a design
// system can meet it without importing this module (its code also ships to websites that have no Visuals):
//
//   const host = useContext(globalThis[Symbol.for('design-studio/visual-playback')]);
//   host?.({ title, caption, steps, current, complete, cut, running, button, jump, press });  // and host?.(null) when it goes
//
// Inside a Frame there is always a host, so a visual draws no caption or controls of its own there.

/** What a visual says about its playback: plain values, so they can cross from its frame to the page. */
export type PlaybackState = {
  /** What plays, in words that follow "Play": "the sign-up page". */
  title: string;
  /** The current step's caption, as it's shown wherever the visual is used; none where the picture explains itself. */
  caption?: string;
  steps: { caption: string; ms: number }[];
  current: number;
  /** Every step has played. */
  complete: boolean;
  /** Changes whenever the current step starts over. */
  cut: string;
  running: boolean;
  /** What the button does now; none under reduced motion. */
  button: 'play' | 'pause' | 'replay' | null;
};
export type Playback = PlaybackState & { jump: (step: number) => void; press: () => void };
export type AnnouncePlayback = (playback: Playback | null) => void;

const key = Symbol.for('design-studio/visual-playback');
export const PlaybackHost: Context<AnnouncePlayback | null> = ((globalThis as Record<symbol, unknown>)[key] ??=
  createContext<AnnouncePlayback | null>(null)) as never;

/** From a visual's frame to the page showing it, and back. */
export const PLAYBACK = 'visual:playback';
export type PlaybackMessage = { type: typeof PLAYBACK; playback: PlaybackState | null };
export type PlaybackCommand = { type: typeof PLAYBACK; do: 'report' | 'press' | { jump: number } };

/** Where to post: the page's own origin, or any for a downloaded page, whose origin can't be named. Receivers check the sender. */
export const playbackTarget = () =>
  window.location.origin === 'null' || window.location.origin === 'file://' ? '*' : window.location.origin;

/** For a Frame: takes the playback a visual announces, reports it to the page around, and passes on what that page asks for. */
export function useReportPlayback(): AnnouncePlayback {
  const latest = useRef<Playback | null>(null);
  const report = useCallback(() => {
    if (window.parent === window) return;
    const { jump: _jump, press: _press, ...state } = latest.current ?? ({} as Playback);
    window.parent.postMessage(
      { type: PLAYBACK, playback: latest.current && state } satisfies PlaybackMessage,
      playbackTarget(),
    );
  }, []);
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window.parent || event.data?.type !== PLAYBACK) return;
      const { do: ask } = event.data as PlaybackCommand;
      if (ask === 'report') {
        if (latest.current) report();
      } else if (ask === 'press') latest.current?.press();
      else if (ask) latest.current?.jump(ask.jump);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [report]);
  return useCallback(
    playback => {
      latest.current = playback;
      report();
    },
    [report],
  );
}
