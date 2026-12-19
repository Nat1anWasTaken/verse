// TypeScript port of Lyricify Lyrics Helper Helpers/General/MathHelper.cs
// (Apache-2.0, https://github.com/WXRIW/Lyricify-Lyrics-Helper). See ../../NOTICE.md.
// Changes: the int/double/float overloads collapse into one `number` function each;
// nullable ints are `number | null | undefined`.

type N = number | null | undefined;

export function min(val1: N, val2: N): number | undefined {
  if (val1 != null && val2 != null) return Math.min(val1, val2);
  if (val1 != null) return val1;
  if (val2 != null) return val2;
  return undefined;
}

export function max(val1: N, val2: N): number | undefined {
  if (val1 != null && val2 != null) return Math.max(val1, val2);
  if (val1 != null) return val1;
  if (val2 != null) return val2;
  return undefined;
}

export function greaterThanZero(x: number): number {
  return x < 0 ? 0 : x;
}

export function greaterThan(x: number, minimum: number): number {
  return x < minimum ? minimum : x;
}

export function isBetween(x: number, a: number, b: number, containEdge = true): boolean {
  if (a > b) [a, b] = [b, a];
  if (!containEdge) return x < b && x > a;
  return x <= b && x >= a;
}
