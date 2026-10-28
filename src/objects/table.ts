import * as THREE from 'three';
import { brass, chestWoodMaterial } from '../procedural/materials';
import { addBox } from '../scene/helpers';

/**
 * 邊桌 + 檯燈。燈光亮度跟著時間變化：
 * 燈泡與燈罩標記 userData.lamp，由 scene/lighting.ts 的 applyTime 統一調整。
 */
export function buildTable(): THREE.Group {
  const g = new THREE.Group();
  const wood = chestWoodMaterial(71);
  addBox(g, wood, 0.7, 0.04, 0.5, 0, 0.7, 0);
  for (const [dx, dz] of [[-0.3, -0.2], [0.3, -0.2], [-0.3, 0.2], [0.3, 0.2]]) {
    addBox(g, wood, 0.04, 0.68, 0.04, dx, 0.34, dz);
  }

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
  return g;
}
