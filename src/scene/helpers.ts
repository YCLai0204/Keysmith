import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

type Mat = THREE.Material | THREE.Material[];

/** 方塊邊角的圓角最大幾公尺；比這個薄的方塊（紙、鐵條）維持直角 */
const BEVEL = 0.01, BEVEL_MIN_SIZE = 0.012;

/**
 * 方塊的形狀：夠厚的方塊把邊角削成小斜角（three.js 官方範例的 RoundedBoxGeometry，分 1 段 = 一道斜面），
 * 邊緣會反光，看起來像真的木板、鐵板，不像積木。太薄的東西不削，省三角形。
 */
export function boxGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  const min = Math.min(w, h, d);
  return min < BEVEL_MIN_SIZE ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 1, Math.min(BEVEL, min * 0.25));
}

/** 建立一個方塊並加入 parent */
export function addBox(
  parent: THREE.Object3D, mat: Mat,
  w: number, h: number, d: number,
  x: number, y: number, z: number,
  castShadow = true,
): THREE.Mesh {
  const m = new THREE.Mesh(boxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/**
 * 桌腳：上粗下細的方柱（四角錐台，轉 45° 讓面朝前後左右），底部在 y = 0、頂端在 y = h。
 * 比直直的方塊看起來細緻，像木工車出來的桌腳。
 */
export function addLeg(parent: THREE.Object3D, mat: Mat, top: number, bottom: number, h: number, x: number, z: number): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(top * Math.SQRT1_2, bottom * Math.SQRT1_2, h, 4, 1);
  geo.rotateY(Math.PI / 4);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, h / 2, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** 門板、櫃門上的鑲板：一圈凸起的框（四根木條），中間的板子比框低一點；面朝 +z，貼在 z 的位置 */
export function addPanel(parent: THREE.Object3D, mat: Mat, w: number, h: number, x: number, y: number, z: number, frame = 0.035) {
  const t = 0.01;
  addBox(parent, mat, w, frame, t, x, y + h / 2 - frame / 2, z + t / 2, false);
  addBox(parent, mat, w, frame, t, x, y - h / 2 + frame / 2, z + t / 2, false);
  addBox(parent, mat, frame, h - frame * 2, t, x - w / 2 + frame / 2, y, z + t / 2, false);
  addBox(parent, mat, frame, h - frame * 2, t, x + w / 2 - frame / 2, y, z + t / 2, false);
  addBox(parent, mat, w - frame * 2, h - frame * 2, t * 0.4, x, y, z + t * 0.2, false);
}

/** 建立一個平面並加入 parent（牆、地板、天花板） */
export function addPlane(
  parent: THREE.Object3D, mat: Mat,
  w: number, h: number, pos: THREE.Vector3,
  rotY = 0, rotX = 0, castShadow = false,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.copy(pos);
  m.rotation.set(rotX, rotY, 0);
  m.receiveShadow = true;
  m.castShadow = castShadow;
  parent.add(m);
  return m;
}
