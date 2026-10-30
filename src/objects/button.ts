import * as THREE from 'three';
import type { ObjectDef } from '../core/types';
import { brass } from '../procedural/materials';

/** 按鈕的顏色 */
export const BUTTON_COLORS: Record<string, { name: string; hex: number }> = {
  red: { name: '紅', hex: 0xc0392b },
  green: { name: '綠', hex: 0x2e9e5b },
  blue: { name: '藍', hex: 0x2f6fc2 },
  yellow: { name: '黃', hex: 0xe5b52b },
  white: { name: '白', hex: 0xece6d8 },
  black: { name: '黑', hex: 0x222020 },
};

/** 底板大小（模型座標）：掛在牆上，正面朝 +z；整顆再放大 SCALE 倍，從遠處和手機上才好按 */
export const BUTTON_PLATE = { W: 0.16, H: 0.2, D: 0.02 };
export const BUTTON_SCALE = 1.4;
/** 按下去時鈕往牆裡退多少、多久彈回來（毫秒） */
const PRESS_DEPTH = 0.012, PRESS_MS = 260;
const CAP = 'buttonCap';

/** 黃銅底板 + 彩色圓鈕；props.label 寫在圓鈕上方（例如數字、符號） */
export function buildButton(def: ObjectDef): THREE.Group {
  const { W, H, D } = BUTTON_PLATE;
  const g = new THREE.Group();
  g.scale.setScalar(BUTTON_SCALE);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), brass);
  plate.position.z = D / 2;
  plate.castShadow = true;
  g.add(plate);

  const label = def.props?.label;
  if (label) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 96;
    const x = c.getContext('2d')!;
    x.fillStyle = '#2a1e12';
    x.font = 'bold 72px Georgia, "Noto Serif TC", "Microsoft JhengHei", serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(label, 128, 52, 240);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const text = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.9, W * 0.9 * 96 / 256), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.6 }));
    text.position.set(0, H / 2 - 0.035, D + 0.001);
    g.add(text);
  }

  const color = BUTTON_COLORS[def.props?.color ?? 'red'] ?? BUTTON_COLORS.red;
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.012, 32), new THREE.MeshStandardMaterial({ color: 0x2b2522, roughness: 0.6 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, -0.02, D + 0.006);
  const cap = new THREE.Group();
  cap.name = CAP;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.04, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: color.hex, roughness: 0.35 }));
  dome.rotation.x = Math.PI / 2;      // 圓頂朝向房間
  dome.scale.set(1, 0.55, 1);
  dome.castShadow = true;
  cap.add(dome);
  cap.position.set(0, -0.02, D + 0.012);
  cap.userData.restZ = cap.position.z;
  g.add(ring, cap);
  const root = new THREE.Group();
  root.add(g);
  return root;
}

/** 玩家按下按鈕：記下時間，之後由 animateButtonPress 播放按下去再彈回來的動畫 */
export function pressButton(node: THREE.Object3D) {
  node.userData.pressedAt = performance.now();
}

/** 播放按鈕動畫；回傳畫面是否有變化（還在動就要重畫） */
export function animateButtonPress(node: THREE.Object3D, now = performance.now()): boolean {
  const at = node.userData.pressedAt as number | undefined;
  if (at === undefined) return false;
  const cap = node.getObjectByName(CAP);
  if (!cap) return false;
  const t = (now - at) / PRESS_MS;
  if (t >= 1) {
    cap.position.z = cap.userData.restZ as number;
    delete node.userData.pressedAt;
    return true;
  }
  // 很快按下去，再慢慢彈回來
  const depth = t < 0.25 ? t / 0.25 : 1 - (t - 0.25) / 0.75;
  cap.position.z = (cap.userData.restZ as number) - PRESS_DEPTH * depth;
  return true;
}
