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

export function applyMetalEnvironment(root: THREE.Object3D, env: THREE.Texture) {
  root.traverse(obj => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const mat = m as THREE.MeshStandardMaterial;
      if (mat.isMeshStandardMaterial && mat.metalness >= 0.5 && !mat.envMap) {
        mat.envMap = env;
        mat.envMapIntensity = 0.8;
        mat.needsUpdate = true;
      }
    }
  });
}
