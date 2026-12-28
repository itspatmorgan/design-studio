// The app's front page, the same page whatever the studio has in it: a greeting under Design Studio's mark, one large
// search that works in place, a row of ways in (each section on the rail), and below them what each module chooses to show
// (its `overview`, src/platform/app/modules.ts). The modules decide what is worth showing, so one added to the app can put
// something here with no change to this file. Prototypes shows its Featured board, or the newest work without one.
//
// While you run the app locally it greets you and puts your own work first. The deployed site doesn't know who is
// looking, so it names the app and adds the tagline from studio.config.json.
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { getRouteApi, Link } from '@tanstack/react-router';
import { cn } from '#studio/runtime';
import { HugeiconsIcon } from '@hugeicons/react';
import { Search01Icon } from '@hugeicons/core-free-icons';
import { APP_NAME, TAGLINE_PARTS } from '@/platform/app/data/config';
import { homeExtensions, installedModules, sectionPath } from '@/platform/app/extensions';
import { useMyName } from '@/platform/app/data/files';
import { useOwnSearch } from '@/platform/app/shell/pageSearch';
import { MarkGrid } from './MarkGrid';

const rootApi = getRouteApi('__root__');
// The front page's search works in place (CommandPaletteDialog.tsx), loaded with the palette's list as the page opens.
const loadSearch = () => import('@/platform/app/shell/CommandPaletteDialog');
const InlineSearch = lazy(() => loadSearch().then(m => ({ default: m.InlineSearch })));

// The tagline, with the names the studio links (taglineLinks in studio.config.json). Pointing at Design Studio's calls its
// mark (MarkGrid.tsx).
const tagline =
  TAGLINE_PARTS.length > 0 &&
  TAGLINE_PARTS.map(({ text, to }) =>
    to ? (
      <a
        key={text}
        href={to}
        data-calls-mark={text === 'Design Studio' ? '' : undefined}
        className='rounded-sm text-foreground underline decoration-foreground/25 decoration-1 underline-offset-4 transition-colors outline-none hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring'
      >
        {text}
      </a>
    ) : (
      text
    ),
  );

const field =
  'h-14 rounded-2xl bg-background px-5 text-base ring-1 ring-border shadow-[0_1px_2px_rgb(0_0_0/0.04),0_8px_24px_-12px_rgb(0_0_0/0.12)] transition-shadow focus-within:ring-2 focus-within:ring-ring hover:ring-foreground/20';

// Everything in the opening follows at set distances, with only the room above and below growing a little with the window,
// so no height is left over and what's below starts high. The grid runs to the window's top edge, under the immersive bar
// (data-full-bleed, App.tsx), and the words keep clear of the bar by --studio-bar-room. What's below starts under a fade
// where it runs past the window, so the page asks to be scrolled. The fade lifts once you do.
export default function Home() {
  const manifest = rootApi.useLoaderData();
  // The search field is right here, so the bars don't add a search button beside it (pageSearch.ts).
  useOwnSearch();
  const local = import.meta.env.DEV;
  // Until the dev server says who you are the heading is blank, so it doesn't change under you.
  const name = useMyName();
  const first = name?.split(' ')[0];
  const heading = name === undefined ? '\u00a0' : first ? `Welcome back, ${first}` : APP_NAME;
  // Whether the page is at its top with more below, which a marker at each end tells, whatever element scrolls.
  const top = useRef<HTMLSpanElement>(null);
  const end = useRef<HTMLSpanElement>(null);
  const [seen, setSeen] = useState({ top: true, end: true });
  useEffect(() => {
    const observer = new IntersectionObserver(
      entries => {
        for (const entry of entries)
          setSeen(now => ({ ...now, [entry.target === top.current ? 'top' : 'end']: entry.isIntersecting }));
      },
      { rootMargin: '-40px 0px 0px 0px' },
    );
    observer.observe(top.current!);
    observer.observe(end.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => void loadSearch(), []);
  const places = installedModules().filter(({ app }) => app.rail === 'top');
  return (
    <main data-full-bleed='' className='relative w-full'>
      {/* Not clipped: the search's results hang below it. */}
      <section className='relative isolate z-10 px-5 pt-[calc(var(--studio-bar-room,2.5rem)+0.5rem)] pb-10 sm:pt-[calc(var(--studio-bar-room,2.5rem)+clamp(0.5rem,3.5svh,3rem))] sm:pb-[clamp(2.5rem,6.5svh,5rem)]'>
        <MarkGrid>
          <span ref={top} aria-hidden className='absolute top-0 h-20 w-px' />
          <h1 className='text-center text-[clamp(32px,1.5rem+2vw,48px)] leading-[1.1] font-semibold tracking-[-0.04em] text-balance text-foreground'>
            {heading}
          </h1>
          {!local && tagline && (
            <p className='mt-3 text-center text-base text-balance text-muted-foreground'>{tagline}</p>
          )}
          <div className='mt-8 w-full max-w-[600px]'>
            <Suspense
              fallback={
                <div className={cn('flex items-center gap-2.5 text-muted-foreground', field)}>
                  <HugeiconsIcon icon={Search01Icon} size={16} />
                  Search the studio
                </div>
              }
            >
              <InlineSearch className={field} placeholder='Search the studio' />
            </Suspense>
          </div>
          <nav aria-label='Sections' className='mt-4 flex flex-wrap justify-center gap-1.5 sm:gap-2'>
            {places.map(({ spec, app }) => (
              <Link
                key={spec.id}
                to={sectionPath(spec) as never}
                className='flex h-8 items-center gap-1.5 rounded-full bg-background px-2.5 text-[13px] sm:px-3 text-muted-foreground ring-1 ring-border transition-colors outline-none hover:text-foreground hover:ring-foreground/20 focus-visible:ring-2 focus-visible:ring-ring'
              >
                <HugeiconsIcon icon={app.icon} size={14} />
                {app.navLabel ?? spec.label}
              </Link>
            ))}
          </nav>
        </MarkGrid>
      </section>
      <div className='flex flex-col gap-12 pb-20'>
        {homeExtensions(local).map(
          ({ spec, app }) => app.overview && <app.overview key={spec.id} manifest={manifest} />,
        )}
      </div>
      <span ref={end} aria-hidden className='absolute bottom-20 h-px w-px' />
      <div
        aria-hidden
        className={cn(
          'pointer-events-none sticky bottom-0 -mt-40 h-40 bg-[linear-gradient(to_top,var(--background),transparent)] transition-opacity duration-500',
          seen.top && !seen.end ? 'opacity-100' : 'opacity-0',
        )}
      />
    </main>
  );
}
