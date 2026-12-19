// The colour under the page, for the strip iOS leaves at the bottom of a Home
// Screen web app.
//
// Launched from an icon added with `black-translucent`, iOS lays the page out
// shorter than the screen by the status bar's height (59-62 pt) and leaves the
// band below it outside the viewport: nothing can be drawn there, not even a
// fixed element taller than 100%. Only the root's background colour shows in
// it, black by default (https://bugs.webkit.org/show_bug.cgi?id=313800). So the
// root gets the moving background's average colour: the artwork's mean, dimmed
// and saturated as <am-lyrics-background> does (brightness 0.65, saturation 1.1
// by default, on sRGB values).

export type Rgb = [number, number, number];

/** The artwork's mean colour as the background shows it, from RGBA pixels. */
export function backgroundTone(pixels: ArrayLike<number>, brightness = 0.65, saturation = 1.1): Rgb {
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const a = pixels[i + 3] / 255;
    r += pixels[i] * a;
    g += pixels[i + 1] * a;
    b += pixels[i + 2] * a;
    n += a;
  }
  if (n === 0) return [0, 0, 0];
  const mean: Rgb = [r / n, g / n, b / n];
  const luma = 0.2126 * mean[0] + 0.7152 * mean[1] + 0.0722 * mean[2];
  return mean.map((c) => Math.round(Math.min(255, Math.max(0, (luma + (c - luma) * saturation) * brightness)))) as Rgb;
}

const cache = new Map<string, Promise<string | null>>();

/** The CSS colour for `src`, or null if the image can't be read (no CORS). */
export function backgroundColor(src: string): Promise<string | null> {
  let hit = cache.get(src);
  if (!hit) {
    hit = new Promise<string | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.onload = () => {
        try {
          const size = 16;
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = size;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return resolve(null);
          ctx.drawImage(img, 0, 0, size, size);
          const [r, g, b] = backgroundTone(ctx.getImageData(0, 0, size, size).data);
          resolve(`rgb(${r} ${g} ${b})`);
        } catch {
          resolve(null); // a tainted canvas
        }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
    cache.set(src, hit);
    if (cache.size > 50) cache.delete(cache.keys().next().value!);
  }
  return hit;
}

/**
 * Paints the root with `src`'s background colour once it's known; for an
 * `$effect`. The last colour stays until the next one is ready, so a track
 * change doesn't flash the strip black.
 */
export function paintRoot(src: string): () => void {
  let current = true;
  backgroundColor(src).then((color) => {
    if (current && color) document.documentElement.style.backgroundColor = color;
  });
  return () => {
    current = false;
  };
}
