import * as THREE from 'three';
import { trinketLook } from '../core/items';
import type { ObjectDef, TrinketLook } from '../core/types';

/**
 * 小東西：可以撿起來的小道具，樣子有懷錶、硬幣、卡片、齒輪、電池、寶石六種（props.look）。
 * 全部用程式畫，平放在地上（或箱子裡），底部在 y = 0；大小和編輯器的碰撞箱一樣（core/items.ts 的 TRINKETS）。
 * 每種樣子的形狀和材質只做一次，大家共用（userData.shared：編輯器重建物件時不能釋放）。
 */

const shared = <T extends THREE.BufferGeometry | THREE.Material>(x: T): T => {
  x.userData.shared = true;
  return x;
};

const gold = shared(new THREE.MeshStandardMaterial({ color: 0xd2a53c, metalness: 0.8, roughness: 0.3 }));
const darkGold = shared(new THREE.MeshStandardMaterial({ color: 0x8a6a22, metalness: 1, roughness: 0.4 }));
// 硬幣、齒輪放在地上 / 桌上時正上方是天花板的燈，太光滑會反射成一片白：霧一點、顏色深一點
const bronze = shared(new THREE.MeshStandardMaterial({ color: 0x8a4a20, metalness: 0.5, roughness: 0.45 }));
const gearBrass = shared(new THREE.MeshStandardMaterial({ color: 0x9a7228, metalness: 0.55, roughness: 0.42 }));
// 卡片是塑膠的、整面平的：放在邊桌檯燈旁邊時會整片反射燈光變成白色，所以做成霧面
const cardBlue = shared(new THREE.MeshStandardMaterial({ color: 0x2d5f93, roughness: 0.8 }));
const cardStripe = shared(new THREE.MeshStandardMaterial({ color: 0xf1ede3, roughness: 0.85 }));
/** 看不見、只用來點的形狀（齒輪的孔也要點得到） */
const pickOnly = shared(new THREE.MeshBasicMaterial({ visible: false }));
const batteryBody = shared(new THREE.MeshStandardMaterial({ color: 0x1f1f22, metalness: 0.3, roughness: 0.35 }));
const batteryBand = shared(new THREE.MeshStandardMaterial({ color: 0xc8782e, metalness: 0.8, roughness: 0.3 }));
const steel = shared(new THREE.MeshStandardMaterial({ color: 0xc9ccd1, metalness: 1, roughness: 0.25 }));
const ruby = shared(new THREE.MeshStandardMaterial({ color: 0xc0162c, emissive: 0x3a0008, roughness: 0.12, metalness: 0.1, flatShading: true }));

/** 懷錶：蓋子闔起來的圓形錶殼（中間微微隆起、邊上一圈細溝），右邊是錶冠和掛環 */
function watch(): THREE.Object3D[] {
  const profile = [[0, 0], [0.026, 0], [0.028, 0.002], [0.028, 0.008], [0.025, 0.0108], [0.014, 0.0124], [0, 0.0128]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const body = new THREE.Mesh(shared(new THREE.LatheGeometry(profile, 40)), gold);
  const groove = new THREE.Mesh(shared(new THREE.TorusGeometry(0.0279, 0.0006, 6, 48).rotateX(Math.PI / 2).translate(0, 0.006, 0)), darkGold);
  const center = new THREE.Mesh(shared(new THREE.TorusGeometry(0.009, 0.0006, 6, 32).rotateX(Math.PI / 2).translate(0, 0.0127, 0)), darkGold);
  const crown = new THREE.Mesh(shared(new THREE.CylinderGeometry(0.0038, 0.0038, 0.007, 16).rotateZ(Math.PI / 2).translate(0.031, 0.006, 0)), gold);
  const ring = new THREE.Mesh(shared(new THREE.TorusGeometry(0.0072, 0.0015, 8, 24).rotateX(Math.PI / 2).translate(0.0415, 0.0016, 0)), gold);
  return [body, groove, center, crown, ring];
}

/** 硬幣：銅色的圓片，邊上一圈凸起、中間一個圓 */
function coin(): THREE.Object3D[] {
  const face = new THREE.Mesh(shared(new THREE.CylinderGeometry(0.022, 0.022, 0.004, 40).translate(0, 0.002, 0)), bronze);
  const rim = new THREE.Mesh(shared(new THREE.TorusGeometry(0.0205, 0.0008, 6, 40).rotateX(Math.PI / 2).translate(0, 0.004, 0)), bronze);
  const boss = new THREE.Mesh(shared(new THREE.CylinderGeometry(0.008, 0.008, 0.0012, 24).translate(0, 0.0042, 0)), bronze);
  return [face, rim, boss];
}

/** 卡片：藍色的圓角磁卡，上面有金色晶片和一條白色的標籤 */
function card(): THREE.Object3D[] {
  const W = 0.086, D = 0.054, R = 0.004, T = 0.0025;
  const s = new THREE.Shape();
  s.moveTo(-W / 2 + R, -D / 2);
  s.lineTo(W / 2 - R, -D / 2); s.quadraticCurveTo(W / 2, -D / 2, W / 2, -D / 2 + R);
  s.lineTo(W / 2, D / 2 - R); s.quadraticCurveTo(W / 2, D / 2, W / 2 - R, D / 2);
  s.lineTo(-W / 2 + R, D / 2); s.quadraticCurveTo(-W / 2, D / 2, -W / 2, D / 2 - R);
  s.lineTo(-W / 2, -D / 2 + R); s.quadraticCurveTo(-W / 2, -D / 2, -W / 2 + R, -D / 2);
  const body = new THREE.Mesh(shared(new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: false }).rotateX(-Math.PI / 2)), cardBlue);
  const chip = new THREE.Mesh(shared(new THREE.BoxGeometry(0.012, 0.0004, 0.01).translate(-0.024, T + 0.0002, -0.004)), gold);
  const stripe = new THREE.Mesh(shared(new THREE.BoxGeometry(0.05, 0.0003, 0.008).translate(0.01, T + 0.00015, 0.015)), cardStripe);
  return [body, chip, stripe];
}

/** 齒輪：黃銅，12 個齒，中間一個軸孔和四個減重的圓孔 */
function gear(): THREE.Object3D[] {
  const TEETH = 12, OUT = 0.035, ROOT = 0.029;
  const s = new THREE.Shape();
  for (let i = 0; i < TEETH; i++) {
    const a = (i / TEETH) * Math.PI * 2, step = (Math.PI * 2) / TEETH;
    const pts: [number, number][] = [[a, ROOT], [a + step * 0.15, OUT], [a + step * 0.45, OUT], [a + step * 0.6, ROOT]];
    pts.forEach(([t, r], k) => (i === 0 && k === 0 ? s.moveTo(Math.cos(t) * r, Math.sin(t) * r) : s.lineTo(Math.cos(t) * r, Math.sin(t) * r)));
  }
  s.closePath();
  const hole = (x: number, y: number, r: number) => { const p = new THREE.Path(); p.absarc(x, y, r, 0, Math.PI * 2, true); return p; };
  s.holes.push(hole(0, 0, 0.006));
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; s.holes.push(hole(Math.cos(a) * 0.017, Math.sin(a) * 0.017, 0.0055)); }
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.001, bevelSize: 0.0006, bevelSegments: 1, curveSegments: 12 });
  geo.rotateX(-Math.PI / 2).translate(0, 0.001, 0);
  // 點在孔上（例如正中間的軸孔）也算點到齒輪，不會穿過去點到下面的箱子
  const pick = new THREE.Mesh(shared(new THREE.CylinderGeometry(ROOT, ROOT, 0.004, 24).translate(0, 0.004, 0)), pickOnly);
  pick.userData.pickOnly = true;
  return [new THREE.Mesh(shared(geo), gearBrass), pick];
}

/** 電池：躺著的黑色電池，正極那頭是銅色的一圈和一個凸點 */
function battery(): THREE.Object3D[] {
  const R = 0.007, along = (g: THREE.CylinderGeometry, x: number) => shared(g.rotateZ(Math.PI / 2).translate(x, R, 0));
  const body = new THREE.Mesh(along(new THREE.CylinderGeometry(R, R, 0.034, 24), -0.008), batteryBody);
  const band = new THREE.Mesh(along(new THREE.CylinderGeometry(R, R, 0.016, 24), 0.017), batteryBand);
  const nib = new THREE.Mesh(along(new THREE.CylinderGeometry(0.0025, 0.0025, 0.0022, 16), 0.0261), steel);
  const minus = new THREE.Mesh(along(new THREE.CylinderGeometry(R * 0.85, R * 0.85, 0.0006, 24), -0.0252), steel);
  return [body, band, nib, minus];
}

/** 寶石：紅寶石，平的那面朝下放著，上面是一圈斜面收成尖頂（八個切面） */
function gem(): THREE.Object3D[] {
  const crown = new THREE.Mesh(shared(new THREE.CylinderGeometry(0.022, 0.013, 0.006, 8).translate(0, 0.003, 0)), ruby);
  const pavilion = new THREE.Mesh(shared(new THREE.ConeGeometry(0.022, 0.016, 8).translate(0, 0.014, 0)), ruby);
  return [crown, pavilion];
}

const MAKERS: Record<TrinketLook, () => THREE.Object3D[]> = { watch, coin, card, gear, battery, gem };
const cache = new Map<TrinketLook, THREE.Object3D[]>();

export function buildTrinket(def: ObjectDef): THREE.Group {
  const look = trinketLook(def);
  let parts = cache.get(look);
  if (!parts) cache.set(look, (parts = MAKERS[look]()));
  const g = new THREE.Group();
  for (const p of parts) {
    const m = p.clone();
    m.castShadow = true;
    g.add(m);
  }
  return g;
}
