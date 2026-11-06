import * as THREE from 'three';
import { bakeModel } from '../scene/models';

/** 打火機的大小（公尺，比真的大一點，放在地上才看得到）：站著，寬面朝前 */
export const LIGHTER = { W: 0.05, H: 0.13, D: 0.024 };

const plastic = new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.3 });
const steel = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, metalness: 1, roughness: 0.35 });
const dark = new THREE.MeshStandardMaterial({ color: 0x1e1c1a, roughness: 0.6 });

const pickMaterial = new THREE.MeshBasicMaterial({ visible: false });
pickMaterial.userData.shared = true;

let modelLighter: THREE.Group | null | undefined;
/** Poly Haven 的 Vintage Lighter（CC0）放大到 LIGHTER.H 高（真的只有 5 公分，放在地上看不到），底部貼在地上；只做一次 */
function lighterModel(): THREE.Group | null {
  if (modelLighter === undefined) {
    modelLighter = bakeModel('vintage_lighter', size => new THREE.Vector3().setScalar(LIGHTER.H / size.y),
      (box, s) => { const c = box.getCenter(new THREE.Vector3()); return new THREE.Vector3(c.x * s.x, box.min.y * s.y, c.z * s.z); });
    // 蓋子是打開的，本體和蓋子中間有空隙，點那裡會點不到：加一個看不見的盒子當點擊範圍（不會畫出來）
    if (modelLighter) {
      const box = new THREE.Box3().setFromObject(modelLighter);
      const geo = new THREE.BoxGeometry(...box.getSize(new THREE.Vector3()).toArray());
      geo.translate(...box.getCenter(new THREE.Vector3()).toArray());
      geo.userData.shared = true;
      modelLighter.add(new THREE.Mesh(geo, pickMaterial));
    }
  }
  return modelLighter;
}

/** 打火機：Poly Haven 的復古打火機模型（沒載入時用程式畫的拋棄式打火機）；底部貼在地上（y = 0） */
export function buildLighter(): THREE.Group {
  const tpl = lighterModel();
  if (tpl) return tpl.clone(true);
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
