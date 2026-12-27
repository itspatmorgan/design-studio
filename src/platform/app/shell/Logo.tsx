// The app's mark, shown at the top of the rail. It is filled with the current text colour, so it is dark
// in light mode and light in dark mode with nothing to switch. To use your own, replace the shapes below
// (and the boxed SVGs in public/favicon.svg, favicon.ico and apple-touch-icon.png). Keep this rail mark unboxed.
// Home draws the mark in dots, from its own shapes: change PIXELS and CURSOR in ../pages/home/MarkGrid.tsx too.
// Design Studio's own is a D in braille, with a cursor in the place the letter leaves empty.
import type { SVGProps } from 'react';

export function Logo(props: SVGProps<SVGSVGElement>) {
  return (
    // overflow visible: inside a composited layer (the immersive bar) the browser snaps the clip to whole pixels, which can
    // cut an edge short. Its box is centred on the square its pixels make, and the cursor hangs
    // a little out of it. The bars show it at 18px, where it stands as tall as their icons.
    <svg viewBox='6.75 5.25 16 16' fill='currentColor' overflow='visible' aria-hidden='true' {...props}>
      <rect x='8.75' y='7.25' width='5' height='5' rx='0.6' />
      <rect x='15.75' y='7.25' width='5' height='5' rx='0.6' />
      <rect x='15.75' y='14.25' width='5' height='5' rx='0.6' />
      <path d='M14.25 13.75l-7 2l3.5 1.5l1.5 3.5z' />
    </svg>
  );
}
