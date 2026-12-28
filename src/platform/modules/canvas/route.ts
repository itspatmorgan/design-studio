// The way a stepped arrow takes between two elements: Excalidraw's elbow arrow, worked out here so the command line can
// draw one without Excalidraw. Pure, like the rest of the tools. Excalidraw keeps the sides chosen here and finds the way
// again itself when someone drags either element.
import type { El } from './elements.ts';
import { boundsOf } from './elements.ts';

export const SIDES = ['top', 'right', 'bottom', 'left'] as const;
export type Side = (typeof SIDES)[number];
type Point = [number, number];
type Box = { x: number; y: number; width: number; height: number };

// How far an arrow runs straight out of an element before it may turn. Excalidraw's own distance.
const STUB = 40;
const OUT: Record<Side, Point> = { top: [0, -1], right: [1, 0], bottom: [0, 1], left: [-1, 0] };

// The space Excalidraw leaves between an element's edge and an arrow's end.
const gapOf = (el: El) => 5 + (el.strokeWidth ?? 2) / 2;

function onSide(box: Box, side: Side, gap: number): Point {
  const [dx, dy] = OUT[side];
  return [box.x + box.width / 2 + dx * (box.width / 2 + gap), box.y + box.height / 2 + dy * (box.height / 2 + gap)];
}

// The sides an arrow joins when none are named. In a row, or one above the other, it runs between the sides that face.
// Otherwise it turns once, level with the lower element, so a branch drops out of the bottom of its step and comes back up
// into the bottom of the next, clear of the arrows along the row.
export function sidesBetween(from: El, to: El): [Side, Side] {
  const a = boundsOf(from);
  const b = boundsOf(to);
  const center = (box: Box) => [box.x + box.width / 2, box.y + box.height / 2];
  const [ax, ay] = center(a);
  const [bx, by] = center(b);
  const holds = (start: number, size: number, value: number) => value >= start && value <= start + size;
  const across: [Side, Side] = bx > ax ? ['right', 'left'] : ['left', 'right'];
  const down: [Side, Side] = by > ay ? ['bottom', 'top'] : ['top', 'bottom'];
  const apartX = Math.max(b.x - (a.x + a.width), a.x - (b.x + b.width));
  const apartY = Math.max(b.y - (a.y + a.height), a.y - (b.y + b.height));
  if (apartX > 0 && (apartY <= 0 || holds(a.y, a.height, by) || holds(b.y, b.height, ay))) return across;
  if (apartY > 0 && (apartX <= 0 || holds(a.x, a.width, bx) || holds(b.x, b.width, ax))) return down;
  if (apartX <= 0) return down;
  return by > ay ? ['bottom', across[1]] : [across[0], 'bottom'];
}

// Whether a level or upright stretch passes through a box.
function crosses([x1, y1]: Point, [x2, y2]: Point, box: Box) {
  return (
    Math.max(x1, x2) > box.x &&
    Math.min(x1, x2) < box.x + box.width &&
    Math.max(y1, y2) > box.y &&
    Math.min(y1, y2) < box.y + box.height
  );
}

// Drops points that repeat or sit on a straight stretch. Null if the way doubles back on itself.
function tidy(points: Point[]): Point[] | null {
  const out: Point[] = [];
  for (const p of points) {
    const last = out.at(-1);
    if (last && Math.abs(last[0] - p[0]) < 0.5 && Math.abs(last[1] - p[1]) < 0.5) continue;
    const before = out.at(-2);
    if (last && before) {
      const [ux, uy] = [last[0] - before[0], last[1] - before[1]];
      const [vx, vy] = [p[0] - last[0], p[1] - last[1]];
      if (Math.abs(ux * vy - uy * vx) < 0.5) {
        if (ux * vx + uy * vy < 0) return null;
        out.pop();
      }
    }
    out.push(p);
  }
  return out;
}

const lengthOf = (points: number[][]) =>
  points.slice(1).reduce((sum, [x, y], i) => sum + Math.abs(x - points[i][0]) + Math.abs(y - points[i][1]), 0);

// The points from one element's side to the other's, all level or upright: the fewest turns that go around both, then the
// shortest. Only the two joined elements are avoided, as in Excalidraw.
export function steppedRoute(from: El, to: El, [leave, arrive]: [Side, Side]): Point[] {
  const a = boundsOf(from);
  const b = boundsOf(to);
  const start = onSide(a, leave, gapOf(from));
  const end = onSide(b, arrive, gapOf(to));
  // Sides that face each other share the space between them, however tight.
  const between = (end[0] - start[0]) * OUT[leave][0] + (end[1] - start[1]) * OUT[leave][1];
  const facing = OUT[leave][0] === -OUT[arrive][0] && OUT[leave][1] === -OUT[arrive][1] && between > 0;
  const stub = facing ? Math.min(STUB, between / 2) : STUB;
  const step = ([x, y]: Point, side: Side): Point => [x + OUT[side][0] * stub, y + OUT[side][1] * stub];
  const s = step(start, leave);
  const t = step(end, arrive);

  const xs = [(s[0] + t[0]) / 2, Math.min(a.x, b.x) - STUB, Math.max(a.x + a.width, b.x + b.width) + STUB, s[0], t[0]];
  const ys = [
    (s[1] + t[1]) / 2,
    Math.min(a.y, b.y) - STUB,
    Math.max(a.y + a.height, b.y + b.height) + STUB,
    s[1],
    t[1],
  ];
  const ways: Point[][] = [
    ...xs.map((x): Point[] => [
      [x, s[1]],
      [x, t[1]],
    ]),
    ...ys.map((y): Point[] => [
      [s[0], y],
      [t[0], y],
    ]),
    ...xs.flatMap(x =>
      ys.map((y): Point[] => [
        [x, s[1]],
        [x, y],
        [t[0], y],
      ]),
    ),
    ...xs.flatMap(x =>
      ys.map((y): Point[] => [
        [s[0], y],
        [x, y],
        [x, t[1]],
      ]),
    ),
  ];
  const found = ways
    .map(way => tidy([start, s, ...way, t, end]))
    .filter(way => way !== null)
    .filter(way => way.slice(1).every((p, i) => !crosses(way[i], p, a) && !crosses(way[i], p, b)))
    .sort((p, q) => p.length - q.length || lengthOf(p) - lengthOf(q));
  // Elements that overlap can leave no way around both. One turn still joins them.
  return found[0] ?? [start, [end[0], start[1]], end];
}

// Where on an element an arrow's end is held, as a share of its size, so it stays on that side as the element changes.
// Excalidraw doesn't take exactly half: it can't tell which way the arrow should head.
export function holdAt(el: El, [x, y]: number[]): Point {
  const share = (value: number) => (Math.abs(value - 0.5) < 0.0001 ? 0.5001 : value);
  return [share((x - el.x) / (el.width || 1)), share((y - el.y) / (el.height || 1))];
}

// The side an arrow's end is held on.
export function sideHeld(fixedPoint: unknown): Side | null {
  if (!Array.isArray(fixedPoint) || !fixedPoint.every(Number.isFinite)) return null;
  const [x, y] = fixedPoint.map(share => share - 0.5);
  if (Math.abs(x) < 0.01 && Math.abs(y) < 0.01) return null;
  return Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'bottom' : 'top';
}

// Where an arrow's label goes, as a share of its length: the middle of its longest stretch, clear of the corners.
export function labelShare(points: number[][]): number {
  const total = lengthOf(points);
  let best = { length: 0, middle: 0.5 };
  let run = 0;
  for (let i = 1; i < points.length; i++) {
    const length = lengthOf(points.slice(i - 1, i + 1));
    if (length > best.length + 0.5) best = { length, middle: (run + length / 2) / (total || 1) };
    run += length;
  }
  return best.middle;
}

// The point that share of the way along.
export function pointAlong(points: number[][], share: number): Point {
  let left = lengthOf(points) * share;
  for (let i = 1; i < points.length; i++) {
    const [[x1, y1], [x2, y2]] = [points[i - 1], points[i]];
    const length = lengthOf([points[i - 1], points[i]]);
    if (left <= length && length) return [x1 + ((x2 - x1) * left) / length, y1 + ((y2 - y1) * left) / length];
    left -= length;
  }
  return points.at(-1) as Point;
}
