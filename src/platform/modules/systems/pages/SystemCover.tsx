import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import { ThemeScope } from '#studio/systems';
import { arrivalClass, useArrival, whole } from '@/platform/app/items/arrival';
import { useNear, useSize } from '@/platform/app/items/onScreen';
import { systemFolder } from '@/platform/core/roots';
import { loadExamples } from '../data/loadDocs';
import type { SystemComponentDoc } from '../docs';
import type { ThemeToken } from '../themeTokens';

// A system's cover on its card, in its own theme. It is drawn on a sheet of one fixed size and scaled as a whole to the
// card, so its components keep their real proportions and nothing is cut at a width nobody looked at. What is on it:
//   the system's own cover.tsx           what it chose to show, composed from its real components
//   otherwise, theme tokens              a specimen: its display face, its colour roles
//   and components with examples         as many of them as fit whole, under the specimen
//   nothing to draw from                 no cover: the card keeps its icon tile (systemHasCover)
// Drawn in the page, not a preview frame, so it costs little; it is loaded only for cards near the screen.

/** The sheet a cover is drawn on. A system's cover.tsx fills it. */
const SHEET = { width: 480, height: 300 };

// The components a specimen prefers to show, in order, when the system has them.
const SHOWN = ['button', 'switch', 'badge', 'input', 'checkbox', 'tabs', 'toggle'];
const SWATCHES = ['--primary', '--accent', '--secondary', '--muted', '--foreground'];
// The face a system sets its headlines in, by the names themes give it.
const DISPLAY = ['--font-heading', '--font-display', '--font-brand', '--font-serif', '--font-sans'];

const covers = import.meta.glob<{ default: ComponentType }>(['/platform/systems/*/cover.tsx', '/systems/*/cover.tsx']);
const authored = Object.fromEntries(Object.entries(covers).map(([path, load]) => [path, lazy(load)]));
const coverOf = (system: string) => authored[`/${systemFolder(system)}/cover.tsx`];

export const systemHasCover = (system: string, tokens: ThemeToken[]) =>
  coverOf(system) !== undefined || tokens.some(t => t.group === 'colors' || t.group === 'typography');

type SpecimenProps = { system: string; label: string; tokens: ThemeToken[]; components: SystemComponentDoc[] };

export function SystemCover({ themeClass, ...specimen }: SpecimenProps & { themeClass: string }) {
  const [box, { width }] = useSize<HTMLDivElement>();
  const near = useNear(box);
  const Authored = coverOf(specimen.system);
  const fallback = <Specimen {...specimen} />;
  return (
    <ThemeScope
      themeClass={themeClass}
      className='pointer-events-none relative overflow-hidden bg-background text-foreground select-none'
      style={{ aspectRatio: SHEET.width / SHEET.height }}
      inert
      aria-hidden
    >
      <div ref={box} className='absolute inset-0'>
        {near && width > 0 && (
          <div className='origin-top-left' style={{ ...SHEET, transform: `scale(${width / SHEET.width})` }}>
            {Authored ? (
              <ErrorBoundary fallback={fallback}>
                <Suspense>
                  <Arriving system={specimen.system}>
                    <Authored />
                  </Arriving>
                </Suspense>
              </ErrorBoundary>
            ) : (
              <Arriving system={specimen.system}>{fallback}</Arriving>
            )}
          </div>
        )}
      </div>
    </ThemeScope>
  );
}

// What's on the sheet, faded in over the system's background once its pictures and type are here, as a picture is on its card.
function Arriving({ system, children }: { system: string; children: ReactNode }) {
  const sheet = useRef<HTMLDivElement>(null);
  const [arrived, arrive] = useArrival(`system:${system}`);
  useEffect(() => {
    let live = true;
    void whole(sheet.current!).then(() => live && arrive());
    return () => {
      live = false;
    };
  }, [arrive]);
  return (
    <div ref={sheet} className={`h-full w-full ${arrivalClass(arrived)}`}>
      {children}
    </div>
  );
}

function useFirstExamples(system: string, components: SystemComponentDoc[]) {
  const [found, setFound] = useState<{ slug: string; Component: ComponentType }[]>([]);
  useEffect(() => {
    let live = true;
    const files = SHOWN.flatMap(slug => {
      const file = components.find(c => c.slug === slug)?.files.examples;
      return file ? [{ slug, file }] : [];
    }).slice(0, 3);
    void Promise.all(
      files.map(async ({ slug, file }) => {
        const first = (await loadExamples(system, file).catch(() => []))[0];
        return first ? { slug, Component: first.Component } : null;
      }),
    ).then(list => live && setFound(list.filter(x => x !== null)));
    return () => {
      live = false;
    };
  }, [system, components]);
  return found;
}

// Hides each child that would be cut by its parent's edge, so a component is shown whole or not at all.
function useWhole(count: number) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const row = ref.current;
    if (!row || !count) return;
    const fit = () => {
      for (const child of row.children as HTMLCollectionOf<HTMLElement>) {
        const whole =
          child.offsetTop + child.scrollHeight <= row.clientHeight &&
          child.offsetLeft + child.scrollWidth <= row.clientWidth;
        child.style.visibility = whole ? '' : 'hidden';
      }
    };
    // A font arriving, or an example that finishes loading, changes what fits.
    const observer = new ResizeObserver(fit);
    for (const child of row.children) observer.observe(child);
    fit();
    return () => observer.disconnect();
  }, [count]);
  return ref;
}

function Specimen({ system, label, tokens, components }: SpecimenProps) {
  const value = (name: string) => tokens.find(t => t.name === name)?.value;
  const display = DISPLAY.find(value);
  // Two roles with one colour are shown once.
  const swatches = SWATCHES.filter(
    (name, i) => value(name) && SWATCHES.findIndex(other => value(other) === value(name)) === i,
  );
  const examples = useFirstExamples(system, components);
  const row = useWhole(examples.length);
  return (
    // Spacing in pixels, not the system's spacing scale, so every system's specimen is laid out alike.
    <div className='flex h-full flex-col' style={{ padding: 32, gap: 24 }}>
      {/* The swatches follow the name, clear of the top right corner, where the card's menu is. */}
      <div className='flex shrink-0 items-start' style={{ gap: 24, paddingRight: 72 }}>
        <span
          className='min-w-0 truncate leading-tight font-medium tracking-tight'
          style={{ fontSize: 44, fontFamily: display && `var(${display})` }}
        >
          {label}
        </span>
        <div className='flex shrink-0' style={{ gap: 6, paddingTop: 16 }}>
          {swatches.map(name => (
            <span
              key={name}
              style={{
                width: 24,
                height: 24,
                background: `var(${name})`,
                borderRadius: 'calc(var(--radius, 0.5rem) * 0.75)',
                boxShadow: 'inset 0 0 0 1px color-mix(in oklab, currentColor 12%, transparent)',
              }}
            />
          ))}
        </div>
      </div>
      {examples.length > 0 && (
        <div
          ref={row}
          className='relative flex min-h-0 flex-1 flex-wrap content-start items-center overflow-hidden'
          // The room at the edge is for a shadow or a focus ring, which is outside a component's box.
          style={{ gap: 20, margin: -8, padding: 8 }}
        >
          {examples.map(({ slug, Component }) => (
            <div key={slug} className='max-w-full'>
              <ErrorBoundary fallback={null}>
                <Component />
              </ErrorBoundary>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
