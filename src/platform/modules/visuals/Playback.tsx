// The playback bar: what a visual that plays in steps hands its frame (lib/playback.ts), drawn by the studio outside the
// picture. A play, pause or replay button, a segment per step that fills as it plays and jumps to it, and the step's
// caption, named as one: those words go wherever the visual is used, set in that page's own type.
import { useEffect, useRef, useState, type ReactElement, type RefObject } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowReloadHorizontalIcon, PauseIcon, PlayIcon } from '@hugeicons/core-free-icons';
import { cn } from '#studio/runtime';
import { Button, Kbd, Tooltip, TooltipContent, TooltipTrigger } from '#studio/components';
import { PLAYBACK, playbackTarget, type Playback, type PlaybackCommand, type PlaybackMessage } from './lib/playback.ts';

/** The playback of the visual drawn inside `box`, or null while it has none. `drawing` names what is drawn there, so a
 *  new drawing starts without the last one's. */
export function usePlayback(box: RefObject<HTMLElement | null>, drawing: string): Playback | null {
  const [playback, setPlayback] = useState<Playback | null>(null);
  useEffect(() => {
    setPlayback(null);
    const frame = () => box.current?.querySelector('iframe')?.contentWindow;
    const ask = (what: PlaybackCommand['do']) =>
      frame()?.postMessage({ type: PLAYBACK, do: what } satisfies PlaybackCommand, playbackTarget());
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type !== PLAYBACK || !event.source || event.source !== frame()) return;
      const { playback: state } = event.data as PlaybackMessage;
      setPlayback(state && { ...state, jump: step => ask({ jump: step }), press: () => ask('press') });
    };
    window.addEventListener('message', onMessage);
    // One that was already playing before this page listened says so again.
    ask('report');
    return () => window.removeEventListener('message', onMessage);
  }, [box, drawing]);
  return playback;
}

function Tip({ label, keys, children }: { label: string; keys?: string; children: ReactElement }) {
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent side='top'>
        {label}
        {keys && <Kbd>{keys}</Kbd>}
      </TooltipContent>
    </Tooltip>
  );
}

// The current step's fill, running for the step's own length and held where it is while paused.
function Fill({ ms, running }: { ms: number; running: boolean }) {
  const bar = useRef<HTMLSpanElement>(null);
  const motion = useRef<Animation | null>(null);
  useEffect(() => {
    motion.current = bar.current!.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], {
      duration: Math.max(1, ms),
      fill: 'both',
    });
    motion.current.pause();
    return () => motion.current?.cancel();
  }, [ms]);
  useEffect(() => {
    if (running && motion.current?.playState !== 'finished') motion.current?.play();
    else if (!running) motion.current?.pause();
  }, [running, ms]);
  return <span ref={bar} className='absolute inset-0 origin-left rounded-full bg-foreground/70' />;
}

const BUTTON = {
  play: { label: 'Play', icon: PlayIcon },
  pause: { label: 'Pause', icon: PauseIcon },
  replay: { label: 'Replay', icon: ArrowReloadHorizontalIcon },
} as const;

export function PlaybackBar({
  playback,
  keys = true,
  wrap = false,
  className,
}: {
  playback: Playback /** Space plays and pauses it. */;
  keys?: boolean /** The caption takes a line of its own above, as wide as the positioned box the bar is in. */;
  wrap?: boolean;
  className?: string;
}) {
  const { steps, current, complete, cut, running, button, caption, title } = playback;
  const press = useRef(playback.press);
  press.current = playback.press;
  useEffect(() => {
    if (!keys || !button) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== ' ' || event.metaKey || event.ctrlKey || event.altKey) return;
      // Space on a control presses that control, and in a field it's a space.
      if ((event.target as HTMLElement).closest('button, a, input, textarea, [contenteditable], [role="separator"]'))
        return;
      event.preventDefault();
      press.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [keys, button]);
  const action = button && BUTTON[button];
  return (
    <div role='group' aria-label='Playback' className={cn('flex min-w-0 items-center gap-x-2', className)}>
      {action && (
        <Tip label={action.label} keys={keys ? 'Space' : undefined}>
          <Button
            variant='ghost'
            size='icon-sm'
            aria-label={`${action.label} ${title}`}
            onClick={playback.press}
            className='shrink-0 text-muted-foreground'
          >
            <HugeiconsIcon icon={action.icon} size={14} />
          </Button>
        </Tip>
      )}
      {steps.length > 1 && (
        <ol className='flex shrink-0 items-center' aria-label='Steps'>
          {steps.map((step, i) => {
            const on = i === current && !complete;
            return (
              <li key={i} className='flex'>
                <Tip label={step.caption}>
                  <button
                    type='button'
                    aria-label={`Step ${i + 1} of ${steps.length}: ${step.caption}`}
                    aria-current={on ? 'step' : undefined}
                    onClick={() => playback.jump(i)}
                    className='group flex h-7 w-7 items-center px-0.5 outline-none'
                  >
                    <span className='relative h-[3px] w-full overflow-hidden rounded-full bg-foreground/15 transition-colors group-hover:bg-foreground/30 group-focus-visible:ring-2 group-focus-visible:ring-ring'>
                      {/* With nothing left to play (it has ended, or reduced motion) the current step is simply full. */}
                      {on && (button === 'play' || button === 'pause') ? (
                        <Fill key={cut} ms={step.ms} running={running} />
                      ) : (
                        (complete || i <= current) && (
                          <span className='absolute inset-0 rounded-full bg-foreground/70' />
                        )
                      )}
                    </span>
                  </button>
                </Tip>
              </li>
            );
          })}
        </ol>
      )}
      {caption !== undefined && (
        <p
          className={cn(
            'min-w-0 truncate text-xs text-foreground',
            wrap ? 'absolute inset-x-0 bottom-full pb-1' : 'ml-1',
          )}
          title={caption}
        >
          <span className='mr-1.5 text-muted-foreground'>Caption</span>
          {caption}
        </p>
      )}
    </div>
  );
}
