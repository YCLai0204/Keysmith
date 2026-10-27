import * as THREE from 'three';

type Mat = THREE.Material | THREE.Material[];

/** 建立一個方塊並加入 parent */
export function addBox(
  parent: THREE.Object3D, mat: Mat,
  w: number, h: number, d: number,
  x: number, y: number, z: number,
  castShadow = true,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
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
