import * as THREE from 'three';

/** 打火機的大小（公尺，比真的大一點，放在地上才看得到）：站著，寬面朝前 */
export const LIGHTER = { W: 0.05, H: 0.13, D: 0.024 };

const plastic = new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.3 });
const steel = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, metalness: 1, roughness: 0.35 });
const dark = new THREE.MeshStandardMaterial({ color: 0x1e1c1a, roughness: 0.6 });

/** 拋棄式打火機：紅色塑膠身體 + 金屬頭 + 打火輪 + 黑色按壓片；底部貼在地上（y = 0） */
export function buildLighter(): THREE.Group {
  const { W, H, D } = LIGHTER;
  const g = new THREE.Group();
  const bodyH = H * 0.72, headH = H * 0.2;
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, bodyH, D), plastic);
  body.position.y = bodyH / 2;
  const head = new THREE.Mesh(new THREE.BoxGeometry(W * 0.92, headH, D * 0.92), steel);
  head.position.y = bodyH + headH / 2;
  // 打火輪：軸朝前後，用拇指往前滾
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, D * 0.5, 16), steel);
  wheel.rotation.x = Math.PI / 2;
  wheel.position.set(-W * 0.18, H - 0.008, 0);
  const lever = new THREE.Mesh(new THREE.BoxGeometry(W * 0.42, 0.01, D * 0.8), dark);
  lever.position.set(W * 0.22, bodyH + headH + 0.002, 0);
  for (const m of [body, head, wheel, lever]) { m.castShadow = true; g.add(m); }
  return g;
}
