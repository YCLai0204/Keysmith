import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * 金屬材質需要「周圍環境」才能反射出光澤，否則會變成黑色。
 * 這裡用程式產生一個簡單的室內反射環境，只套用在金屬材質上（不影響其他物件的亮度）。
 */
export function createMetalEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  pmrem.dispose();
  return env;
}

const METAL_REFLECTION = 0.8;
/**
 * 現成模型的材質常常是「木頭和金屬畫在同一張貼圖上」（金屬度貼圖分出哪裡是金屬），
 * 整個材質都算金屬的話木頭會被反光照得發白，所以反光弱一點
 */
const MIXED_REFLECTION = 0.3;
const baseOf = (mat: THREE.MeshStandardMaterial) => (mat.metalnessMap ? MIXED_REFLECTION : METAL_REFLECTION);

/**
 * 調整金屬反光的強度（1 = 正常）。停電的房間要調暗，不然金屬會在黑暗中自己發亮。
 * 材質是各房間共用的，所以每次換房間、進出 3D 檢視時都要重新設定。
 */
export function setMetalReflection(root: THREE.Object3D, factor: number) {
  root.traverse(obj => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const mat = m as THREE.MeshStandardMaterial;
      if (mat.isMeshStandardMaterial && mat.envMap) mat.envMapIntensity = baseOf(mat) * factor;
    }
  });
}

export function applyMetalEnvironment(root: THREE.Object3D, env: THREE.Texture) {
  root.traverse(obj => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const mat = m as THREE.MeshStandardMaterial;
      if (mat.isMeshStandardMaterial && mat.metalness >= 0.5 && !mat.envMap) {
        mat.envMap = env;
        mat.envMapIntensity = baseOf(mat);
        mat.needsUpdate = true;
      }
    }
  });
}
