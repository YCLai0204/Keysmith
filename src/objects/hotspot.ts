import * as THREE from 'three';
import type { ObjectDef } from '../core/types';
import { brass } from '../procedural/materials';

/**
 * 暗格：和線索文字一樣貼在任何表面上（+z 是表面朝外的方向），玩家點開後拿到裡面的東西。
 * 外觀（props.look）：panel = 看得出縫的小木板（打開時往外翻開）、button = 小按鈕（按下去）、
 * hidden = 看不出來（只有編輯器會顯示虛線框；打開後才露出翻開的木板和裡面的洞）。
 */

export const DEFAULT_HOTSPOT_SIZE = 0.14;
export const HOTSPOT_LOOKS: Record<string, string> = { panel: '小木板', button: '小按鈕', hidden: '看不出來' };

/** 翻開的木板 / 按下去的按鈕，名字用來在動畫裡找到它 */
const LID = 'hotspotLid';
const HOLE = 'hotspotHole';
const LID_OPEN = -1.9;

const wood = new THREE.MeshStandardMaterial({ color: 0x6e4a2c, roughness: 0.75 });
const seam = new THREE.MeshStandardMaterial({ color: 0x1a120c, roughness: 1 });
const hole = new THREE.MeshStandardMaterial({ color: 0x0c0907, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
/** 看不出來的暗格：遊戲裡完全透明但點得到；編輯器打開 setHotspotGhost 顯示成半透明的框 */
const ghost = new THREE.MeshBasicMaterial({ color: 0x9fd99a, transparent: true, opacity: 0.35, depthWrite: false, visible: false });

/** 編輯器裡把「看不出來」的暗格顯示出來，方便擺放（遊戲裡不顯示） */
export function setHotspotGhost(show: boolean) {
  ghost.visible = show;
}

/**
 * 「看不出來」的暗格在放大鏡裡的亮框：平常不畫，只有畫放大鏡的鏡片時打開（player/magnifier.ts），
 * 拿放大鏡仔細找就看得出那裡有一塊；打開後就不再顯示。顏色亮一點（超過 1），調整亮度後還是發光的金色
 */
const lensGlow = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false, visible: false });
lensGlow.color.setRGB(1.6, 0.85, 0.12);
const lensFill = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.18, depthWrite: false, visible: false });
lensFill.color.setRGB(1.6, 0.85, 0.12);
const HINT = 'hotspotLensHint';

export function setHotspotLensHint(show: boolean) {
  lensGlow.visible = lensFill.visible = show;
}

export function buildHotspot(def: ObjectDef): THREE.Group {
  const s = Number(def.props?.size) || DEFAULT_HOTSPOT_SIZE;
  const look = def.props?.look ?? 'panel';
  const g = new THREE.Group();

  // 打開後露出的洞（關著時藏起來）
  const back = new THREE.Mesh(new THREE.PlaneGeometry(s * 0.92, s * 0.92), hole);
  back.name = HOLE;
  back.visible = false;
  g.add(back);

  if (look === 'button') {
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.22, s * 0.25, 0.014, 24), brass);
    btn.rotation.x = Math.PI / 2;           // 圓柱的軸轉成朝外
    btn.position.z = 0.007;
    btn.name = LID;
    btn.castShadow = true;
    const ring = new THREE.Mesh(new THREE.RingGeometry(s * 0.25, s * 0.3, 24), seam);
    ring.position.z = 0.0005;
    g.add(btn, ring);
    back.scale.setScalar(0.45);             // 按鈕旁邊不需要大洞，只露出按鈕底下一小圈
    return g;
  }

  // 木板（或看不見的板）：鉸鏈在左邊，打開時往外翻
  const pivot = new THREE.Group();
  pivot.name = LID;
  pivot.position.set(-s / 2, 0, 0);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(s, s, 0.008), look === 'hidden' ? ghost : wood);
  plate.position.set(s / 2, 0, 0.004);
  plate.castShadow = look !== 'hidden';
  pivot.add(plate);
  if (look === 'hidden') {
    // 放大鏡裡才看得到的亮框（四條邊）和淡淡的底色
    const hint = new THREE.Group();
    hint.name = HINT;
    const t = s * 0.07;
    for (const [w, h, x, y] of [[s, t, 0, (s - t) / 2], [s, t, 0, -(s - t) / 2], [t, s, (s - t) / 2, 0], [t, s, -(s - t) / 2, 0]]) {
      const edge = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lensGlow);
      edge.position.set(x, y, 0.0015);
      hint.add(edge);
    }
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(s, s), lensFill);
    fill.position.z = 0.001;
    hint.add(fill);
    g.add(hint);
  }
  if (look === 'panel') {
    // 四周的縫 + 一個小把手
    const t = 0.004;
    for (const [w, h, x, y] of [[s + t * 2, t, 0, s / 2 + t / 2], [s + t * 2, t, 0, -s / 2 - t / 2], [t, s, s / 2 + t / 2, 0], [t, s, -s / 2 - t / 2, 0]]) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(w, h), seam);
      line.position.set(x, y, 0.0006);
      g.add(line);
    }
    const knob = new THREE.Mesh(new THREE.SphereGeometry(s * 0.06, 12, 8), brass);
    knob.position.set(s * 0.85, 0, 0.01);
    pivot.add(knob);
  }
  g.add(pivot);
  return g;
}

/** 依狀態打開 / 關上（open = 被點開了）；動畫進行中回傳 true */
export function animateHotspot(node: THREE.Object3D, open: boolean): boolean {
  const lid = node.getObjectByName(LID);
  const back = node.getObjectByName(HOLE);
  if (!lid || !back) return false;
  let changed = false;
  if (back.visible !== open) { back.visible = open; changed = true; }
  const isButton = lid.type === 'Mesh';
  if (isButton) {
    const z = open ? 0.002 : 0.007;
    if (Math.abs(lid.position.z - z) > 1e-5) { lid.position.z = z; changed = true; }
    return changed;
  }
  // 看不出來的暗格：打開後木板變成真的木頭，放大鏡的亮框也不用了
  const plate = lid.children[0] as THREE.Mesh;
  if (open && plate.material === ghost) { plate.material = wood; plate.castShadow = true; changed = true; }
  const hint = node.getObjectByName(HINT);
  if (hint && hint.visible === open) { hint.visible = !open; changed = true; }
  const d = (open ? LID_OPEN : 0) - lid.rotation.y;
  if (Math.abs(d) < 1e-4) return changed;
  lid.rotation.y += d * 0.15;
  return true;
}
