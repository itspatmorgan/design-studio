// Reading and changing what a version declares in its own file: the object passed to defineVisual (lib/visual.ts).
// The build reads it (build.ts) and the module's route changes it (server.ts), as the view type reads and sets a view's
// /** @lofi */ marker. Only the plain fields are read here, written as literals: a format, the formats it's also drawn
// at, a visual type, a status, a direction, where it's live and a still moment. A change rewrites one field in place
// and leaves the rest of the file as its author wrote it.
// Plain code with no imports, so Node and the browser share it.

const STRING = String.raw`'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"`;
const NUMBER = String.raw`\d+(?:\.\d+)?`;

export type Declaration = {
  format?: string;
  /** `alsoAt`, when the version declares it: a list of format literals. */
  alsoAt?: string[];
  type?: string;
  status?: string;
  direction?: string;
  /** Where this version is in use, when it's the live one. */
  live?: string;
  still?: number;
};

// Where the object passed to defineVisual( starts and ends ({ to }), or null when the file has none.
function span(source: string): { open: number; close: number } | null {
  const call = /defineVisual\(\s*\{/.exec(source);
  if (!call) return null;
  const open = call.index + call[0].length - 1;
  let depth = 0;
  let quote = '';
  for (let i = open; i < source.length; i++) {
    const c = source[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = '';
    } else if (c === "'" || c === '"' || c === '`') quote = c;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return { open, close: i };
  }
  return null;
}

const unquote = (literal: string) =>
  literal[0] === '"'
    ? (JSON.parse(literal) as string)
    : literal.slice(1, -1).replace(/\\(.)/g, (_, c: string) => (c === 'n' ? '\n' : c));

const quote = (text: string) => `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;

// A field at the object's top level: `key: <literal>`, matched only where a key can start.
const field = (key: string, value: string) => new RegExp(String.raw`(^|[{,\s])${key}\s*:\s*(${value})`);

export function readDeclaration(source: string): Declaration | null {
  const at = span(source);
  if (!at) return null;
  const body = source.slice(at.open, at.close + 1);
  const text = (key: string) => {
    const match = field(key, STRING).exec(body);
    return match ? unquote(match[2]!) : undefined;
  };
  const still = field('still', NUMBER).exec(body)?.[2];
  const list = field('alsoAt', String.raw`\[[^\]]*\]`).exec(body)?.[2];
  return {
    format: text('format'),
    ...(list !== undefined && { alsoAt: [...list.matchAll(new RegExp(STRING, 'g'))].map(m => unquote(m[0])) }),
    type: text('type'),
    status: text('status'),
    direction: text('direction'),
    ...(text('live') !== undefined && { live: text('live') }),
    ...(still && { still: Number(still) }),
  };
}

// The file with one of its version's fields set to `value`, or taken out when `value` is undefined (a version back in the
// running, a direction cleared, its type left out of a drawing's fingerprint). Throws when the file declares no
// defineVisual to change.
export function withDeclared(
  source: string,
  key: 'status' | 'direction' | 'type' | 'live',
  value: string | undefined,
): string {
  const at = span(source);
  if (!at) throw new Error('This version declares no defineVisual({ … }).');
  let body = source.slice(at.open, at.close + 1);
  const pattern = field(key, STRING);
  const multiline = body.includes('\n');
  if (pattern.test(body)) {
    body =
      value === undefined
        ? body.replace(new RegExp(String.raw`\s*\b${key}\s*:\s*(?:${STRING})\s*,?`), '')
        : body.replace(pattern, (_, lead: string) => `${lead}${key}: ${quote(value)}`);
  } else if (value !== undefined) {
    const inner = body.slice(1, -1).trimEnd();
    const comma = inner && !inner.endsWith(',') ? ',' : '';
    if (multiline) {
      const indent = /\n([ \t]+)\S/.exec(body)?.[1] ?? '  ';
      const closing = /\n([ \t]*)\}$/.exec(body)?.[1] ?? '';
      body = `{${inner}${comma}\n${indent}${key}: ${quote(value)},\n${closing}}`;
    } else body = `{${inner}${comma} ${key}: ${quote(value)} }`;
  }
  if (!multiline) body = body.replace(/,\s*\}$/, ' }').replace(/^\{\s*,?\s*/, '{ ');
  return source.slice(0, at.open) + body + source.slice(at.close + 1);
}
