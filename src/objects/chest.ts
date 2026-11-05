import * as THREE from 'three';
import type { ObjectDef } from '../core/types';
import { brass, ironMaterial } from '../procedural/materials';
import { addBox } from '../scene/helpers';
import { boxMaterials } from './skins';

export const LID_PIVOT = 'lidPivot';
const LID_OPEN_ANGLE = -1.25;

/** 箱內托盤表面的高度；放進箱子的物件 y 座標用這個值 */
export const TRAY_TOP = 0.35;

/** 箱身的寬、高、深（箱口就在這個高度） */
export const CHEST_W = 0.8, CHEST_H = 0.42, CHEST_D = 0.5;

/** 中空木箱：底板 + 四面箱壁 + 可開啟的箱蓋 + 鐵條 + 黃銅鎖扣（線索文字另外用 clue 物件貼上）；顏色依外觀風格（props.skin） */
export function buildChest(def: ObjectDef): THREE.Group {
  const g = new THREE.Group();
  const W = CHEST_W, H = CHEST_H, D = CHEST_D, LH = 0.14, T = 0.03;   // T = 板材厚度
  const { outer: wood, inner } = boxMaterials(def, 3);
  const iron = ironMaterial();

  // BoxGeometry 面的順序：+x, -x, +y, -y, +z, -z；朝向箱內的那一面用較深的內側木色
  addBox(g, [wood, wood, inner, wood, wood, wood], W - 2 * T, T, D - 2 * T, 0, T / 2, 0);  // 底板
  addBox(g, [wood, wood, wood, wood, wood, inner], W, H, T, 0, H / 2, D / 2 - T / 2);                // 前板
  addBox(g, [wood, wood, wood, wood, inner, wood], W, H, T, 0, H / 2, -D / 2 + T / 2);               // 後板
  addBox(g, [inner, wood, wood, wood, wood, wood], T, H, D - 2 * T, -W / 2 + T / 2, H / 2, 0);       // 左板
  addBox(g, [wood, inner, wood, wood, wood, wood], T, H, D - 2 * T, W / 2 - T / 2, H / 2, 0);        // 右板

  // 鐵條只包在外側（前、後、底），不穿過箱內
  for (const x of [-W / 2 + 0.12, W / 2 - 0.12]) {
    addBox(g, iron, 0.05, H + 0.006, 0.006, x, H / 2, D / 2 + 0.003);
    addBox(g, iron, 0.05, H + 0.006, 0.006, x, H / 2, -D / 2 - 0.003);
    addBox(g, iron, 0.05, 0.006, D + 0.012, x, -0.003, 0);
  }
  for (const x of [-W / 2, W / 2]) {
    for (const z of [-D / 2, D / 2]) addBox(g, iron, 0.045, H + 0.004, 0.045, x, H / 2, z);
  }
  addBox(g, brass, 0.1, 0.1, 0.02, 0, H - 0.05, D / 2 + 0.01);

  // 上層絨布托盤：放在靠近箱口的高度，打開時從一般視角就看得到裡面的東西
  const velvet = new THREE.MeshStandardMaterial({ color: 0x6e1420, roughness: 1 });
  addBox(g, velvet, W - 2 * T - 0.004, 0.02, D - 2 * T - 0.004, 0, TRAY_TOP - 0.01, 0, false);

  // 箱蓋以後緣為軸心旋轉
  const lid = new THREE.Group();
  lid.name = LID_PIVOT;
  lid.position.set(0, H, -D / 2);
  g.add(lid);
  addBox(lid, [wood, wood, wood, inner, wood, wood], W + 0.02, LH, D + 0.02, 0, LH / 2, D / 2);
  for (const x of [-W / 2 + 0.12, W / 2 - 0.12]) addBox(lid, iron, 0.05, LH + 0.006, D + 0.032, x, LH / 2, D / 2);
  addBox(lid, brass, 0.06, 0.08, 0.02, 0, 0, D + 0.02);
  return g;
}

/** 每一幀呼叫，讓箱蓋平滑地開 / 關；回傳這一幀是否還在動 */
export function animateLid(chest: THREE.Object3D, open: boolean): boolean {
  const lid = chest.getObjectByName(LID_PIVOT);
  if (!lid) return false;
  const d = (open ? LID_OPEN_ANGLE : 0) - lid.rotation.x;
  if (Math.abs(d) < 1e-4) return false;
  lid.rotation.x += d * 0.12;
  return true;
}
