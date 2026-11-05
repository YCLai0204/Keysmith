import * as THREE from 'three';
import type { ObjectDef } from '../core/types';
import { brass, paintedWhite } from '../procedural/materials';
import { addBox } from '../scene/helpers';
import { doorMaterial } from './skins';

export const DOOR_LEAF = 'doorLeaf';
const OPEN_ANGLE = -1.3;
export const DOOR_W = 0.95, DOOR_H = 2.1;
const W = DOOR_W, H = DOOR_H, T = 0.05;

/** 門：門框 + 以左側鉸鏈旋轉的門板；門後是暗色通道。門面朝 +z；門板顏色依外觀風格（props.skin） */
export function buildDoor(def: ObjectDef): THREE.Group {
  const g = new THREE.Group();

  const passage = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ color: 0x0b0b0d }));
  passage.position.set(0, H / 2, -0.02);
  g.add(passage);

  addBox(g, paintedWhite, 0.07, H + 0.1, 0.08, -W / 2 - 0.035, (H + 0.1) / 2, 0);
  addBox(g, paintedWhite, 0.07, H + 0.1, 0.08, W / 2 + 0.035, (H + 0.1) / 2, 0);
  addBox(g, paintedWhite, W + 0.14, 0.07, 0.08, 0, H + 0.065, 0);

  const hinge = new THREE.Group();
  hinge.name = DOOR_LEAF;
  hinge.position.set(-W / 2, 0, 0);
  g.add(hinge);
  addBox(hinge, doorMaterial(def), W, H, T, W / 2, H / 2, 0);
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
