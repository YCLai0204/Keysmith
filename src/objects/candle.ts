import * as THREE from 'three';
import type { ObjectDef } from '../core/types';
import { skinMaterial } from './skins';

/**
 * 站在地上的燭台（預設黃銅，依外觀風格 props.skin 換成銀、金、鑄鐵），1 支或 3 支蠟燭（props.arms）；props.lit = '0' 時沒點火，只是擺飾。
 * 有 requires（要用打火機點）的燭台一開始沒點火，點著（狀態 open）時由 setCandleLit 把火打開。
 * 火焰是自己發光的形狀 + 一圈光暈，另外有一盞暖色的燈照亮周圍（標記 userData.candle，
 * 由 scene/lighting.ts 的 applyTime 決定哪些燭台的燈要開，太多盞燈內顯會變慢）。
 * 火焰不會晃動：晃動要一直重畫畫面，靜止時就不能維持 0 次/秒。
 */

/** 燭台總高度（到火焰頂端），編輯器的碰撞箱用 */
export const CANDLE_H = 1.36;
const STEM_TOP = 1.02;
const CANDLE_LEN = 0.16;
const CANDLE_R = 0.022;
const ARM_X = 0.2;
/** 燭台的燈亮度 */
export const CANDLE_POWER = 4;
/** 火焰和光暈放在這個名字的群組裡，點火 / 熄滅時整組顯示或藏起來 */
const FIRE = 'candleFire';

const wax = new THREE.MeshStandardMaterial({ color: 0xf2e6cc, roughness: 0.55, emissive: 0x5a3414, emissiveIntensity: 0.25 });
const waxOff = new THREE.MeshStandardMaterial({ color: 0xf2e6cc, roughness: 0.55 });
const wick = new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 1 });
const flameMat = new THREE.MeshBasicMaterial({ color: 0xffc46a, toneMapped: false });
const coreMat = new THREE.MeshBasicMaterial({ color: 0xfff4d8, toneMapped: false });
/** 看不見的點擊範圍：燭台的桿子很細不好點，要玩家點火的燭台外面包一圈 */
const hitMat = new THREE.MeshBasicMaterial({ visible: false });

/** 火焰形狀：下圓上尖的水滴（繞中心軸轉一圈） */
const flameGeo = new THREE.LatheGeometry(
  [[0, 0], [0.008, 0.008], [0.011, 0.02], [0.008, 0.036], [0.003, 0.05], [0, 0.058]].map(([x, y]) => new THREE.Vector2(x, y)), 16);
const coreGeo = new THREE.LatheGeometry(
  [[0, 0], [0.004, 0.006], [0.005, 0.014], [0, 0.026]].map(([x, y]) => new THREE.Vector2(x, y)), 12);

/** 光暈貼圖（中間亮、往外淡掉的圓）和材質，所有燭台共用 */
let glowTexture: THREE.Texture | null = null;
let haloMat: THREE.SpriteMaterial | null = null;
function glow(): THREE.Texture {
  if (glowTexture) return glowTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,200,120,0.9)');
  grad.addColorStop(0.25, 'rgba(255,160,70,0.35)');
  grad.addColorStop(1, 'rgba(255,140,50,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  glowTexture = new THREE.CanvasTexture(c);
  glowTexture.colorSpace = THREE.SRGBColorSpace;
  return glowTexture;
}

/** 一支蠟燭（含燭盤、燭芯，有 fire 的話火焰、光暈放進去），底部在 (x, y) */
function addCandle(g: THREE.Group, brass: THREE.Material, fire: THREE.Group | null, x: number, y: number, tilt: number) {
  const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.03, 0.016, 24), brass);
  pan.position.set(x, y + 0.008, 0);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(CANDLE_R, CANDLE_R * 1.05, CANDLE_LEN, 20), fire ? wax : waxOff);
  body.position.set(x, y + 0.016 + CANDLE_LEN / 2, 0);
  body.castShadow = true;
  body.userData.wax = true;
  const top = y + 0.016 + CANDLE_LEN;
  const w = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.012, 6), wick);
  w.position.set(x, top + 0.006, 0);
  g.add(pan, body, w);
  if (!fire) return top + 0.03;
  const flame = new THREE.Group();
  flame.position.set(x, top + 0.006, 0);
  flame.rotation.z = tilt;         // 每支火焰稍微歪一點點，看起來比較自然
  const outer = new THREE.Mesh(flameGeo, flameMat);
  const core = new THREE.Mesh(coreGeo, coreMat);
  core.position.y = 0.004;
  flame.add(outer, core);
  haloMat ??= new THREE.SpriteMaterial({ map: glow(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false });
  const halo = new THREE.Sprite(haloMat);
  halo.position.set(x, top + 0.035, 0);
  halo.scale.setScalar(0.22);
  halo.raycast = () => {};          // 光暈點不到，點擊、手電筒都穿過去
  fire.add(flame, halo);
  return top + 0.03;
}

export function buildCandle(def: ObjectDef): THREE.Group {
  const g = new THREE.Group();
  const three = def.props?.arms !== '1';
  const ignitable = def.requires != null;
  const brass = skinMaterial(def, 0);
  // 要玩家點的燭台也先做好火焰（藏起來），點火時才不用重建模型
  const fire = ignitable || def.props?.lit !== '0' ? new THREE.Group() : null;
  if (fire) {
    fire.name = FIRE;
    fire.userData.lit = true;
    g.add(fire);
  }
  // 底座：圓盤 + 小圓頂
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.03, 32), brass);
  foot.position.y = 0.015;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.06, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), brass);
  dome.position.y = 0.03;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, STEM_TOP - 0.05, 16), brass);
  stem.position.y = 0.05 + (STEM_TOP - 0.05) / 2;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 20, 12), brass);
  knob.position.y = 0.55;
  for (const m of [foot, dome, stem, knob]) m.castShadow = true;
  g.add(foot, dome, stem, knob);

  let flameY = addCandle(g, brass, fire, 0, STEM_TOP, 0.04);
  if (three) {
    // 左右兩支手臂：橫桿 + 往上彎的短桿
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, ARM_X * 2, 12), brass);
    bar.rotation.z = Math.PI / 2;
    bar.position.y = STEM_TOP - 0.1;
    bar.castShadow = true;
    g.add(bar);
    for (const [side, tilt] of [[-1, -0.07], [1, 0.05]] as const) {
      const up = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.06, 12), brass);
      up.position.set(side * ARM_X, STEM_TOP - 0.07, 0);
      g.add(up);
      flameY = Math.max(flameY, addCandle(g, brass, fire, side * ARM_X, STEM_TOP - 0.04, tilt));
    }
  }

  if (!fire) return g;
  if (ignitable) {
    // 和編輯器的碰撞箱一樣大（editor/layout.ts 的 FOOTPRINT.candle）
    const hit = new THREE.Mesh(new THREE.BoxGeometry(three ? 0.5 : 0.26, CANDLE_H, 0.26), hitMat);
    hit.position.y = CANDLE_H / 2;
    hit.userData.noPlace = true;     // 編輯器貼線索時穿過去
    g.add(hit);
  }
  // 燈放在火焰群組外面：沒點火時亮度 0 但一直都在，點火時畫面不會因為多一盞燈卡一下
  const light = new THREE.PointLight(0xff9a42, 0, 6, 2);
  light.position.set(0, flameY + 0.04, 0.05);
  light.userData.candle = 'light';
  g.add(light);
  if (ignitable) setCandleLit(g, false);
  return g;
}

/** 點火 / 熄滅（只對做好火焰的燭台有用）；回傳畫面是否有變化 */
export function setCandleLit(node: THREE.Object3D, lit: boolean): boolean {
  const fire = node.getObjectByName(FIRE);
  if (!fire || fire.userData.lit === lit) return false;
  fire.userData.lit = lit;
  fire.visible = lit;
  node.traverse(n => {
    if (n.userData.wax) (n as THREE.Mesh).material = lit ? wax : waxOff;
    if (n.userData.candle === 'light') {
      n.userData.lit = lit;
      (n as THREE.PointLight).intensity = lit ? CANDLE_POWER : 0;
    }
  });
  return true;
}
