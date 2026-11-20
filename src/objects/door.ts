import * as THREE from 'three';
import type { ObjectDef } from '../core/types';
import { brass, paintedWhite } from '../procedural/materials';
import { addBox, addPanel } from '../scene/helpers';
import { doorMaterial } from './skins';

export const DOOR_LEAF = 'doorLeaf';
const OPEN_ANGLE = -1.3;
export const DOOR_W = 0.95, DOOR_H = 2.1;
const W = DOOR_W, H = DOOR_H, T = 0.05;

/** 門：門框 + 以左側鉸鏈旋轉的門板；門後是暗色通道。門面朝 +z；門板顏色依外觀風格（props.skin） */
export function buildDoor(def: ObjectDef): THREE.Group {
  const g = new THREE.Group();

  // 門口的暗色通道要在後牆的護牆板（前緣在門的位置往前約 1 公分的地方）和白色橫條前面，
  // 不然門打開後護牆板、橫條會從門口橫穿過去；門關著時門板（前緣 +2.5 公分）還是在它前面
  const passage = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ color: 0x0b0b0d }));
  passage.position.set(0, H / 2, 0.015);
  g.add(passage);

  addBox(g, paintedWhite, 0.07, H + 0.1, 0.08, -W / 2 - 0.035, (H + 0.1) / 2, 0);
  addBox(g, paintedWhite, 0.07, H + 0.1, 0.08, W / 2 + 0.035, (H + 0.1) / 2, 0);
  addBox(g, paintedWhite, W + 0.14, 0.07, 0.08, 0, H + 0.065, 0);

  const hinge = new THREE.Group();
  hinge.name = DOOR_LEAF;
  hinge.position.set(-W / 2, 0, 0);
  g.add(hinge);
  const leaf = doorMaterial(def);
  addBox(hinge, leaf, W, H, T, W / 2, H / 2, 0);
  // 經典的四片鑲板門：兩面都有，上下各兩片（上面的短一點）
  const pw = (W - 0.2 - 0.08) / 2, rows: [number, number][] = [[0.8, H - 0.12 - 0.4], [0.8, 0.22 + 0.4]];
  for (const side of [1, -1]) {
    const face = new THREE.Group();
    face.position.set(W / 2, 0, side * T / 2);
    if (side < 0) face.rotation.y = Math.PI;
    hinge.add(face);
    for (const [ph, cy] of rows) for (const cx of [-(pw / 2 + 0.04), pw / 2 + 0.04]) addPanel(face, leaf, pw, ph, cx, cy, 0);
  }
  for (const z of [T / 2 + 0.03, -T / 2 - 0.03]) {
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 24, 16), brass);
    knob.position.set(W - 0.09, 1, z);
    knob.castShadow = true;
    hinge.add(knob);
  }
  return g;
}

/** 每一幀呼叫，讓門板平滑地開 / 關；回傳這一幀是否還在動 */
export function animateDoor(door: THREE.Object3D, open: boolean): boolean {
  const leaf = door.getObjectByName(DOOR_LEAF);
  if (!leaf) return false;
  const d = (open ? OPEN_ANGLE : 0) - leaf.rotation.y;
  if (Math.abs(d) < 1e-4) return false;
  leaf.rotation.y += d * 0.08;
  return true;
}
