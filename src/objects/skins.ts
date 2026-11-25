import * as THREE from 'three';
import { LOW } from '../config';
import type { ObjectDef, ObjectKind } from '../core/types';
import { chestWoodMaterial, panelWoodMaterial, rugMaterial, type RugColors } from '../procedural/materials';
import { photoTextures, textureAverage } from '../scene/models';
import { isDrawable, tintedMaterial } from '../scene/tint';

/**
 * 物件的外觀風格：箱子、櫃子、書桌、門、家具、擺飾可以一鍵換顏色和材質，存在 props.skin。
 * 木頭類用同一套木紋貼圖換底色（漆過的木頭還看得到紋路），其他的換顏色和反光（flat），地毯換花色（rug）。
 * 沒有設定 = 第一個（原本的樣子）。
 */

type Rgb = [number, number, number];
export interface SkinDef {
  id: string;
  name: string;
  /** 編輯器色塊的顏色 */
  swatch: string;
  /** 木頭的底色 */
  wood?: Rgb;
  /** 上了漆（紅漆、白漆…）：表面多一層亮光漆，燈照到會有清楚的反光 */
  lacquer?: boolean;
  /** 單色材質（漆、金屬、陶土…） */
  flat?: { color: number; metalness: number; roughness: number };
  /** 地毯的花色 */
  rug?: RugColors;
  /** 現成模型的擺飾（沙發的布、花瓶的瓷…）換成的顏色：照原本的明暗上色（objects/decor.ts） */
  tint?: Rgb;
}

const hex = (c: Rgb) => `#${c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const flat = (id: string, name: string, color: number, metalness: number, roughness: number): SkinDef =>
  ({ id, name, swatch: `#${color.toString(16).padStart(6, '0')}`, flat: { color, metalness, roughness } });

/** 木頭家具的外觀：第一個是這種家具原本的木色，其他大家共用 */
const woods = (original: Rgb): SkinDef[] => [
  { id: 'oak', name: '原木', swatch: hex(original), wood: original },
  { id: 'walnut', name: '深胡桃', swatch: '#46281a', wood: [70, 44, 26] },
  { id: 'light', name: '淺木', swatch: '#b08050', wood: [175, 128, 80] },
  { id: 'white', name: '白漆', swatch: '#e1dcd2', wood: [225, 220, 210], lacquer: true },
  { id: 'red', name: '紅漆', swatch: '#922c22', wood: [150, 45, 35], lacquer: true },
  { id: 'blue', name: '藍漆', swatch: '#2d4b78', wood: [45, 75, 120], lacquer: true },
  { id: 'black', name: '黑漆', swatch: '#26201c', wood: [38, 32, 28], lacquer: true },
  flat('steel', '金屬', 0x8a8f96, 0.8, 0.35),
];

/** 現成模型的擺飾換顏色：第一個是模型原本的樣子（不換） */
const tints = (original: [string, string, string], list: [string, string, Rgb][]): SkinDef[] => [
  { id: original[0], name: original[1], swatch: original[2] },
  ...list.map(([id, name, c]) => ({ id, name, swatch: hex(c), tint: c })),
];
/** 布沙發、扶手椅的布 */
const FABRICS: [string, string, Rgb][] = [['blue', '霧藍', [120, 140, 170]], ['green', '墨綠', [62, 96, 72]], ['red', '酒紅', [128, 42, 46]],
  ['mustard', '芥末黃', [196, 158, 64]], ['gray', '深灰', [82, 82, 88]]];
/** 木頭擺飾（高背木椅、床頭櫃） */
const DECOR_WOODS: [string, string, Rgb][] = [['walnut', '深胡桃', [70, 44, 26]], ['light', '淺木', [175, 128, 80]],
  ['white', '白漆', [225, 220, 210]], ['black', '黑漆', [38, 32, 28]], ['red', '紅漆', [150, 45, 35]]];

export const SKINS: Partial<Record<ObjectKind, SkinDef[]>> = {
  chest: woods([122, 74, 40]),
  cabinet: woods([122, 74, 40]),
  desk: woods([110, 68, 38]),
  table: woods([122, 74, 40]),
  bookshelf: woods([96, 60, 34]),
  stairs: woods([120, 78, 44]),
  // 掛鐘（Poly Haven 的模型）是鍍鉻外框：外觀選金屬的顏色
  clock: [
    flat('chrome', '銀色', 0xc8ccd2, 1, 0.25),
    flat('gold', '金色', 0xd4a640, 1, 0.3),
    flat('black', '黑色', 0x2a2a2c, 0.6, 0.4),
    flat('copper', '銅色', 0xb87333, 1, 0.3),
  ],
  door: [
    { id: 'wood', name: '原木', swatch: '#69402a', wood: [105, 64, 36] },
    { id: 'walnut', name: '深胡桃', swatch: '#46281a', wood: [70, 44, 26] },
    { id: 'white', name: '白漆', swatch: '#e1dcd2', wood: [225, 220, 210], lacquer: true },
    { id: 'red', name: '紅漆', swatch: '#922c22', wood: [150, 45, 35], lacquer: true },
    { id: 'blue', name: '藍漆', swatch: '#2d4b78', wood: [45, 75, 120], lacquer: true },
    { id: 'black', name: '黑漆', swatch: '#26201c', wood: [38, 32, 28], lacquer: true },
  ],
  safe: [
    flat('green', '墨綠', 0x2c3a33, 0.6, 0.45),
    flat('black', '黑', 0x1c1c1e, 0.6, 0.4),
    flat('gray', '鐵灰', 0x6b6f75, 0.75, 0.4),
    flat('red', '紅', 0x7a1f1a, 0.55, 0.45),
    flat('gold', '金', 0xb8913f, 0.9, 0.3),
  ],
  window: [
    flat('white', '白漆', 0xe8e2d6, 0, 0.55),
    { id: 'wood', name: '原木', swatch: '#69402a', wood: [105, 64, 36] },
    { id: 'walnut', name: '深胡桃', swatch: '#46281a', wood: [70, 44, 26] },
    flat('black', '黑', 0x2a2826, 0, 0.5),
    flat('green', '墨綠', 0x3d5a45, 0, 0.55),
    flat('steel', '金屬', 0x8a8f96, 0.8, 0.35),
  ],
  painting: [
    flat('gold', '金框', 0xb8913f, 0.8, 0.35),
    flat('silver', '銀框', 0xc9ccd1, 0.9, 0.3),
    flat('black', '黑框', 0x1e1c1a, 0, 0.4),
    { id: 'wood', name: '木框', swatch: '#46281a', wood: [70, 44, 26] },
  ],
  plant: [
    flat('terracotta', '陶土', 0xa4573a, 0, 0.85),
    flat('white', '白瓷', 0xe8e2d6, 0, 0.35),
    flat('black', '黑瓷', 0x2a2826, 0, 0.35),
    flat('blue', '藍瓷', 0x3d5f8a, 0, 0.35),
    flat('green', '青瓷', 0x7fa08a, 0, 0.35),
  ],
  candle: [
    flat('brass', '黃銅', 0xb08d57, 1, 0.3),
    flat('silver', '銀', 0xd0d3d8, 1, 0.25),
    flat('gold', '金', 0xd4a640, 1, 0.25),
    flat('iron', '鑄鐵', 0x3a3a3c, 0.7, 0.5),
  ],
  rug: [
    { id: 'red', name: '酒紅', swatch: '#8f2322', rug: { field: [143, 35, 34], border: [32, 40, 70], accent: [176, 140, 72] } },
    { id: 'blue', name: '深藍', swatch: '#283e6e', rug: { field: [40, 62, 110], border: [110, 30, 30], accent: [196, 170, 110] } },
    { id: 'green', name: '墨綠', swatch: '#345a3a', rug: { field: [52, 90, 58], border: [60, 40, 30], accent: [176, 150, 90] } },
    { id: 'beige', name: '米色', swatch: '#c4b08c', rug: { field: [196, 176, 140], border: [90, 60, 40], accent: [140, 60, 50] } },
    { id: 'gray', name: '灰', swatch: '#6e6e73', rug: { field: [110, 110, 115], border: [40, 40, 45], accent: [200, 200, 205] } },
  ],
  sofa: tints(['linen', '米色', '#c9bba6'], FABRICS),
  armchair: tints(['linen', '白色', '#d8d4cc'], FABRICS),
  chair: tints(['oak', '原木', '#6a3a28'], DECOR_WOODS),
  nightstand: tints(['oak', '深木', '#3a2a20'], [['light', '淺木', [175, 128, 80]], ['white', '白漆', [225, 220, 210]],
    ['red', '紅漆', [150, 45, 35]], ['blue', '藍漆', [45, 75, 120]]]),
  vase: tints(['white', '白瓷', '#e8e4dc'], [['green', '青瓷', [127, 160, 138]], ['blue', '藍瓷', [61, 95, 138]],
    ['black', '黑瓷', [42, 40, 38]], ['terracotta', '陶土', [164, 87, 58]]]),
  bust: tints(['marble', '大理石', '#e0dcd4'], [['bronze', '銅色', [120, 86, 50]], ['black', '黑石', [52, 52, 55]]]),
  // 第二批現成模型：第一個是模型原本的樣子（床的木頭和床單在同一張貼圖，換色會連床單一起換，所以不給換；老電視、醫藥箱、屏風、相框、放大鏡、烏克麗麗也只有一種）
  grandclock: tints(['oak', '深木', '#4a2a1a'], [['light', '淺木', [175, 128, 80]], ['white', '白漆', [225, 220, 210]], ['black', '黑漆', [38, 32, 28]]]),
  oillamp: tints(['brass', '黃銅', '#b08d57'], [['silver', '銀', [200, 203, 208]], ['copper', '紅銅', [176, 104, 64]], ['iron', '鑄鐵', [58, 58, 60]]]),
  basket: tints(['natural', '原色藤', '#b89060'], [['white', '白色', [225, 218, 200]], ['dark', '深色', [90, 62, 40]], ['black', '黑色', [42, 40, 38]]]),
  suitcase: tints(['green', '墨綠', '#46553e'], [['brown', '咖啡色', [110, 68, 40]], ['black', '黑色', [40, 36, 34]], ['red', '酒紅', [128, 42, 46]], ['blue', '霧藍', [70, 90, 120]]]),
  chalkboard: tints(['oak', '原木', '#8a6440'], DECOR_WOODS),
  stool: tints(['oak', '原木', '#6a4a30'], DECOR_WOODS),
  barrel: tints(['oak', '原木', '#7a5030'], [['walnut', '深胡桃', [70, 44, 26]], ['light', '淺木', [175, 128, 80]], ['black', '黑漆', [38, 32, 28]]]),
  schooldesk: tints(['oak', '原木', '#5c5047'], DECOR_WOODS),
  schoolchair: tints(['navy', '深藍', '#2a3a6a'], [['red', '紅', [150, 45, 35]], ['green', '綠', [62, 96, 72]], ['yellow', '黃', [196, 158, 64]], ['gray', '灰', [110, 110, 115]]]),
  teatable: tints(['oak', '深木', '#503829'], [['light', '淺木', [175, 128, 80]], ['red', '紅漆', [150, 45, 35]], ['black', '黑漆', [38, 32, 28]]]),
  lantern: tints(['oak', '原木', '#6f553e'], [['walnut', '深胡桃', [70, 44, 26]], ['black', '黑漆', [38, 32, 28]], ['red', '紅漆', [150, 45, 35]]]),
  boombox: tints(['gray', '銀灰', '#656565'], [['black', '黑', [40, 40, 42]], ['red', '紅', [160, 40, 40]], ['blue', '藍', [50, 90, 160]], ['white', '白', [225, 222, 215]]]),
  crate: tints(['pine', '松木', '#9a7448'], [['walnut', '深胡桃', [70, 44, 26]], ['white', '白漆', [225, 220, 210]], ['black', '黑漆', [38, 32, 28]], ['green', '軍綠', [76, 90, 60]]]),
};

/** 這個物件目前的外觀風格（沒設定或找不到就是第一個） */
export function skinOf(def: Pick<ObjectDef, 'kind' | 'props'>): SkinDef | undefined {
  const list = SKINS[def.kind];
  return list?.find(s => s.id === def.props?.skin) ?? list?.[0];
}

/** 換外觀風格；選第一個（原本的樣子）時把設定拿掉 */
export function setSkin(def: ObjectDef, id: string | undefined) {
  const list = SKINS[def.kind];
  if (!list) return;
  const p = { ...def.props };
  if (!id || id === list[0].id || !list.some(s => s.id === id)) delete p.skin; else p.skin = id;
  def.props = Object.keys(p).length ? p : undefined;
}

const darker = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
const flatCache = new Map<string, THREE.MeshStandardMaterial>();
const flatMaterial = (m: NonNullable<SkinDef['flat']>) => {
  const key = `${m.color}|${m.metalness}|${m.roughness}`;
  let mat = flatCache.get(key);
  if (!mat) flatCache.set(key, mat = new THREE.MeshStandardMaterial(m));
  return mat;
};

/**
 * 漆面的木頭：換成 MeshPhysicalMaterial 加一層亮光漆（clearcoat，three.js 官方範例 webgl_materials_physical_clearcoat 的做法），
 * 底下的木紋照舊，燈照到時多一道清楚的反光。低畫質不加（省效能）。
 */
function lacquered(mat: THREE.MeshStandardMaterial, skin: SkinDef): THREE.MeshStandardMaterial {
  if (!skin.lacquer || LOW) return mat;
  const coat = new THREE.MeshPhysicalMaterial({
    map: mat.map, bumpMap: mat.bumpMap, bumpScale: mat.bumpScale * 0.08, roughness: 0.5,   // 漆面是平滑的，木頭的凹凸幾乎看不到
    clearcoat: 0.8, clearcoatRoughness: 0.18,
  });
  mat.dispose();
  return coat;
}

/** 上了漆的木頭木紋淡很多（漆蓋住了），原木照舊 */
const grainOf = (skin: SkinDef) => (skin.lacquer ? 0.3 : 1);

/**
 * 木頭的照片材質（Poly Haven 的木皮，CC0）：深色的木頭用胡桃木、其他用橡木，再乘上顏色調成這個外觀的木色；
 * 上漆的外觀是平滑的漆面（顏色換成漆的顏色，只留一點點木頭的凹凸），加亮光漆。照片材質沒載入時用程式畫的木紋。
 * 同一種木色的材質大家共用。
 */
const photoWood = new Map<string, THREE.Material>();
function photoWoodMaterial(skin: SkinDef, base: Rgb): THREE.Material | null {
  const dark = (base[0] + base[1] + base[2]) / 3 < 60;
  const tex = photoTextures(dark ? 'walnut' : 'oak');
  if (!tex) return null;
  const key = `${skin.lacquer ? 'lacquer' : dark ? 'walnut' : 'oak'}|${base.join(',')}`;
  let mat = photoWood.get(key);
  if (mat) return mat;
  if (skin.lacquer) {
    const color = new THREE.Color().setRGB(base[0] / 255, base[1] / 255, base[2] / 255, THREE.SRGBColorSpace);
    const params = { color, normalMap: tex.normalMap, normalScale: new THREE.Vector2(0.15, 0.15), roughness: 0.45 };
    mat = LOW ? new THREE.MeshStandardMaterial(params) : new THREE.MeshPhysicalMaterial({ ...params, clearcoat: 0.8, clearcoatRoughness: 0.18 });
  } else {
    // 乘上「要的木色 ÷ 照片本身的平均木色」（在實際亮度的空間裡算），木紋照舊、顏色換成這個外觀的木色
    const avg = averageColor(tex.map);
    const want = new THREE.Color().setRGB(base[0] / 255, base[1] / 255, base[2] / 255, THREE.SRGBColorSpace);
    const color = new THREE.Color(want.r / avg.r, want.g / avg.g, want.b / avg.b);
    mat = new THREE.MeshStandardMaterial({ map: tex.map, normalMap: tex.normalMap, roughnessMap: tex.roughnessMap, roughness: 1, color });
  }
  mat.userData.shared = true;
  photoWood.set(key, mat);
  return mat;
}

/** 照片貼圖的平均顏色（實際亮度的空間，three.js 材質的顏色就是用這個空間相乘） */
const avgCache = new WeakMap<THREE.Texture, THREE.Color>();
function averageColor(tex: THREE.Texture): THREE.Color {
  let c = avgCache.get(tex);
  if (c) return c;
  const pre = textureAverage(tex);   // 現成素材：製作時算好的（壓縮貼圖讀不到像素）
  if (pre) {
    c = new THREE.Color(Math.max(0.01, pre[0]), Math.max(0.01, pre[1]), Math.max(0.01, pre[2]));
    avgCache.set(tex, c);
    return c;
  }
  if (!isDrawable(tex.image)) return new THREE.Color(0.18, 0.18, 0.18);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 16;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(tex.image, 0, 0, 16, 16);
  const d = g.getImageData(0, 0, 16, 16).data, sum = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += Math.pow(d[i + k] / 255, 2.2);
  const n = d.length / 4;
  c = new THREE.Color(Math.max(0.01, sum[0] / n), Math.max(0.01, sum[1] / n), Math.max(0.01, sum[2] / n));
  avgCache.set(tex, c);
  return c;
}

const woodOf = (skin: SkinDef, seed: number, base = skin.wood!) =>
  photoWoodMaterial(skin, base) ?? lacquered(chestWoodMaterial(seed, { base, grain: grainOf(skin) }), skin);

/** 一般物件的主要材質：木頭用木紋（seed 決定紋路），其他用單色 */
export function skinMaterial(def: ObjectDef, seed: number): THREE.Material {
  const skin = skinOf(def)!;
  return skin.wood ? woodOf(skin, seed) : flatMaterial(skin.flat!);
}

/** 箱子、櫃子的外側和內側材質（內側比較暗） */
export function boxMaterials(def: ObjectDef, seed: number): { outer: THREE.Material; inner: THREE.Material } {
  const skin = skinOf(def)!;
  if (!skin.wood) {
    return { outer: flatMaterial(skin.flat!), inner: chestWoodMaterial(seed + 1, { base: [70, 42, 24] }) };
  }
  return { outer: woodOf(skin, seed), inner: woodOf({ ...skin, lacquer: false }, seed + 1, darker(skin.wood, 0.57)) };
}

/** 門板的材質（直條木紋的兩片門板） */
export function doorMaterial(def: ObjectDef): THREE.Material {
  const skin = skinOf(def)!;
  return skin.wood
    ? photoWoodMaterial(skin, skin.wood) ?? lacquered(panelWoodMaterial(8, skin.wood, 2, true, grainOf(skin)), skin)
    : flatMaterial(skin.flat!);
}

/**
 * 保險箱外殼的材質：烤漆鋼板的照片材質（Poly Haven 的 Blue Metal Plate，CC0，有細小的刮痕和凹凸），
 * 顏色換成這個外觀的顏色；照片材質沒載入時用單色
 */
let paintedMetal: THREE.MeshStandardMaterial | null = null;
export function safeMaterial(def: ObjectDef): THREE.Material {
  const skin = skinOf(def)!, flat = skin.flat!;
  const tex = photoTextures('paintedMetal');
  if (!tex) return flatMaterial(flat);
  paintedMetal ??= Object.assign(new THREE.MeshStandardMaterial({ map: tex.map, normalMap: tex.normalMap, roughnessMap: tex.roughnessMap, roughness: 1, metalness: 0.4 }), { userData: { shared: true } });
  const c = flat.color;
  const mat = tintedMaterial(paintedMetal, [(c >> 16) & 255, (c >> 8) & 255, c & 255], `safe-${skin.id}`, 'all') as THREE.MeshStandardMaterial;
  mat.metalness = flat.metalness;
  return mat;
}

/** 地毯的材質 */
export function rugSkinMaterial(def: ObjectDef): THREE.Material {
  return rugMaterial(skinOf(def)!.rug!);
}
