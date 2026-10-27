import * as THREE from 'three';
import { addBox } from '../scene/helpers';

const paper = new THREE.MeshStandardMaterial({ color: 0xefe6d2, roughness: 0.9 });
const wax = new THREE.MeshStandardMaterial({ color: 0x8a1c1c, roughness: 0.4 });

/** 平放在地上、蓋著紅色封蠟的信封 */
export function buildLetter(): THREE.Group {
  const g = new THREE.Group();
  addBox(g, paper, 0.42, 0.006, 0.28, 0, 0.003, 0);
  const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.006, 24), wax);
  seal.position.y = 0.009;
  seal.castShadow = true;
  g.add(seal);
  return g;
}
