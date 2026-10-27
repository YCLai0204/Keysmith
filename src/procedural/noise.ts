import { rng } from './random';

/** 2D 雜訊函式，回傳 0~1；octaves 越多細節越多 */
export type Noise = (x: number, y: number, octaves?: number) => number;

/** 建立 value noise + 分形疊加（fBm），用來產生木紋、灰泥、鏽斑等自然紋理 */
export function makeNoise(seed: number): Noise {
  const r = rng(seed);
  const perm = new Uint16Array(512);
  const vals = new Float32Array(256);
  for (let i = 0; i < 256; i++) { vals[i] = r(); perm[i] = i; }
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];

  const lattice = (x: number, y: number) => vals[perm[perm[x & 255] + (y & 255)]];
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const noise2 = (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const u = smooth(x - xi), w = smooth(y - yi);
    const a = lattice(xi, yi), b = lattice(xi + 1, yi);
    const c = lattice(xi, yi + 1), d = lattice(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
  };

  return (x, y, octaves = 4) => {
    let sum = 0, amp = 0.5, freq = 1, norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * noise2(x * freq, y * freq);
      norm += amp;
      freq *= 2;
      amp *= 0.5;
    }
    return sum / norm;
  };
}
