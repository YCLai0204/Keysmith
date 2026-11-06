import * as THREE from 'three';
import { TEX } from '../config';
import { makeNoise } from './noise';
import { paint, type Rgb } from './paint';
import { hash } from './random';

/**
 * 房間主題用的地板與牆面材質（木地板、灰泥牆在 materials.ts）。
 * 地板貼圖蓋住整片 8m × 6m 的地板，牆面貼圖蓋住一整面牆。
 */

const mul = (c: Rgb, k: number, out: Rgb) => { out[0] = c[0] * k; out[1] = c[1] * k; out[2] = c[2] * k; };

/** 磁磚地板：可以單色或棋盤格（兩種顏色），磁磚約 50 公分 */
export function tileFloorMaterial(a: Rgb, b: Rgb = a): THREE.MeshStandardMaterial {
  const n = makeNoise(31), cols = 16, rows = 12;
  const t = paint(TEX, (u, v, col, out) => {
    const cu = u * cols, cv = v * rows, iu = Math.floor(cu), iv = Math.floor(cv);
    const fu = cu - iu, fv = cv - iv;
    const base = (iu + iv) % 2 ? b : a;
    const k = 0.93 + 0.05 * hash(iu * 31 + iv) + 0.04 * (n(u * 60, v * 60) - 0.5);
    mul(base, k, col);
    out.rough = 0.14 + 0.1 * n(u * 30, v * 30);
    if (fu < 0.03 || fv < 0.03) { mul([150, 150, 145], 0.85, col); out.rough = 0.9; return 0; }   // 磁磚縫
    return 0.8;
  });
  return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 1, roughness: 1, roughnessMap: t.rough });
}

/** 石板地：大小不一的長方形石板 */
export function stoneFloorMaterial(base: Rgb = [128, 122, 112]): THREE.MeshStandardMaterial {
  const n = makeNoise(37), rows = 9;
  const t = paint(TEX, (u, v, col, out) => {
    const row = Math.floor(v * rows), lv = v * rows - row;
    const len = 0.12 + 0.06 * hash(row * 7);
    const su = (u + hash(row) * len) / len, seg = Math.floor(su), fu = su - seg;
    const id = row * 53 + seg;
    const k = 0.75 + 0.3 * hash(id) + 0.18 * (n(u * 30, v * 30) - 0.5) + 0.08 * (n(u * 200, v * 200, 2) - 0.5);
    mul(base, k, col);
    // 常被踩的石板磨得比較亮
    out.rough = 0.55 + 0.3 * hash(id + 9) + 0.12 * n(u * 50, v * 50);
    if (lv < 0.04 || lv > 0.96 || fu < 0.03 || fu > 0.97) { mul(base, 0.35, col); out.rough = 1; return 0; }
    return 0.6 + 0.3 * n(u * 40, v * 40);
  });
  return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 3, roughness: 1, roughnessMap: t.rough });
}

/** 金屬地板：一公尺見方的鋼板，有防滑菱紋與鉚釘 */
export function metalFloorMaterial(): THREE.MeshStandardMaterial {
  const n = makeNoise(43), cols = 8, rows = 6;
  const t = paint(TEX, (u, v, col, out) => {
    const cu = u * cols, cv = v * rows, fu = cu - Math.floor(cu), fv = cv - Math.floor(cv);
    const scratch = n(u * 300, v * 10, 2);
    const diamond = ((Math.floor(cu * 12 + cv * 12) + Math.floor(cu * 12 - cv * 12)) % 2 + 2) % 2;
    const k = 0.85 + 0.08 * diamond + 0.08 * (scratch - 0.5);
    mul([118, 124, 132], k, col);
    out.rough = 0.32 + 0.12 * diamond + 0.25 * (1 - scratch);
    if (fu < 0.012 || fv < 0.012) { mul([40, 44, 50], 1, col); out.rough = 0.8; return 0; }
    const rivet = Math.min(Math.hypot(fu - 0.06, fv - 0.06), Math.hypot(fu - 0.94, fv - 0.06), Math.hypot(fu - 0.06, fv - 0.94), Math.hypot(fu - 0.94, fv - 0.94));
    if (rivet < 0.02) { mul([170, 175, 182], 1, col); out.rough = 0.25; return 1; }
    return 0.5 + 0.2 * diamond;
  });
  return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 1.5, roughness: 1, roughnessMap: t.rough, metalness: 0.5 });
}

/** 地毯：短絨毛 + 淡淡的色差 */
export function carpetFloorMaterial(base: Rgb): THREE.MeshStandardMaterial {
  const n = makeNoise(47);
  const t = paint(TEX, (u, v, col) => {
    const fiber = n(u * 500, v * 500, 1), mottle = n(u * 8, v * 8);
    mul(base, 0.85 + 0.15 * fiber + 0.08 * (mottle - 0.5), col);
    return fiber;
  });
  return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 0.8, roughness: 1 });
}

/** 石牆：一層一層交錯的石塊 */
export function stoneWallMaterial(base: Rgb = [140, 130, 115]): THREE.MeshStandardMaterial {
  const n = makeNoise(53), rows = 10;
  const t = paint(TEX, (u, v, col, out) => {
    const row = Math.floor(v * rows), lv = v * rows - row;
    const len = 0.09 + 0.05 * hash(row * 3 + 1);
    const su = (u + (row % 2) * len * 0.5) / len, seg = Math.floor(su), fu = su - seg;
    const id = row * 71 + seg;
    const k = 0.7 + 0.35 * hash(id) + 0.2 * (n(u * 25, v * 25) - 0.5) + 0.1 * (n(u * 180, v * 180, 2) - 0.5);
    mul(base, k, col);
    const edge = Math.min(lv, 1 - lv, fu * 2, (1 - fu) * 2);
    out.rough = 0.72 + 0.25 * n(u * 60, v * 60);
    if (edge < 0.06) { mul([60, 55, 48], 1, col); out.rough = 1; return 0; }
    return 0.4 + Math.min(1, edge * 4) * 0.5;
  });
  return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 4, roughness: 1, roughnessMap: t.rough });
}

/** 金屬牆板（太空站）：橫向的長條鋼板，接縫和鉚釘 */
export function metalWallMaterial(base: Rgb = [150, 160, 172]): THREE.MeshStandardMaterial {
  const n = makeNoise(59), rows = 6, cols = 5;
  const t = paint(TEX, (u, v, col, out) => {
    const cv = v * rows, cu = u * cols, fv = cv - Math.floor(cv), fu = cu - Math.floor(cu);
    const brush = n(u * 200, v * 20, 2);
    const k = 0.88 + 0.05 * hash(Math.floor(cv) * 13 + Math.floor(cu)) + 0.05 * (brush - 0.5);
    mul(base, k, col);
    out.rough = 0.3 + 0.25 * brush;
    if (fv < 0.02 || fu < 0.006) { mul([45, 50, 58], 1, col); out.rough = 0.8; return 0; }
    if (fv > 0.1 && fv < 0.16 && Math.abs(fu - 0.5) > 0.4) { mul([200, 160, 60], 1, col); out.rough = 0.6; return 0.7; }   // 黃色警示條
    return 0.6;
  });
  return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 1.5, roughness: 1, roughnessMap: t.rough, metalness: 0.45 });
}

/** 壁紙：直條紋 + 小圓點 */
export function wallpaperMaterial(base: Rgb, stripe: Rgb): THREE.MeshStandardMaterial {
  const n = makeNoise(61), stripes = 40;
  const t = paint(TEX, (u, v, col) => {
    const su = u * stripes, fu = su - Math.floor(su);
    const c = fu < 0.35 ? stripe : base;
    const du = (su % 1) - 0.68, dv = (v * 15) % 1 - 0.5;
    const dot = Math.hypot(du * 1.5, dv) < 0.12;
    mul(dot ? stripe : c, 0.95 + 0.06 * (n(u * 100, v * 100) - 0.5), col);
    return 0.5;
  });
  return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 0.3, roughness: 0.85 });
}
