import * as THREE from 'three';
import type { ObjectDef, ObjectKind } from '../core/types';
import { chestWoodMaterial, panelWoodMaterial } from '../procedural/materials';

/**
 * 物件的外觀風格（皮膚第一版）：木箱、櫃子、保險箱、門可以一鍵換顏色和材質，存在 props.skin。
 * 木頭類用同一套木紋貼圖換底色（漆過的木頭還看得到紋路），金屬類換顏色和反光。
 * 沒有設定 = 第一個（原本的樣子）。
 */

type Rgb = [number, number, number];
export interface SkinDef {
  id: string;
  name: string;
  /** 編輯器色塊的顏色 */
  swatch: string;
  /** 木頭的底色；沒有就是金屬（用 metal） */
  wood?: Rgb;
  metal?: { color: number; metalness: number; roughness: number };
}

const WOODS: SkinDef[] = [
  { id: 'oak', name: '原木', swatch: '#7a4a28', wood: [122, 74, 40] },
  { id: 'walnut', name: '深胡桃', swatch: '#46281a', wood: [70, 44, 26] },
  { id: 'light', name: '淺木', swatch: '#b08050', wood: [175, 128, 80] },
  { id: 'red', name: '紅漆', swatch: '#922c22', wood: [150, 45, 35] },
  { id: 'blue', name: '藍漆', swatch: '#2d4b78', wood: [45, 75, 120] },
  { id: 'black', name: '黑漆', swatch: '#26201c', wood: [38, 32, 28] },
  { id: 'steel', name: '金屬', swatch: '#8a8f96', metal: { color: 0x8a8f96, metalness: 0.8, roughness: 0.35 } },
];

export const SKINS: Partial<Record<ObjectKind, SkinDef[]>> = {
  chest: WOODS,
  cabinet: WOODS,
  door: [
    { id: 'wood', name: '原木', swatch: '#69402a', wood: [105, 64, 36] },
    { id: 'walnut', name: '深胡桃', swatch: '#46281a', wood: [70, 44, 26] },
    { id: 'white', name: '白漆', swatch: '#e1dcd2', wood: [225, 220, 210] },
    { id: 'red', name: '紅漆', swatch: '#922c22', wood: [150, 45, 35] },
    { id: 'blue', name: '藍漆', swatch: '#2d4b78', wood: [45, 75, 120] },
    { id: 'black', name: '黑漆', swatch: '#26201c', wood: [38, 32, 28] },
  ],
  safe: [
    { id: 'green', name: '墨綠', swatch: '#2c3a33', metal: { color: 0x2c3a33, metalness: 0.6, roughness: 0.45 } },
    { id: 'black', name: '黑', swatch: '#1c1c1e', metal: { color: 0x1c1c1e, metalness: 0.6, roughness: 0.4 } },
    { id: 'gray', name: '鐵灰', swatch: '#6b6f75', metal: { color: 0x6b6f75, metalness: 0.75, roughness: 0.4 } },
    { id: 'red', name: '紅', swatch: '#7a1f1a', metal: { color: 0x7a1f1a, metalness: 0.55, roughness: 0.45 } },
    { id: 'gold', name: '金', swatch: '#b8913f', metal: { color: 0xb8913f, metalness: 0.9, roughness: 0.3 } },
  ],
};

/** 這個物件目前的外觀風格（沒設定或找不到就是第一個） */
export function skinOf(def: Pick<ObjectDef, 'kind' | 'props'>): SkinDef | undefined {
  const list = SKINS[def.kind];
  return list?.find(s => s.id === def.props?.skin) ?? list?.[0];
}

const darker = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
const metalCache = new Map<string, THREE.MeshStandardMaterial>();
const metalMaterial = (m: NonNullable<SkinDef['metal']>) => {
  const key = `${m.color}|${m.metalness}|${m.roughness}`;
  let mat = metalCache.get(key);
  if (!mat) metalCache.set(key, mat = new THREE.MeshStandardMaterial(m));
  return mat;
};

/** 箱子、櫃子的外側和內側材質（內側比較暗） */
export function boxMaterials(def: ObjectDef, seed: number): { outer: THREE.Material; inner: THREE.Material } {
  const skin = skinOf(def)!;
  if (skin.metal) {
    return { outer: metalMaterial(skin.metal), inner: chestWoodMaterial(seed + 1, { base: [70, 42, 24] }) };
  }
  return { outer: chestWoodMaterial(seed, { base: skin.wood }), inner: chestWoodMaterial(seed + 1, { base: darker(skin.wood!, 0.57) }) };
}

/** 門板的材質（直條木紋的兩片門板） */
export function doorMaterial(def: ObjectDef): THREE.Material {
  const skin = skinOf(def)!;
  return skin.metal ? metalMaterial(skin.metal) : panelWoodMaterial(8, skin.wood!, 2, true);
}

/** 保險箱外殼的材質 */
export function safeMaterial(def: ObjectDef): THREE.Material {
  return metalMaterial(skinOf(def)!.metal!);
}
