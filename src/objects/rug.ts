import * as THREE from 'three';
import type { ObjectDef } from '../core/types';
import { rugSkinMaterial } from './skins';

export const RUG_W = 3, RUG_D = 2;

/** 平鋪在地上的地毯；其他物件可以放在上面；花色依外觀風格（props.skin） */
export function buildRug(def: ObjectDef): THREE.Group {
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(RUG_W, RUG_D), rugSkinMaterial(def));
  rug.rotation.x = -Math.PI / 2;
  rug.receiveShadow = true;
  const g = new THREE.Group();
  g.add(rug);
  return g;
}
