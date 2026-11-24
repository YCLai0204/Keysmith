import * as THREE from 'three';
import { TEX } from '../config';
import { makeNoise, type Noise } from './noise';
import { paint, type PixelOut, type Rgb } from './paint';
import { hash } from './random';

/**
 * 木紋：年輪 + 纖維 + 沿著木紋的細小毛細孔，回傳高度；grain = 木紋深淺（1 = 原木，上了漆的木頭木紋被漆蓋掉大半，用小一點的值）。
 * out.rough：年輪較硬的部分比較亮、毛細孔比較霧（現代遊戲材質的「粗糙度貼圖」）
 */
export function woodColor(n: Noise, u: number, v: number, base: Rgb, col: Rgb, grain = 1, out?: PixelOut): number {
  const warp = n(u * 2, v * 8) * 6;
  const ring = 0.5 + 0.5 * Math.sin((v * 45 + warp) * Math.PI);
  const fiber = n(u * 3, v * 300, 2);
  const pore = Math.max(0, n(u * 60, v * 900) - 0.66) * 3;
  const k = 0.8 + (0.2 * ring * ring + 0.14 * (fiber - 0.5) - 0.08 - 0.12 * pore) * grain;
  col[0] = base[0] * k;
  col[1] = base[1] * k;
  col[2] = base[2] * k;
  if (out) out.rough = 0.4 + 0.2 * (1 - ring) + 0.3 * pore;
  return 0.5 + 0.25 * ring + 0.2 * (fiber - 0.5) - 0.2 * pore;
}

/** 木地板：交錯拼接的木條，每條色調略有不同 */
export function floorMaterial(woodBase: Rgb = [150, 98, 60]): THREE.MeshStandardMaterial {
  // 地板 6m 深切成 22 條 ≈ 27cm 寬；8m 寬每段 0.15 ≈ 1.2m 長，接近真實木地板比例
  const n = makeNoise(11), rows = 22, plankLen = 0.15;
  const t = paint(TEX, (u, v, col, out) => {
    const row = Math.floor(v * rows), lv = v * rows - row;
    const su = (u + hash(row + 1) * plankLen) / plankLen, seg = Math.floor(su), fu = su - seg;
    const id = row * 37 + seg, tone = 0.8 + 0.35 * hash(id);
    let h = woodColor(n, u * 2 + id * 3.1, lv * 0.15 + id * 0.7, [woodBase[0] * tone, woodBase[1] * tone, woodBase[2] * tone], col, 1, out);
    // 上了透明漆的地板比較亮，每一條磨損程度不同
    out.rough = 0.26 + (out.rough - 0.4) * 0.5 + 0.12 * hash(id + 5);
    if (lv < 0.03 || lv > 0.97 || fu < 0.012) {
      col[0] *= 0.35; col[1] *= 0.35; col[2] *= 0.35;
      out.rough = 0.95;
      h = 0;
    }
    return h;
  });
  return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 1.5, roughness: 1, roughnessMap: t.rough });
}

/** 灰泥牆面：大面積色差 + 細微顆粒 + 靠近地面的髒污 */
export function plasterMaterial(base: Rgb = [218, 208, 190]): THREE.MeshStandardMaterial {
  const n = makeNoise(23);
  const t = paint(TEX, (u, v, col, out) => {
    const big = n(u * 6, v * 6), fine = n(u * 80, v * 80, 2);
    const dirt = v > 0.8 ? (v - 0.8) * 0.4 : 0;
    const k = 0.9 + 0.08 * big + 0.05 * (fine - 0.5) - dirt;
    col[0] = base[0] * k; col[1] = base[1] * k; col[2] = base[2] * k;
    out.rough = 0.82 + 0.16 * fine;
    return 0.5 + 0.5 * (fine - 0.5) + 0.2 * big;
  });
  return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 0.6, roughness: 1, roughnessMap: t.rough });
}

/** 有分格的木板（護牆板、門板） */
export function panelWoodMaterial(seed: number, base: Rgb, panels: number, vertical: boolean, grain = 1): THREE.MeshStandardMaterial {
  const n = makeNoise(seed);
  const t = paint(TEX / 2, (u, v, col, out) => {
    const gu = vertical ? v : u, gv = vertical ? u : v;
    let h = woodColor(n, gu, gv * 0.4, base, col, grain, out);
    const pu = u * panels - Math.floor(u * panels);
    const edge = Math.min(pu, 1 - pu, v, 1 - v) * 10;
    if (edge < 0.25) {
      const k = 0.7 + edge;
      col[0] *= k; col[1] *= k; col[2] *= k;
      h *= edge * 4;
      out.rough = Math.max(out.rough, 0.8 - edge);
    }
    return h;
  });
  return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 2, roughness: 1, roughnessMap: t.rough });
}

/** 箱子、桌子用的木材；可在中央刻上文字（例如密碼線索） */
export function chestWoodMaterial(
  seed: number,
  { text, base = [122, 74, 40], grain = 1 }: { text?: string; base?: Rgb; grain?: number } = {},
): THREE.MeshStandardMaterial {
  const n = makeNoise(seed);
  const carve = text
    ? (gm: CanvasRenderingContext2D, gb: CanvasRenderingContext2D, s: number) => {
        for (const g of [gm, gb]) {
          g.font = `bold ${s * 0.26}px Georgia, serif`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
        }
        gm.fillStyle = 'rgba(28,16,8,.85)';
        gm.fillText(text, s / 2, s / 2);
        gb.fillStyle = '#000';
        gb.fillText(text, s / 2, s / 2);
      }
    : undefined;
  const t = paint(TEX / 2, (u, v, col, out) => woodColor(n, u, v * 0.6, base, col, grain, out), carve);
  return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 2.5, roughness: 1, roughnessMap: t.rough });
}

/** 地毯的花色：底色、外框、飾邊與中央紋樣 */
export interface RugColors { field: Rgb; border: Rgb; accent: Rgb }

/** 波斯風地毯：外框 + 飾邊 + 中央圓形紋樣（預設酒紅底、深藍框、金色飾邊） */
export function rugMaterial(
  { field, border, accent }: RugColors = { field: [143, 35, 34], border: [32, 40, 70], accent: [176, 140, 72] },
): THREE.MeshStandardMaterial {
  const n = makeNoise(41);
  const t = paint(TEX / 2, (u, v, col) => {
    const edge = Math.min(u, 1 - u, v, 1 - v);
    const fiber = n(u * 400, v * 400, 1), mottle = n(u * 10, v * 10);
    let c: Rgb;
    if (edge < 0.06) c = border;
    else if (edge < 0.085) c = accent;
    else {
      const dx = (u - 0.5) * 1.5, dy = v - 0.5, d = Math.sqrt(dx * dx + dy * dy);
      const p = 0.9 + 0.2 * (0.5 + 0.5 * Math.sin(d * 42 + n(u * 4, v * 4) * 4));
      c = d < 0.18 ? accent : [field[0] * p, field[1] * p, field[2] * p];
    }
    const k = 0.82 + 0.18 * fiber + 0.1 * (mottle - 0.5);
    col[0] = c[0] * k; col[1] = c[1] * k; col[2] = c[2] * k;
    return fiber;
  });
  return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 1, roughness: 1 });
}

/** 帶鏽斑與刮痕的鐵件 */
export function ironMaterial(): THREE.MeshStandardMaterial {
  const n = makeNoise(57);
  const t = paint(TEX / 4, (u, v, col, out) => {
    const rust = n(u * 6, v * 6), scratch = n(u * 2, v * 200, 2);
    const r = Math.max(0, rust - 0.55) * 2;
    col[0] = 55 + 90 * r + 20 * scratch;
    col[1] = 52 + 35 * r + 20 * scratch;
    col[2] = 50 + 10 * r + 20 * scratch;
    out.rough = Math.min(1, 0.42 + 0.5 * r - 0.2 * (scratch - 0.5));
    return scratch;
  });
  return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 1, metalness: 0.75, roughness: 1, roughnessMap: t.rough });
}

export const brass = new THREE.MeshStandardMaterial({ color: 0xc09a5c, metalness: 1, roughness: 0.28 });
export const paintedWhite = new THREE.MeshStandardMaterial({ color: 0xe8e2d6, roughness: 0.42 });
