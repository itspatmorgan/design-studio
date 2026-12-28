// The name people see for a file or folder, read from its name on disk: "creation-and-output" is "Creation and Output".
// Small words stay small inside a name, and a contraction gets back the apostrophe a file name can't hold. Plain code
// with no imports, so Node and the app name a thing the same way.
const SMALL = new Set([
  'a',
  'an',
  'and',
  'as',
  'at',
  'but',
  'by',
  'for',
  'from',
  'in',
  'of',
  'on',
  'or',
  'the',
  'to',
  'with',
]);
const CONTRACTIONS: Record<string, string> = {
  youre: 'You’re',
  theyre: 'They’re',
  dont: 'Don’t',
  doesnt: 'Doesn’t',
  didnt: 'Didn’t',
  isnt: 'Isn’t',
  arent: 'Aren’t',
  wasnt: 'Wasn’t',
};

export const nameFrom = (slug: string) =>
  slug
    .split(/[-_]/)
    .filter(Boolean)
    .map((word, i, words) => {
      // The first word, the last, and the first after a number ("04-the-street") keep their capital.
      const inside = i > 0 && i < words.length - 1 && !/^\d+$/.test(words[i - 1]!);
      if (inside && SMALL.has(word)) return word;
      return CONTRACTIONS[word] ?? word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
