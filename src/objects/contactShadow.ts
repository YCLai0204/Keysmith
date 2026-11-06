import * as THREE from 'three';

/**
 * 接觸陰影：家具底下一塊淡淡的、邊緣模糊的暗影（像真實世界裡物件貼地的地方光線比較少），
 * 讓東西看起來是放在地上的。只是一張半透明的貼圖，比真正的環境光遮蔽（SSAO）省效能很多。
 * 點擊判定會穿過它（不擋滑鼠），量物件大小時也不算它（userData.contactShadow）。
 */

let texture: THREE.CanvasTexture | null = null;
let material: THREE.MeshBasicMaterial | null = null;

/** 中間暗、往外淡出的圓角方形（所有物件共用一張） */
function shadowMaterial(): THREE.MeshBasicMaterial {
  if (material) return material;
  const S = 128, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.filter = `blur(${S * 0.09}px)`;
  g.fillStyle = 'rgba(0, 0, 0, 0.9)';
  const inset = S * 0.15, r = S * 0.12;
  g.beginPath();
  g.roundRect(inset, inset, S - inset * 2, S - inset * 2, r);
  g.fill();
  texture = new THREE.CanvasTexture(c);
  material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, opacity: 0.7, toneMapped: false });
  return material;
}

/** 在物件底下加接觸陰影（大小照物件的範圍，比物件大一點） */
export function addContactShadow(node: THREE.Object3D) {
  const box = new THREE.Box3();
  node.updateWorldMatrix(true, true);
  node.traverse(m => { if ((m as THREE.Mesh).isMesh) box.expandByObject(m, false); });
  if (box.isEmpty()) return;
  const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
  // 貼圖四周各留 15% 的淡出範圍：中間最暗的地方和物件一樣大，模糊的邊從物件底下透出來
  const w = size.x / 0.7 + 0.08, d = size.z / 0.7 + 0.08;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, d), shadowMaterial());
  plane.rotation.x = -Math.PI / 2;
  plane.position.set(center.x, 0.006, center.z);     // 比地毯（0.004）高一點，放在地毯上也看得到
  plane.renderOrder = -1;
  plane.raycast = () => {};
  plane.userData.contactShadow = true;
  plane.userData.noPlace = true;
  node.add(plane);
}
