import * as THREE from 'three';
import { brass } from '../procedural/materials';
import type { ObjectDef } from '../core/types';
import { addBox, addLeg } from '../scene/helpers';
import { bakeModel } from '../scene/models';
import { tintedMaterial } from '../scene/tint';
import { skinMaterial, skinOf } from './skins';

/**
 * 邊桌（Poly Haven 的 Side Table 01，CC0；模型沒載入時用程式畫的）+ 檯燈。燈光亮度跟著時間變化：
 * 燈泡與燈罩標記 userData.lamp，由 scene/lighting.ts 的 applyTime 統一調整。桌子顏色依外觀風格（props.skin）。
 */
/** 邊桌模型調整成程式畫的邊桌的大小：0.7 × 0.5，桌面高 0.72（檯燈放在上面） */
const TABLE = { W: 0.7, D: 0.5, TOP: 0.72 };
let modelTable: THREE.Group | null | undefined;
function tableModel(): THREE.Group | null {
  if (modelTable === undefined) {
    modelTable = bakeModel('side_table_01',
      (size, box) => new THREE.Vector3(TABLE.W / size.x, TABLE.TOP / box.max.y, TABLE.D / size.z),
      (box, s) => new THREE.Vector3(box.getCenter(new THREE.Vector3()).x * s.x, 0, box.getCenter(new THREE.Vector3()).z * s.z));
  }
  return modelTable;
}

export function buildTable(def: ObjectDef): THREE.Group {
  const g = new THREE.Group();
  const tpl = tableModel();
  if (tpl) {
    // Poly Haven 的 Side Table 01（CC0）；外觀風格換木頭的顏色
    const table = tpl.clone(true);
    const skin = skinOf(def);
    if (skin && skin.id !== 'oak') {
      table.traverse(n => {
        const mesh = n as THREE.Mesh;
        if (mesh.isMesh) mesh.material = tintedMaterial(mesh.material as THREE.Material, skin.wood ?? [138, 143, 150], skin.id);
      });
    }
    g.add(table);
    addLamp(g);
    return g;
  }
  const wood = skinMaterial(def, 71);
  addBox(g, wood, 0.7, 0.04, 0.5, 0, 0.7, 0);
  for (const [dx, dz] of [[-0.3, -0.2], [0.3, -0.2], [-0.3, 0.2], [0.3, 0.2]]) addLeg(g, wood, 0.045, 0.026, 0.68, dx, dz);
  // 桌面下的一圈裙板
  addBox(g, wood, 0.56, 0.07, 0.02, 0, 0.645, 0.2, false);
  addBox(g, wood, 0.56, 0.07, 0.02, 0, 0.645, -0.2, false);
  addBox(g, wood, 0.02, 0.07, 0.36, -0.3, 0.645, 0, false);
  addBox(g, wood, 0.02, 0.07, 0.36, 0.3, 0.645, 0, false);
  addLamp(g);
  return g;
}

/** 桌上的檯燈（底座在桌面 0.72 公尺高）；燈泡和燈罩標記 userData.lamp，亮度由 scene/lighting.ts 跟著時間調整 */
function addLamp(g: THREE.Group) {
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.04, 32), brass);
  base.position.set(0, 0.74, 0);
  base.castShadow = true;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.35, 12), brass);
  stem.position.set(0, 0.92, 0);
  const shadeMat = new THREE.MeshStandardMaterial({
    color: 0xf1e3c4, emissive: 0xffc27a, emissiveIntensity: 0, roughness: 0.9, side: THREE.DoubleSide,
  });
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.19, 0.22, 32, 1, true), shadeMat);
  shade.position.set(0, 1.12, 0);
  shade.userData.lamp = 'shade';
  const bulb = new THREE.PointLight(0xffb866, 0, 7, 2);
  bulb.position.set(0, 1.08, 0);
  bulb.userData.lamp = 'light';
  g.add(base, stem, shade, bulb);
}
