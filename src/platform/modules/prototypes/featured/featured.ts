// Featured: the prototypes this studio leads with, on the front page's board (Board.tsx). The list is content, not code:
// src/prototypes/featured.json, in board order, which the app writes for the studio's Admins and anyone may propose a
// change to. Without entries the front page has no board. The published manifest carries it (`featured`), so a website can
// show the same board.
//
// An entry names a prototype, by its permanent ID, so a rename or move keeps it featured. Its tile plays the prototype's
// cover, or another of its artifacts that the entry names, whatever type it is. Everything else is optional: what the
// entry doesn't say follows the prototype.

/** An entry as featured.json stores it. */
export type FeaturedEntry = {
  /** The prototype, by its permanent ID. */
  prototype: string;
  /** What its tile plays, in place of its cover: one of its files a card can show, by permanent ID. For a folder that is one
   *  artifact, any file in it: the tile plays the one that stands for it. */
  artifact?: string;
  /** A few words above the title in the peek. */
  line?: string;
  /** The peek's title. The prototype's by default. */
  title?: string;
  /** Two or three sentences for the peek: what the work is and why it matters. None by default. */
  summary?: string;
  /** Where the work goes deeper, first link first: a permanent Studio address or an https URL. By default, the
   *  prototype. */
  links?: { label: string; href: string }[];
};

/** The file: src/prototypes/featured.json. */
export type FeaturedFile = { formatVersion: 1; featured: FeaturedEntry[] };

export const FEATURED_FILE = 'featured.json';

/** An entry as the manifest publishes it, with every field filled in, so the board and a website read one shape. */
export type FeaturedItem = Required<Omit<FeaturedEntry, 'artifact'>> & {
  /** Names the entry to the route that changes it (featuredId). */
  id: string;
  /** The file its tile plays, by permanent ID. */
  artifact: string;
  /** The size it's laid out at, which gives its tile its shape. */
  size: { width: number; height: number };
};

/** What names an entry: the artifact it names, or its prototype. A prototype can be featured whole and by its artifacts. */
export const featuredId = (entry: Pick<FeaturedEntry, 'prototype' | 'artifact'>) => entry.artifact ?? entry.prototype;

// What an entry says where it doesn't say its own. The build fills these in, and the peek's editor shows them, so leaving a
// field as its default keeps it following the prototype.
export const featuredDefaults = ({ prototype, title }: { prototype: string; title: string }) => ({
  line: 'Prototype',
  title,
  summary: '',
  links: [{ label: 'Open the prototype', href: `/prototypes/${prototype}` }],
});
export type FeaturedDefaults = ReturnType<typeof featuredDefaults>;

// A link a peek may hold: a permanent Studio address (a prototype, one of its pages or files, or a system's component) or
// an https URL. How the page is framed is the studio's declaration (studio.config.json `frame`), not the link's, so a link
// is only the address; the board and a website's feed both follow it.
const STUDIO_LINK =
  /^\/(prototypes\/[a-z0-9]{16}(\/(artifacts\/[a-z0-9]{16}|[a-z][a-z-]*))?|systems\/[a-z0-9]+\/components\/[a-z0-9-]+)$/;
const WEB_LINK = /^https:\/\/[^\s]+$/;
export const isFeaturedLink = (href: string) => STUDIO_LINK.test(href) || WEB_LINK.test(href);

// The longest each field may be, so a peek stays a peek.
export const FEATURED_LIMITS = { line: 60, title: 120, summary: 480, label: 40, links: 4 } as const;
