// Check literal utility use against a system's declared inventory. Dynamic class construction
// remains subject to the same CSS boundary even when static inspection cannot resolve it.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import ts from 'typescript';
import { compile } from 'tailwindcss';
import postcss from 'postcss';
import selectorParser from 'postcss-selector-parser';
import { utilityTokens, inventoryLiterals } from './tailwind-theme.js';
const require = createRequire(import.meta.url);
const defaults = fs.readFileSync(require.resolve('tailwindcss/theme.css'), 'utf8');
const defaultTokens = new Map();
postcss.parse(defaults).walkDecls(d => {
  if (d.prop.startsWith('--')) defaultTokens.set(d.prop, { ref: d.prop, value: d.value });
});
export function literalCandidates(code, file) {
  const ast = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true);
  const candidates = new Set();
  const collect = node => {
    if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node))
      for (const word of node.text.split(/\s+/)) if (word) candidates.add(word);
    ts.forEachChild(node, collect);
  };
  const visit = node => {
    if (
      (ts.isJsxAttribute(node) && node.name.getText(ast) === 'className') ||
      (ts.isPropertyAssignment(node) && node.name.getText(ast) === 'className') ||
      (ts.isCallExpression(node) && /^(?:cn|cva|clsx|classNames|twMerge)$/.test(node.expression.getText(ast)))
    ) {
      collect(node);
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(ast);
  return [...candidates];
}
// Utilities whose value names a theme token. A literal that matches one of these but generates
// no CSS names a token that no theme declares, so its color, border or shadow silently vanishes.
const tokenUtility =
  /^-?(bg|text|(?:border|divide)(?:-[xytrblse])?|outline|ring(?:-offset)?|inset-ring|(?:inset-|drop-)?shadow|fill|stroke|from|via|to|decoration|accent|caret|placeholder|rounded(?:-(?:[trblse]|tl|tr|br|bl|ss|se|es|ee))?|font|tracking|leading|blur|ease|animate)-([a-z][a-z0-9-]*)(?:\/[\w.]+)?!?$/;
const utilityOf = candidate =>
  candidate
    .split(/:(?![^[]*\])/)
    .at(-1)
    .replace(/^!/, '');
function namespaces(prefix) {
  if (prefix.startsWith('rounded')) return ['--radius-'];
  if (prefix === 'shadow') return ['--shadow-', '--color-'];
  if (prefix === 'text') return ['--color-', '--text-'];
  if (prefix === 'font') return ['--font-', '--font-weight-'];
  if (/^(?:inset-shadow|drop-shadow|tracking|leading|blur|ease|animate)$/.test(prefix)) return [`--${prefix}-`];
  return ['--color-'];
}
function distance(a, b) {
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
// The declared token nearest a missing name, for renames such as border-weak to border-subtle.
function closestUtility(prefix, name, declared) {
  let best;
  for (const token of declared)
    for (const ns of namespaces(prefix)) {
      if (!token.startsWith(ns)) continue;
      const d = distance(name, token.slice(ns.length));
      if (d <= Math.max(2, Math.floor(name.length / 3)) && (!best || d < best.d))
        best = { d, utility: `${prefix}-${token.slice(ns.length)}` };
    }
  return best?.utility;
}
export async function themeUsage(systems, filesBySystem) {
  const tokens = new Map(defaultTokens);
  for (const s of systems) for (const [n, e] of utilityTokens(s.inventory.base)) tokens.set(n, e);
  const inline = [...tokens]
    .filter(([n]) => !/^--(?:breakpoint|container)-/.test(n))
    .map(([n, e]) => `  ${n}: var(${e.ref});`)
    .join('\n');
  // The default catalog is used only to recognize unsupported named utility requests.
  // It never reaches application CSS or any system's theme pages.
  const compiler = await compile(defaults + `\n@theme inline {\n${inline}\n}\n@tailwind utilities;`);
  const dependencies = new Map();
  const requests = systems
    .filter(s => s.styling === 'tailwind')
    .flatMap(system =>
      filesBySystem(system).map(file => ({
        system,
        file,
        candidates: literalCandidates(fs.readFileSync(file, 'utf8'), file),
      })),
    );
  const requested = requests.flatMap(r => r.candidates);
  // Each candidate's own utility is built too, so a variant this compiler doesn't know (a
  // system's @custom-variant) isn't mistaken for a missing token.
  const candidates = [...new Set([...requested, ...requested.map(utilityOf)])];
  const known = new Set(['--radius-full', ...[...tokens.values()].map(e => e.ref)]);
  const css = postcss.parse(compiler.build(candidates));
  css.walkRules(rule => {
    inventoryLiterals(rule);
    const refs = new Set();
    rule.walkDecls(d => {
      for (const m of d.value.matchAll(/var\(\s*(--[\w-]+)/g))
        if (known.has(m[1]) && !m[1].startsWith('--tw-')) refs.add(m[1]);
    });
    selectorParser(tree =>
      tree.walkClasses(c => {
        // Group/peer markers occur in another utility's selector. They do not
        // request that utility's tokens where the marker itself is used.
        if (!candidates.includes(c.value) || /^(?:group|peer)(?:\/|$)/.test(c.value)) return;
        const existing = dependencies.get(c.value) ?? new Set();
        for (const ref of refs) existing.add(ref);
        dependencies.set(c.value, existing);
      }),
    ).processSync(rule.selector);
  });
  const problems = [];
  const warnings = [];
  const gaps = new Map();
  for (const { system, file, candidates } of requests) {
    const declared = [...utilityTokens(system.inventory.base).keys()];
    for (const candidate of candidates) {
      const match = !dependencies.has(utilityOf(candidate)) && utilityOf(candidate).match(tokenUtility);
      if (match) {
        const suggestion = closestUtility(match[1], match[2], declared);
        warnings.push(
          `${path.relative(process.cwd(), file)}: ${candidate} generates no CSS, because no theme declares the token it names. ` +
            (suggestion ? `Did you mean ${suggestion}?` : `Use one of ${system.themeClass}'s tokens.`),
        );
      }
      const refs = new Set(dependencies.get(candidate));
      for (const part of candidate.split(':').slice(0, -1))
        if (tokens.has('--breakpoint-' + part)) refs.add('--breakpoint-' + part);
      const missing = [...refs].filter(n => !system.inventory.base.has(n));
      for (const n of missing) gaps.set(system, (gaps.get(system) ?? new Set()).add(n));
      if (missing.length)
        problems.push(
          path.relative(process.cwd(), file) +
            ': ' +
            candidate +
            ' requires ' +
            missing.join(', ') +
            ', outside ' +
            system.themeClass +
            "'s declared inventory.",
        );
    }
  }
  // One list per system, so a port decides its whole token gap at once instead of check by check.
  for (const [system, missing] of gaps)
    problems.push(
      `${system.themeClass} is missing ${missing.size} token(s) in all: ` +
        [...missing]
          .sort()
          .map(n => (defaultTokens.has(n) ? `${n} (Tailwind default ${defaultTokens.get(n).value})` : n))
          .join(', ') +
        '.',
    );
  return { problems, warnings };
}
