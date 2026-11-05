import * as THREE from 'three';
import type { ObjectDef } from '../core/types';
import { brass } from '../procedural/materials';
import { addBox } from '../scene/helpers';
import { boxMaterials } from './skins';

/** 抽屜的群組名稱：貼在抽屜面板上的線索、放在抽屜裡的東西都跟著它一起拉出來 */
export const DESK_DRAWER = 'deskDrawer';

/** 書桌的寬、高（桌面上緣）、深 */
export const DESK_W = 1.2, DESK_H = 0.76, DESK_D = 0.6;
const TOP = 0.04;
/**
 * 抽屜：在桌面正下方中間；群組原點關著時在 z = DRAWER_Z，打開時往前拉 DRAWER_SLIDE。
 * 放進抽屜的東西用抽屜群組的座標，托盤中心就是群組原點（objects/containers.ts 的 desk）。
 */
export const DRAWER = { W: 0.5, H: 0.13, D: 0.4, T: 0.015, Z: 0.07, SLIDE: 0.4 };
export const DRAWER_Y0 = DESK_H - TOP - DRAWER.H - 0.005;
/**
 * 抽屜裡托盤的上緣：和木箱一樣放在靠近開口的地方。房間的鏡頭幾乎是平視，
 * 放在抽屜底部的話會被抽屜面板擋住、點不到；所以抽屜只放扁平的東西（鑰匙、信封、紙條）。
 */
export const DRAWER_TRAY = DRAWER_Y0 + DRAWER.H - 0.035;

/** 書桌：桌面、四支桌腳、中間一個可以上鎖的抽屜（往前拉開）；顏色依外觀風格（props.skin） */
export function buildDesk(def: ObjectDef): THREE.Group {
  const g = new THREE.Group();
  const { outer: wood, inner } = boxMaterials(def, 141);
  const W = DESK_W, H = DESK_H, D = DESK_D, L = 0.05;

  addBox(g, wood, W, TOP, D, 0, H - TOP / 2, 0);                                     // 桌面
  for (const x of [-W / 2 + L / 2 + 0.02, W / 2 - L / 2 - 0.02]) {
    for (const z of [-D / 2 + L / 2 + 0.02, D / 2 - L / 2 - 0.02]) addBox(g, wood, L, H - TOP, L, x, (H - TOP) / 2, z);
  }
  // 桌面下的框：左右兩塊擋板夾著抽屜，後面一塊背板
  const apronH = DRAWER.H + 0.02, apronY = H - TOP - apronH / 2;
  for (const x of [-DRAWER.W / 2 - 0.02, DRAWER.W / 2 + 0.02]) addBox(g, inner, 0.02, apronH, D - 0.08, x, apronY, 0, false);
  addBox(g, wood, W - 0.14, apronH, 0.02, 0, apronY, -D / 2 + 0.05, false);
  for (const side of [-1, 1]) addBox(g, wood, (W - DRAWER.W) / 2 - 0.1, apronH, 0.02, side * (DRAWER.W / 2 + 0.03 + ((W - DRAWER.W) / 2 - 0.1) / 2), apronY, D / 2 - 0.04, false);

  // 抽屜
  const drawer = new THREE.Group();
  drawer.name = DESK_DRAWER;
  drawer.position.z = DRAWER.Z;
  g.add(drawer);
  const { W: dw, H: dh, D: dd, T } = DRAWER, y0 = DRAWER_Y0;
  addBox(drawer, [inner, inner, inner, wood, inner, inner], dw, T, dd, 0, y0 + T / 2, 0, false);      // 底板
  addBox(drawer, [wood, inner, inner, inner, inner, inner], T, dh, dd, -dw / 2 + T / 2, y0 + dh / 2, 0, false);
  addBox(drawer, [inner, wood, inner, inner, inner, inner], T, dh, dd, dw / 2 - T / 2, y0 + dh / 2, 0, false);
  addBox(drawer, inner, dw, dh, T, 0, y0 + dh / 2, -dd / 2 + T / 2, false);                          // 背板
  // 絨布托盤
  const velvet = new THREE.MeshStandardMaterial({ color: 0x2c3e2a, roughness: 1 });
  addBox(drawer, velvet, dw - 2 * T - 0.002, 0.01, dd - 2 * T - 0.002, 0, DRAWER_TRAY - 0.005, 0, false);
  // 正面的面板比抽屜寬一點、蓋住左右的縫隙（上緣和抽屜一樣高，托盤上的東西才看得到）；黃銅把手和鑰匙孔
  const front = dd / 2 + 0.01;
  addBox(drawer, [wood, wood, wood, wood, wood, inner], dw + 0.03, dh, 0.02, 0, y0 + dh / 2, front);
  addBox(drawer, brass, 0.12, 0.016, 0.016, 0, y0 + dh * 0.62, front + 0.018);
  for (const x of [-0.05, 0.05]) addBox(drawer, brass, 0.012, 0.016, 0.014, x, y0 + dh * 0.62, front + 0.008);
  const keyhole = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.006, 16), new THREE.MeshStandardMaterial({ color: 0x15100b, roughness: 1 }));
  keyhole.rotation.x = Math.PI / 2;
  keyhole.position.set(0, y0 + dh * 0.28, front + 0.012);
  drawer.add(keyhole);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.004, 20), brass);
  plate.rotation.x = Math.PI / 2;
  plate.position.set(0, y0 + dh * 0.28, front + 0.011);
  drawer.add(plate);

  // 放進來的東西掛在抽屜上（registry.ts 的 attachTarget 看這個）
  g.userData.contents = DESK_DRAWER;
  return g;
}

/** 讓抽屜平滑地拉出 / 推回；回傳這一幀是否還在動 */
export function animateDrawer(node: THREE.Object3D, open: boolean): boolean {
  const drawer = node.getObjectByName(DESK_DRAWER);
  if (!drawer) return false;
  const d = DRAWER.Z + (open ? DRAWER.SLIDE : 0) - drawer.position.z;
  if (Math.abs(d) < 1e-4) return false;
  drawer.position.z += d * 0.15;
  return true;
}
