import * as THREE from 'three';
import { TEX } from '../config';
import { woodColor } from './materials';
import { makeNoise } from './noise';
import { paint, type Rgb } from './paint';
import { hash } from './random';

/**
 * 讓每個主題有自己特色的牆面、地板、天花板材質（基本的木地板、灰泥、石牆等在 materials.ts、surfaces.ts）。
 * 牆面貼圖：u 橫跨 8 公尺、v 從上（0）到下（1）3 公尺；地板：u 橫跨 8 公尺、v 從後（0）到前（1）6 公尺。
 */

const mul = (c: Rgb, k: number, out: Rgb) => { out[0] = c[0] * k; out[1] = c[1] * k; out[2] = c[2] * k; };
const lerp = (a: Rgb, b: Rgb, t: number, out: Rgb) => {
  out[0] = a[0] + (b[0] - a[0]) * t; out[1] = a[1] + (b[1] - a[1]) * t; out[2] = a[2] + (b[2] - a[2]) * t;
};

/** 紅磚：一層一層交錯的磚塊、灰色的磚縫；size = 貼圖大小，rows / cols = 幾層、每層幾塊（天花板用比較小的貼圖） */
export function brickMaterial(base: Rgb = [150, 78, 56], size = TEX, rows = 40, cols = 34): THREE.MeshStandardMaterial {
  const n = makeNoise(67);
  const mortar: Rgb = [150, 142, 128];
  const t = paint(size, (u, v, col, out) => {
    const row = Math.floor(v * rows), lv = v * rows - row;
    const su = u * cols + (row % 2) * 0.5, seg = Math.floor(su), fu = su - seg;
    const id = row * 131 + seg;
    // 每塊磚深淺不同，少數燒得比較黑
    const burnt = hash(id + 3) > 0.86 ? 0.62 : 1;
    const k = (0.78 + 0.32 * hash(id)) * burnt + 0.16 * (n(u * 160, v * 60) - 0.5) + 0.1 * (n(u * 600, v * 220, 1) - 0.5);
    mul(base, k, col);
    out.rough = 0.78 + 0.2 * n(u * 90, v * 40);
    const edge = Math.min(lv / 0.16, (1 - lv) / 0.16, fu / 0.08, (1 - fu) / 0.08);
    if (edge < 1) {
      mul(mortar, 0.8 + 0.25 * n(u * 300, v * 120, 2), col);
      out.rough = 1;
      return 0.15;
    }
    return 0.55 + Math.min(1, (edge - 1) * 2) * 0.25 + 0.2 * (n(u * 400, v * 150, 2) - 0.5);
  });
  return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 3, roughness: 1, roughnessMap: t.rough });
}

/** 清水模：灰色的混凝土牆，模板接縫和固定螺栓留下的小圓洞 */
export function concreteWallMaterial(base: Rgb = [178, 176, 170]): THREE.MeshStandardMaterial {
  const n = makeNoise(71), cols = 7, rows = 5;
  const t = paint(TEX, (u, v, col, out) => {
    const cu = u * cols, cv = v * rows, iu = Math.floor(cu), iv = Math.floor(cv), fu = cu - iu, fv = cv - iv;
    const big = n(u * 5, v * 3), cloud = n(u * 30, v * 12), pore = n(u * 700, v * 260, 1);
    const k = 0.9 + 0.08 * (big - 0.5) + 0.06 * (cloud - 0.5) + 0.03 * hash(iu * 17 + iv);
    mul(base, k, col);
    out.rough = 0.72 + 0.2 * cloud;
    // 零星的小氣孔
    if (pore > 0.9) { mul(base, 0.78, col); return 0.3; }
    // 模板接縫
    if (fu < 0.006 || fv < 0.01) { mul(base, 0.72, col); out.rough = 0.95; return 0.3; }
    // 每塊模板四個螺栓孔
    const hx = Math.min(Math.abs(fu - 0.18), Math.abs(fu - 0.82)) * 1.14, hy = Math.min(Math.abs(fv - 0.25), Math.abs(fv - 0.75)) * 0.6;
    if (Math.hypot(hx, hy) < 0.018) { mul(base, 0.45, col); out.rough = 1; return 0; }
    return 0.55 + 0.15 * (cloud - 0.5);
  });
  return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 1.2, roughness: 1, roughnessMap: t.rough });
}

/** 白磁磚牆（醫院）：20 公分見方的亮面磁磚，一公尺高的地方有一排彩色磁磚 */
export function tileWallMaterial(base: Rgb = [232, 238, 236], accent: Rgb = [104, 160, 168]): THREE.MeshStandardMaterial {
  const n = makeNoise(73), cols = 40, rows = 15;
  // 磁磚縫至少 1.2 個像素寬，低畫質（貼圖比較小）時才不會只剩一個方向的縫
  const gu = Math.max(0.07, 1.2 * cols / TEX), gv = Math.max(0.026, 1.2 * rows / TEX);
  const t = paint(TEX, (u, v, col, out) => {
    const cu = u * cols, cv = v * rows, iu = Math.floor(cu), iv = Math.floor(cv), fu = cu - iu, fv = cv - iv;
    const c = iv === 10 ? accent : base;
    mul(c, 0.96 + 0.04 * hash(iu * 29 + iv * 7) + 0.03 * (n(u * 80, v * 30) - 0.5), col);
    out.rough = 0.1 + 0.08 * n(u * 50, v * 20);
    if (fu < gu || fv < gv) { mul([180, 182, 178], 0.9, col); out.rough = 0.9; return 0; }
    // 磁磚邊緣微微圓起來
    return 0.7 + 0.3 * Math.min(1, Math.min(fu - gu, 1 - fu, fv - gv, 1 - fv) * 12);
  });
  return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 1, roughness: 1, roughnessMap: t.rough });
}

/** 木牆板（圖書館）：一整面直的木框鑲板，上下兩層 */
export function woodWallMaterial(base: Rgb = [104, 66, 40]): THREE.MeshStandardMaterial {
  const n = makeNoise(79), panelW = 0.8;
  const t = paint(TEX, (u, v, col, out) => {
    const x = u * 8, y = (1 - v) * 3;
    const ci = Math.floor(x / panelW), lx = x - ci * panelW;
    // 框：左右直框，地面、腰線、頂端的橫框
    const rail = y < 0.16 || Math.abs(y - 0.95) < 0.07 || y > 2.72;
    const stile = lx < 0.08 || lx > panelW - 0.08;
    const frame = rail || stile;
    let h = rail
      ? woodColor(n, x * 0.4, y * 0.8, base, col, 0.8, out)
      : woodColor(n, y * 0.6 + ci * 2.3, lx * 0.6 + ci * 0.4, base, col, 0.8, out);
    mul(col, frame ? 0.88 : 1.04 + 0.05 * hash(ci * 7 + (y > 0.95 ? 1 : 0)), col);
    out.rough = 0.35 + (out.rough - 0.4) * 0.5;
    if (!frame) {
      // 鑲板四周的斜邊
      const top = y > 0.95 ? 2.72 : 0.88, bottom = y > 0.95 ? 1.02 : 0.16;
      const d = Math.min(lx - 0.08, panelW - 0.08 - lx, y - bottom, top - y);
      if (d < 0.035) { mul(col, 0.72 + d * 6, col); h *= 0.3 + d * 15; }
      else h = h * 0.4 + 0.4;
    } else h = h * 0.4 + 0.6;
    return h;
  });
  return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 2.5, roughness: 1, roughnessMap: t.rough });
}

/** 橫木板牆（海邊小屋）：一片片上了漆的橫木板，板子之間有細縫 */
export function plankWallMaterial(base: Rgb = [214, 230, 236]): THREE.MeshStandardMaterial {
  const n = makeNoise(83), rows = 20;
  const t = paint(TEX, (u, v, col, out) => {
    const row = Math.floor(v * rows), lv = v * rows - row;
    const len = 0.35 + 0.2 * hash(row * 5);
    const seg = Math.floor((u + hash(row) * len) / len);
    const id = row * 41 + seg;
    // 漆過的木頭：木紋很淡、每片稍微不同、有一點刷痕
    const h = woodColor(n, u * 6 + id * 1.7, lv * 0.12 + id * 0.3, base, col, 0.22, out);
    mul(col, 0.96 + 0.05 * hash(id) + 0.03 * (n(u * 400, v * 20, 2) - 0.5), col);
    out.rough = 0.55 + 0.15 * n(u * 60, v * 10);
    if (lv < 0.06) { mul(base, 0.45, col); out.rough = 1; return 0; }
    if (lv > 0.94) { mul(col, 0.85, col); return 0.5; }
    return 0.6 + 0.3 * h;
  });
  return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 2, roughness: 1, roughnessMap: t.rough });
}

/** 和室牆：米黃色的砂土牆，每兩公尺一根木柱、門楣高度一條橫木（長押） */
export function washitsuWallMaterial(base: Rgb = [222, 204, 170], wood: Rgb = [150, 108, 70]): THREE.MeshStandardMaterial {
  const n = makeNoise(89);
  const t = paint(TEX, (u, v, col, out) => {
    const x = u * 8, y = (1 - v) * 3;
    const lx = ((x + 0.06) % 2 + 2) % 2;
    const post = lx < 0.12, beam = y > 2.0 && y < 2.1;
    if (post || beam) {
      const h = post
        ? woodColor(n, y * 0.5 + Math.floor((x + 0.06) / 2) * 3, lx * 1.2, wood, col, 0.7, out)
        : woodColor(n, x * 0.4, (y - 2) * 2, wood, col, 0.7, out);
      // 柱子和橫木的邊緣
      const edge = post ? Math.min(lx, 0.12 - lx) : Math.min(y - 2, 2.1 - y);
      if (edge < 0.01) { mul(col, 0.7, col); return 0.4; }
      out.rough = 0.4 + (out.rough - 0.4) * 0.5;
      return 0.8 + 0.2 * h;
    }
    // 砂土牆：細細的砂粒和一點點纖維
    const sand = n(u * 900, v * 340, 1), big = n(u * 6, v * 3), fiber = n(u * 60, v * 300, 2);
    mul(base, 0.92 + 0.07 * big + 0.08 * (sand - 0.5) + (fiber > 0.78 ? -0.06 : 0), col);
    out.rough = 0.92;
    return 0.3 + 0.4 * sand;
  });
  return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 1.5, roughness: 1, roughnessMap: t.rough });
}

/** 榻榻米：2 × 1 公尺的草蓆交錯排列，長邊有深綠色的布邊 */
export function tatamiFloorMaterial(): THREE.MeshStandardMaterial {
  const n = makeNoise(97);
  const straw: Rgb = [190, 180, 120], heri: Rgb = [38, 52, 40];
  const t = paint(TEX, (u, v, col, out) => {
    const x = u * 8, y = v * 6;
    const row = Math.floor(y), ly = y - row;
    const sx = x + (row % 2), mat = Math.floor(sx / 2), lx = sx - mat * 2;
    const id = row * 13 + mat;
    if (ly < 0.04 || ly > 0.96) {
      // 布邊：細細的織紋
      mul(heri, 0.9 + 0.2 * n(x * 300, y * 40, 1), col);
      out.rough = 0.7;
      return 0.55;
    }
    if (lx < 0.006 || lx > 1.994) { mul(straw, 0.4, col); out.rough = 1; return 0; }
    // 藺草：沿著長邊的細線；相鄰兩排反光方向不同，所以深淺不一樣
    const rush = n(x * 2, y * 160, 2), weave = 0.5 + 0.5 * Math.sin(x * 2 * Math.PI / 0.02);
    const k = 0.9 + 0.1 * (row % 2 ? 1 : 0.6) + 0.06 * hash(id) + 0.14 * (rush - 0.5) - 0.03 * weave;
    mul(straw, k, col);
    out.rough = 0.62 + 0.15 * rush;
    return 0.6 + 0.3 * (rush - 0.5) + 0.1 * weave;
  });
  return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 1.2, roughness: 1, roughnessMap: t.rough });
}

/** 人字拼木地板：一列一列斜放的木條，相鄰兩列方向相反 */
export function parquetFloorMaterial(base: Rgb = [158, 104, 62]): THREE.MeshStandardMaterial {
  const n = makeNoise(101), colW = 0.5, pw = 0.11;
  const t = paint(TEX, (u, v, col, out) => {
    const x = u * 8, y = v * 6;
    const c = Math.floor(x / colW), lx = x - c * colW;
    const d = c % 2 === 0 ? lx : colW - lx;
    const across = y + d, along = d - y;
    const k = Math.floor(across / pw), la = across / pw - k;
    const id = c * 977 + k;
    const tone = 0.82 + 0.3 * hash(id);
    let h = woodColor(n, along * 0.8 + id * 3.1, la * 0.15 + id * 0.7, [base[0] * tone, base[1] * tone, base[2] * tone], col, 1, out);
    out.rough = 0.24 + (out.rough - 0.4) * 0.5 + 0.1 * hash(id + 5);
    if (la < 0.05 || la > 0.95 || lx < 0.008) { mul(col, 0.4, col); out.rough = 0.95; h = 0; }
    return h;
  });
  return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 1.5, roughness: 1, roughnessMap: t.rough });
}

/** 磨石子（教室、走廊）：淺色底上撒滿各色碎石，每一公尺有一條銅條分隔 */
export function terrazzoFloorMaterial(base: Rgb = [204, 200, 190]): THREE.MeshStandardMaterial {
  const n = makeNoise(103);
  const chips: Rgb[] = [[120, 120, 118], [236, 234, 226], [168, 128, 104], [130, 140, 128], [88, 88, 90]];
  const cell = 0.045;
  const t = paint(TEX, (u, v, col, out) => {
    const x = u * 8, y = v * 6;
    const fx = x - Math.floor(x), fy = y - Math.floor(y);
    if (fx < 0.008 || fy < 0.006) { lerp([176, 150, 100], [200, 176, 120], n(x * 50, y * 50), col); out.rough = 0.3; return 0.6; }
    mul(base, 0.95 + 0.06 * (n(x * 3, y * 3) - 0.5), col);
    out.rough = 0.16 + 0.08 * n(x * 20, y * 20);
    // 每格最多一顆碎石（大小兩種疊在一起）
    for (const [s, seed] of [[cell, 1], [cell * 0.45, 7]] as const) {
      const ix = Math.floor(x / s), iy = Math.floor(y / s), id = ix * 7919 + iy * 104729 + seed;
      if (hash(id) < 0.62) continue;
      const cx = (ix + 0.25 + 0.5 * hash(id + 1)) * s, cy = (iy + 0.25 + 0.5 * hash(id + 2)) * s;
      const r = s * (0.16 + 0.2 * hash(id + 3)) * (0.85 + 0.3 * n(x * 400, y * 400, 1));
      if (Math.hypot(x - cx, y - cy) < r) {
        mul(chips[Math.floor(hash(id + 4) * chips.length)], 0.9 + 0.2 * hash(id + 5), col);
        return 0.5;
      }
    }
    return 0.5;
  });
  return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 0.3, roughness: 1, roughnessMap: t.rough });
}

/** 輕鋼架天花板（醫院、辦公室）：60 公分見方的礦纖板、白色的金屬骨架 */
export function gridCeilingMaterial(): THREE.MeshStandardMaterial {
  const n = makeNoise(107), cols = 13, rows = 10, size = TEX / 2;
  // 骨架至少 1.2 個像素寬；低畫質貼圖太小，不畫礦纖板的小孔（會糊成一片斑點）
  const gu = Math.max(0.035, 1.2 * cols / size), gv = Math.max(0.04, 1.2 * rows / size), pits = size >= 512;
  const t = paint(size, (u, v, col, out) => {
    const cu = u * cols, cv = v * rows, fu = cu - Math.floor(cu), fv = cv - Math.floor(cv);
    if (fu < gu || fv < gv) { mul([236, 236, 232], 1, col); out.rough = 0.4; return 0.9; }
    // 礦纖板上細小的孔
    const pit = pits ? n(u * 1200, v * 900, 1) : 0;
    mul([222, 220, 212], pit > 0.72 ? 0.8 : 0.97 + 0.03 * n(u * 40, v * 30), col);
    out.rough = 0.95;
    return pit > 0.72 ? 0.2 : 0.45;
  });
  return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 1, roughness: 1, roughnessMap: t.rough });
}

/** 木板天花板：一條條窄木板，板子之間有凹縫 */
export function woodCeilingMaterial(base: Rgb = [186, 150, 108]): THREE.MeshStandardMaterial {
  const n = makeNoise(109), rows = 40;
  const t = paint(TEX / 2, (u, v, col, out) => {
    const row = Math.floor(v * rows), lv = v * rows - row;
    const h = woodColor(n, u * 3 + row * 2.1, lv * 0.12 + row * 0.5, base, col, 0.8, out);
    mul(col, 0.92 + 0.12 * hash(row), col);
    if (lv < 0.08) { mul(col, 0.4, col); out.rough = 1; return 0; }
    return 0.5 + 0.4 * h;
  });
  return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 1.5, roughness: 1, roughnessMap: t.rough });
}
