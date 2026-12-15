// Selecting several rows of the file tree, to move or delete them together (FileTree.tsx). Shift+click selects
// every row shown between the anchor (the row last clicked, or the open artifact) and the clicked row, as in
// Finder. Has no imports, so it's tested without a browser.
export type Row = { path: string; dir: boolean; children?: Row[] };

// The rows the tree shows, top to bottom. A folder's children are shown only while `expands` says so (it's
// open, and isn't drawn as one row, like a bundled skill).
export function shownOrder(rows: readonly Row[], expands: (row: Row) => boolean): string[] {
  return rows.flatMap(row => [row.path, ...(row.dir && expands(row) ? shownOrder(row.children ?? [], expands) : [])]);
}

// The rows from `anchor` to `target`, both included, in shown order. Just `target` when the anchor isn't shown.
export function range(order: readonly string[], anchor: string | null, target: string): string[] {
  const to = order.indexOf(target);
  if (to < 0) return [];
  const from = anchor === null ? -1 : order.indexOf(anchor);
  if (from < 0) return [target];
  return order.slice(Math.min(from, to), Math.max(from, to) + 1);
}

// What to act on, in shown order: a row inside a selected folder goes with its folder.
export function outermost(paths: readonly string[]): string[] {
  return paths.filter(p => !paths.some(other => other !== p && p.startsWith(`${other}/`)));
}
