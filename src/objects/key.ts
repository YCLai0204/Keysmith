import * as THREE from 'three';
import { brass } from '../procedural/materials';

/** 黃銅鑰匙：圓環鑰匙柄 + 用 2D 輪廓擠出的鑰匙桿與鑰匙齒；平放在地上 */
export function buildKey(): THREE.Group {
  const blade = new THREE.Shape([
    [0.03, 0.006], [0.2, 0.006], [0.2, -0.03], [0.185, -0.03], [0.185, -0.015],
    [0.17, -0.015], [0.17, -0.025], [0.155, -0.025], [0.155, -0.006], [0.03, -0.006],
  ].map(([x, y]) => new THREE.Vector2(x, y)));
  const bladeGeo = new THREE.ExtrudeGeometry(blade, {
    depth: 0.006, bevelEnabled: true, bevelThickness: 0.001, bevelSize: 0.001, bevelSegments: 1,
  });
  bladeGeo.translate(0, 0, -0.003);

  const shape = new THREE.Group();
  shape.add(
    new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 12, 32), brass),
    new THREE.Mesh(bladeGeo, brass),
  );
  shape.rotation.x = -Math.PI / 2;
  shape.position.x = -0.085;      // 讓鑰匙中心落在原點
  shape.traverse(o => { o.castShadow = true; });

  const g = new THREE.Group();
  g.add(shape);
  return g;
}
