import * as THREE from 'three';

/**
 * 釋放 3D 模型佔用的顯示卡記憶體（形狀、材質、貼圖）。
 * 編輯器會一直重建房間與物件，不釋放的話記憶體會越用越多。
 * 金屬反光環境（envMap）、現成模型的形狀和材質是共用的，不能釋放。
 */
export function disposeTree(root: THREE.Object3D) {
  root.traverse(n => {
    const mesh = n as THREE.Mesh;
    if (!mesh.isMesh) return;
    // 現成模型（scene/models.ts）的形狀和材質是大家共用的，不能釋放
    if (!mesh.geometry.userData.shared) mesh.geometry.dispose();
    for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (mat.userData.shared) continue;
      for (const [key, value] of Object.entries(mat)) {
        if (value instanceof THREE.Texture && key !== 'envMap' && !value.userData.shared) value.dispose();
      }
      mat.dispose();
    }
  });
}
