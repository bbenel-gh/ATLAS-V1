/**
 * Temporary app icon and splash image (BL-4, D-81). A gold "A" on ink, in the
 * paper and ink colours. Bright supplies the final icon later; this script is
 * then no longer needed.
 *
 * Run: npm run icon:make. Writes assets/icon.png, assets/adaptive-icon.png and
 * assets/splash-icon.png (1024 by 1024 each).
 */
import { writeFileSync } from 'node:fs';
import pngjs from 'pngjs';

const { PNG } = pngjs;

type Rgb = [number, number, number];
const INK: Rgb = [0x16, 0x23, 0x3e];
const GOLD: Rgb = [0xb9, 0x85, 0x2f];
const SIZE = 1024;
const SAMPLES = 4;

type Pt = [number, number];

function segDist(p: Pt, a: Pt, b: Pt): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** The letter A in a unit box: two strokes and a crossbar. */
function inA(u: number, v: number): boolean {
  const apex: Pt = [0.5, 0.16];
  const strokes: [Pt, Pt, number][] = [
    [apex, [0.22, 0.84], 0.065],
    [apex, [0.78, 0.84], 0.065],
    [[0.35, 0.6], [0.65, 0.6], 0.045],
  ];
  if (v > 0.84) return false;
  return strokes.some(([a, b, half]) => segDist([u, v], a, b) <= half);
}

/** Rounded square in a unit box, radius r. */
function inRoundedSquare(u: number, v: number, r: number): boolean {
  if (u < 0 || u > 1 || v < 0 || v > 1) return false;
  const cx = Math.min(Math.max(u, r), 1 - r);
  const cy = Math.min(Math.max(v, r), 1 - r);
  return Math.hypot(u - cx, v - cy) <= r;
}

type Layer = { color: Rgb; inside: (x: number, y: number) => boolean };

function render(layers: Layer[]): Buffer {
  const png = new PNG({ width: SIZE, height: SIZE });
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
          const px = (x + (sx + 0.5) / SAMPLES) / SIZE;
          const py = (y + (sy + 0.5) / SAMPLES) / SIZE;
          // Topmost layer wins.
          for (const layer of [...layers].reverse()) {
            if (layer.inside(px, py)) {
              r += layer.color[0];
              g += layer.color[1];
              b += layer.color[2];
              a += 1;
              break;
            }
          }
        }
      }
      const idx = (y * SIZE + x) * 4;
      const n = SAMPLES * SAMPLES;
      png.data[idx] = a ? Math.round(r / a) : 0;
      png.data[idx + 1] = a ? Math.round(g / a) : 0;
      png.data[idx + 2] = a ? Math.round(b / a) : 0;
      png.data[idx + 3] = Math.round((a / n) * 255);
    }
  }
  return PNG.sync.write(png);
}

/** The A inside a box from `lo` to `hi` (unit coordinates of the image). */
function letter(lo: number, hi: number): Layer {
  return { color: GOLD, inside: (x, y) => inA((x - lo) / (hi - lo), (y - lo) / (hi - lo)) };
}

// Launcher icon: full ink square, the A in the middle.
writeFileSync('assets/icon.png', render([{ color: INK, inside: () => true }, letter(0.18, 0.82)]));
// Android adaptive icon: transparent foreground, the A inside the 66% safe zone; background colour is ink (app.json).
writeFileSync('assets/adaptive-icon.png', render([letter(0.3, 0.7)]));
// Splash: rounded ink square with the A, on the paper background (app.json).
writeFileSync(
  'assets/splash-icon.png',
  render([{ color: INK, inside: (x, y) => inRoundedSquare(x, y, 0.22) }, letter(0.18, 0.82)]),
);
console.log('Wrote assets/icon.png, assets/adaptive-icon.png, assets/splash-icon.png');
