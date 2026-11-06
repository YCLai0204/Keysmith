import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ObjectDef } from '../core/types';
import { brass } from '../procedural/materials';
import { rng } from '../procedural/random';
import { addBox, addPanel, boxGeometry } from '../scene/helpers';
import { loadImageTexture } from '../scene/imageTexture';
import { bakeMesh, bakeModel, modelTemplate } from '../scene/models';
import { tintedMaterial } from '../scene/tint';
import { CABINET, SAFE } from './containers';
import { boxMaterials, safeMaterial, skinMaterial, skinOf } from './skins';

/** 保險箱和櫃子的門（鉸鏈在左邊）；貼在門上的線索會跟著門動 */
export const SAFE_DOOR = 'safeDoor';
const DOOR_OPEN = -1.65;

const safeInside = new THREE.MeshStandardMaterial({ color: 0x5a1a20, roughness: 1 });

/** 中空的盒子（底、頂、左右、背），正面開口，門以左側為軸 */
function hollowBox(g: THREE.Group, mat: THREE.Material, inner: THREE.Material, W: number, H: number, D: number, T: number, y0 = 0) {
  addBox(g, [mat, mat, inner, mat, mat, mat], W, T, D, 0, y0 + T / 2, 0);                  // 底
  addBox(g, [mat, mat, mat, inner, mat, mat], W, T, D, 0, y0 + H - T / 2, 0);              // 頂
  addBox(g, [inner, mat, mat, mat, mat, mat], T, H - 2 * T, D, -W / 2 + T / 2, y0 + H / 2, 0); // 左
  addBox(g, [mat, inner, mat, mat, mat, mat], T, H - 2 * T, D, W / 2 - T / 2, y0 + H / 2, 0);  // 右
  addBox(g, [mat, mat, mat, mat, inner, mat], W - 2 * T, H - 2 * T, T, 0, y0 + H / 2, -D / 2 + T / 2); // 背
}

function hingedDoor(g: THREE.Group, mat: THREE.Material | THREE.Material[], W: number, H: number, D: number, y0: number) {
  const door = new THREE.Group();
  door.name = SAFE_DOOR;
  door.position.set(-W / 2, y0, D / 2);
  g.add(door);
  addBox(door, mat, W, H, 0.04, W / 2, H / 2, 0.02);
  return door;
}

/** 保險箱：鐵殼（預設墨綠，依外觀風格 props.skin 換色）、黃銅轉盤與把手，門往前打開 */
export function buildSafe(def: ObjectDef): THREE.Group {
  const g = new THREE.Group();
  const { W, H, D, T } = SAFE;
  const shell = safeMaterial(def);
  hollowBox(g, shell, safeInside, W, H, D, T);
  const door = hingedDoor(g, shell, W, H, D, 0);
  // 左邊的兩個鉸鏈（固定在箱體上，不跟著門轉）
  for (const y of [H * 0.2, H * 0.8]) {
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.09, 16), brass);
    pin.position.set(-W / 2 + 0.014, y, D / 2 + 0.02);
    pin.castShadow = true;
    g.add(pin);
  }
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.025, 32), brass);
  dial.rotation.x = Math.PI / 2;
  dial.position.set(W * 0.55, H * 0.58, 0.055);
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.03, 16), brass);
  knob.rotation.x = Math.PI / 2;
  knob.position.set(W * 0.55, H * 0.58, 0.08);
  door.add(dial, knob);
  addBox(door, brass, 0.025, 0.16, 0.03, W * 0.85, H * 0.4, 0.055);
  return g;
}

/** 木櫃：中間一層隔板，單扇門往前打開；顏色依外觀風格（props.skin） */
export function buildCabinet(def: ObjectDef): THREE.Group {
  const g = new THREE.Group();
  const { W, H, D, T, SHELF } = CABINET;
  const { outer: wood, inner } = boxMaterials(def, 91);
  addBox(g, wood, W, 0.1, D - 0.04, 0, 0.05, -0.02);                // 底座
  hollowBox(g, wood, inner, W, H - 0.1, D, T, 0.1);
  addBox(g, inner, W - 2 * T, 0.02, D - T - 0.01, 0, SHELF + 0.005, 0.005);   // 隔板
  const door = hingedDoor(g, wood, W, H - 0.1, D, 0.1);
  addPanel(door, wood, W - 0.16, H - 0.1 - 0.16, W / 2, (H - 0.1) / 2, 0.04, 0.04);   // 櫃門上的鑲板
  addBox(door, brass, 0.02, 0.12, 0.03, W - 0.07, (H - 0.1) / 2, 0.055);
  return g;
}

/** 讓保險箱 / 櫃子的門平滑地開關；回傳這一幀是否還在動 */
export function animateHingedDoor(node: THREE.Object3D, open: boolean): boolean {
  const door = node.getObjectByName(SAFE_DOOR);
  if (!door) return false;
  const d = (open ? DOOR_OPEN : 0) - door.rotation.y;
  if (Math.abs(d) < 1e-4) return false;
  door.rotation.y += d * 0.1;
  return true;
}

/**
 * 書櫃：五層，每層排滿不同顏色、高度的書；櫃子顏色依外觀風格（props.skin）。
 * 同一種顏色的書合併成一個網格（一個書櫃將近 150 本書，一本畫一次太多次了）
 */
export function buildBookshelf(def: ObjectDef): THREE.Group {
  const g = new THREE.Group();
  const W = 1.0, H = 1.9, D = 0.32, T = 0.03;
  const wood = skinMaterial(def, 81);
  hollowBox(g, wood, wood, W, H, D, T);
  const shelves = 5, gap = (H - T) / shelves;
  const colors = [0x7a2a24, 0x2d4a6b, 0x3f5e3a, 0x8a6a2a, 0x5b3a5e, 0x2b2b2b, 0xa58a5a, 0x6b4226];
  const r = rng(7);
  const books: THREE.BufferGeometry[][] = colors.map(() => []);
  for (let s = 0; s < shelves; s++) {
    const y = T + s * gap;
    if (s > 0) addBox(g, wood, W - 2 * T, 0.02, D - T, 0, y, T / 2, false);
    let x = -W / 2 + T + 0.01;
    while (x < W / 2 - T - 0.06) {
      const bw = 0.025 + r() * 0.03, bh = gap * (0.6 + r() * 0.3);
      if (r() < 0.08) { x += 0.05; continue; }                         // 偶爾空一格
      books[Math.floor(r() * colors.length)].push(boxGeometry(bw, bh, D * 0.75).translate(x + bw / 2, y + 0.01 + bh / 2, 0.01));
      x += bw + 0.003;
    }
  }
  books.forEach((list, i) => {
    if (!list.length) return;
    const mesh = new THREE.Mesh(mergeGeometries(list), new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.8 }));
    mesh.receiveShadow = true;
    g.add(mesh);
    for (const geo of list) geo.dispose();
  });
  return g;
}

/** 畫框模型放大成 1 公尺寬（和程式畫的畫框一樣），掛在牆上面朝 +z */
const FRAME_W = 1.0;
let modelFrame: THREE.Group | null | undefined;
function frameModel(): THREE.Group | null {
  if (modelFrame === undefined) modelFrame = bakeModel('fancy_picture_frame_01', size => new THREE.Vector3().setScalar(FRAME_W / size.x));
  return modelFrame;
}

/**
 * 畫框：Poly Haven 的 Fancy Picture Frame 01（CC0），中間的畫布換成程式畫的風景或上傳的圖片（props.image）；
 * 外觀風格換畫框顏色。模型沒載入時改用程式畫的畫框
 */
export function buildPainting(def: ObjectDef): THREE.Group {
  const tpl = frameModel();
  if (!tpl) return buildProceduralPainting(def);
  const g = tpl.clone(true);
  const skin = skinOf(def);
  g.traverse(n => {
    const mesh = n as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.name.endsWith('_canvas')) {
      // 上傳的圖片是 9:7，畫布稍微寬一點：從中間裁掉左右一點點，不要拉長
      const tex = paintingTexture(def.props?.image);
      tex.flipY = false;     // glTF 模型的貼圖座標是上下顛倒的（three.js 的慣例相反）
      tex.repeat.x = (9 / 7) / (0.539 / 0.401);
      tex.offset.x = (1 - tex.repeat.x) / 2;
      const src = mesh.material as THREE.MeshStandardMaterial;
      mesh.material = new THREE.MeshStandardMaterial({ map: tex, normalMap: src.normalMap, roughness: 0.85 });
    } else if (skin && skin.id !== 'gold') {
      // 畫框的材質只有畫框本身（畫布是另一個），整個換色（模型的金邊是「畫成金色」，不算金屬）
      mesh.material = tintedMaterial(mesh.material as THREE.Material, skin.wood ?? hexRgb(skin.flat!.color), skin.id);
    }
  });
  return g;
}

const hexRgb = (c: number): [number, number, number] => [(c >> 16) & 255, (c >> 8) & 255, c & 255];

/** 程式畫的畫框：金色畫框 + 程式畫的風景或上傳的圖片 */
function buildProceduralPainting(def: ObjectDef): THREE.Group {
  const g = new THREE.Group();
  const W = 0.9, H = 0.7, F = 0.05;
  const gold = skinMaterial(def, 121);
  addBox(g, gold, W + F * 2, F, 0.04, 0, H / 2 + F / 2, 0.02);
  addBox(g, gold, W + F * 2, F, 0.04, 0, -H / 2 - F / 2, 0.02);
  addBox(g, gold, F, H, 0.04, -W / 2 - F / 2, 0, 0.02);
  addBox(g, gold, F, H, 0.04, W / 2 + F / 2, 0, 0.02);
  const canvas = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: paintingTexture(def.props?.image), roughness: 0.9 }));
  canvas.position.z = 0.012;
  canvas.receiveShadow = true;
  g.add(canvas);
  return g;
}

function paintingTexture(image?: string): THREE.Texture {
  if (image) return loadImageTexture(image);
  const c = document.createElement('canvas');
  c.width = 360;
  c.height = 280;
  const x = c.getContext('2d')!;
  const sky = x.createLinearGradient(0, 0, 0, 280);
  sky.addColorStop(0, '#7f9bb8');
  sky.addColorStop(0.6, '#e8c99a');
  x.fillStyle = sky;
  x.fillRect(0, 0, 360, 280);
  x.fillStyle = '#f2d9a0';
  x.beginPath(); x.arc(250, 120, 26, 0, Math.PI * 2); x.fill();
  const hill = (color: string, y: number, amp: number, k: number) => {
    x.fillStyle = color;
    x.beginPath(); x.moveTo(0, 280);
    for (let i = 0; i <= 360; i += 6) x.lineTo(i, y + Math.sin(i / k) * amp + Math.sin(i / (k * 0.37)) * amp * 0.4);
    x.lineTo(360, 280); x.fill();
  };
  hill('#6d7f5a', 175, 18, 40);
  hill('#4a5c3c', 205, 14, 28);
  hill('#33402a', 240, 10, 19);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 掛鐘：指針時間由 props.time（HH:MM）決定，可以當成密碼線索 */
/** 掛鐘模型放大到 0.45 公尺（和程式畫的時鐘一樣大） */
const CLOCK_D = 0.45;
/** 模型原本的指針指著 10:10（時針、分針從 12 點順時針轉了幾度）；外框是鍍鉻金屬，外觀風格換金屬的顏色 */
const CLOCK_BASE = { hour: (10 + 10 / 60) / 12 * 360, minute: 60 };
let modelClock: THREE.Group | null | undefined;
function clockModel(): THREE.Group | null {
  if (modelClock === undefined) modelClock = bakeModel('wall_clock', size => new THREE.Vector3().setScalar(CLOCK_D / size.x));
  return modelClock;
}

/**
 * 掛鐘：Poly Haven 的 Wall Clock（CC0），時針、分針轉到 props.time（HH:MM，可以當密碼線索）；
 * 外觀風格換外框的金屬顏色（白色鐘面不換）。模型沒載入時改用程式畫的時鐘
 */
export function buildClock(def: ObjectDef): THREE.Group {
  const tpl = clockModel();
  if (!tpl) return buildProceduralClock(def);
  const g = tpl.clone(true);
  const [hh, mm] = (def.props?.time ?? '10:10').split(':').map(Number);
  const deg = THREE.MathUtils.degToRad;
  const skin = skinOf(def);
  g.traverse(n => {
    const mesh = n as THREE.Mesh;
    if (!mesh.isMesh) return;
    // 指針繞鐘面中心（z 軸）轉：順時針 = 負的角度
    if (mesh.name === 'wall_clock_hours_hand') mesh.rotation.z = -deg(((hh % 12) + mm / 60) / 12 * 360 - CLOCK_BASE.hour);
    else if (mesh.name === 'wall_clock_minute_hand') mesh.rotation.z = -deg(mm / 60 * 360 - CLOCK_BASE.minute);
    // 外框（零件名稱 frame…，玻璃是另一個沒有貼圖的材質）換金屬的顏色
    else if (mesh.name.startsWith('frame') && skin?.flat && skin.id !== 'chrome' && (mesh.material as THREE.MeshStandardMaterial).map) {
      mesh.material = tintedMaterial(mesh.material as THREE.Material, hexRgb(skin.flat.color), skin.id, 'metal');
    }
  });
  return g;
}

/** 程式畫的掛鐘：指針時間由 props.time（HH:MM）決定 */
function buildProceduralClock(def: ObjectDef): THREE.Group {
  const g = new THREE.Group();
  const R = 0.2;
  const [hh, mm] = (def.props?.time ?? '10:10').split(':').map(Number);
  const wood = skinMaterial(def, 61);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.025, R + 0.025, 0.05, 48), wood);
  rim.rotation.x = Math.PI / 2;
  rim.position.z = 0.025;
  const face = new THREE.Mesh(new THREE.CircleGeometry(R, 48), new THREE.MeshStandardMaterial({ map: clockFace(), roughness: 0.7 }));
  face.position.z = 0.051;
  g.add(rim, face);
  const hand = (len: number, w: number, angle: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.005), new THREE.MeshStandardMaterial({ color: 0x1a1410 }));
    m.geometry.translate(0, len / 2 - 0.02, 0);
    m.rotation.z = -angle;
    m.position.z = z;
    g.add(m);
  };
  hand(R * 0.55, 0.018, ((hh % 12) + mm / 60) / 12 * Math.PI * 2, 0.056);
  hand(R * 0.82, 0.011, mm / 60 * Math.PI * 2, 0.06);
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.012, 16), brass);
  pin.rotation.x = Math.PI / 2;
  pin.position.z = 0.064;
  g.add(pin);
  return g;
}

let clockTexture: THREE.CanvasTexture | null = null;
function clockFace(): THREE.CanvasTexture {
  if (clockTexture) return clockTexture;
  const s = 256, c = document.createElement('canvas');
  c.width = c.height = s;
  const x = c.getContext('2d')!;
  x.fillStyle = '#f1e8d4';
  x.fillRect(0, 0, s, s);
  x.fillStyle = '#2a1e12';
  x.font = 'bold 30px Georgia, serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  for (let i = 1; i <= 12; i++) {
    const a = i / 12 * Math.PI * 2;
    x.fillText(String(i), s / 2 + Math.sin(a) * 98, s / 2 - Math.cos(a) * 98);
  }
  for (let i = 0; i < 60; i++) {
    const a = i / 60 * Math.PI * 2, r0 = i % 5 ? 118 : 112;
    x.lineWidth = i % 5 ? 1.5 : 3;
    x.beginPath();
    x.moveTo(s / 2 + Math.sin(a) * r0, s / 2 - Math.cos(a) * r0);
    x.lineTo(s / 2 + Math.sin(a) * 124, s / 2 - Math.cos(a) * 124);
    x.strokeStyle = '#2a1e12';
    x.stroke();
  }
  clockTexture = new THREE.CanvasTexture(c);
  clockTexture.colorSpace = THREE.SRGBColorSpace;
  return clockTexture;
}

/** 盆栽模型縮放後的高度（原始模型 1.3 公尺，放在房間裡太大） */
const PLANT_H = 0.9;

let modelPlant: THREE.Group | null | undefined;
/** 把盆栽模型整理好：縮到 PLANT_H 高、花盆底部中心放在原點；只做一次 */
function plantModel(): THREE.Group | null {
  if (modelPlant !== undefined) return modelPlant;
  const src = modelTemplate('potted_plant_01');
  if (!src) return (modelPlant = null);
  src.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(src);
  const k = PLANT_H / (box.max.y - box.min.y);
  const center = box.getCenter(new THREE.Vector3());
  const g = new THREE.Group();
  src.traverse(n => {
    if ((n as THREE.Mesh).isMesh) g.add(bakeMesh(n as THREE.Mesh, src, new THREE.Vector3(k, k, k), new THREE.Vector3(center.x * k, box.min.y * k, center.z * k)));
  });
  return (modelPlant = g);
}

/** 上了釉的花盆：照片的凹凸還在，顏色換成外觀風格的釉色（每種顏色做一次，大家共用） */
const glazed = new Map<string, THREE.Material>();
function glazedPot(src: THREE.MeshStandardMaterial, color: number, roughness: number): THREE.Material {
  const key = `${src.uuid}|${color}`;
  let mat = glazed.get(key);
  if (!mat) {
    const m = src.clone();
    m.map = null;
    m.roughnessMap = null;
    m.metalnessMap = null;
    m.color.setHex(color);
    m.roughness = roughness;
    m.metalness = 0;
    m.userData.shared = true;
    glazed.set(key, mat = m);
  }
  return mat;
}

/** 盆栽：Poly Haven 的 Potted Plant 01（CC0）；花盆預設陶土，外觀風格選瓷器時換成上釉的顏色。模型沒載入時改用程式畫的 */
export function buildPlant(def: ObjectDef): THREE.Group {
  const tpl = plantModel();
  if (!tpl) return buildProceduralPlant(def);
  const g = tpl.clone(true);
  const skin = skinOf(def);
  if (skin && skin.id !== 'terracotta' && skin.flat) {
    // 花盆、樹枝、小石子共用同一個材質，所以照「零件的名稱」只換花盆本身
    g.traverse(n => {
      const mesh = n as THREE.Mesh;
      if (mesh.isMesh && mesh.name.endsWith('_pot')) mesh.material = glazedPot(mesh.material as THREE.MeshStandardMaterial, skin.flat!.color, skin.flat!.roughness);
    });
  }
  return g;
}

/** 程式畫的盆栽：花盆（預設陶土，依外觀風格換）+ 幾片長葉 */
function buildProceduralPlant(def: ObjectDef): THREE.Group {
  const g = new THREE.Group();
  const pot = skinMaterial(def, 131);
  const soil = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 1 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3e6b35, roughness: 0.7, side: THREE.DoubleSide });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.3, 32), pot);
  body.position.y = 0.15;
  body.castShadow = true;
  const top = new THREE.Mesh(new THREE.CircleGeometry(0.15, 32), soil);
  top.rotation.x = -Math.PI / 2;
  top.position.y = 0.28;
  g.add(body, top);
  const r = rng(13);
  for (let i = 0; i < 9; i++) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), leafMat);
    leaf.scale.set(0.5, 3 + r() * 1.5, 0.15);
    const a = i / 9 * Math.PI * 2 + r() * 0.4, tilt = 0.25 + r() * 0.35;
    leaf.position.set(Math.sin(a) * 0.06, 0.45 + r() * 0.08, Math.cos(a) * 0.06);
    leaf.rotation.set(Math.cos(a) * tilt, 0, -Math.sin(a) * tilt);
    leaf.castShadow = true;
    g.add(leaf);
  }
  return g;
}


/** 樓梯：靠著後牆往上走的樓梯（顏色依外觀風格），頂端是暗色的通道；點了會走到另一個房間（和門一樣用 goto） */
export function buildStairs(def: ObjectDef): THREE.Group {
  const g = new THREE.Group();
  const W = 1.0, steps = 8, rise = 0.25, run = 0.16;
  const wood = skinMaterial(def, 101);
  const dark = new THREE.MeshBasicMaterial({ color: 0x0b0b0d });
  // 從前面（+z）往後面（-z）一階一階升高，最上面一階貼著後牆
  const depth = steps * run;
  for (let i = 0; i < steps; i++) {
    const z = depth / 2 - (i + 0.5) * run;
    addBox(g, wood, W, rise * (i + 1), run, 0, (rise * (i + 1)) / 2, z);
  }
  // 側邊扶手
  const rail = new THREE.MeshStandardMaterial({ color: 0x3b2414, roughness: 0.6 });
  const len = Math.hypot(depth, rise * steps);
  const handrail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, len), rail);
  handrail.rotation.x = Math.atan2(rise * steps, depth);
  handrail.position.set(W / 2 + 0.03, (rise * steps) / 2 + 0.9, 0);
  handrail.castShadow = true;
  g.add(handrail);
  for (let i = 0; i < steps; i += 2) {
    const z = depth / 2 - (i + 0.5) * run;
    addBox(g, rail, 0.03, 0.9, 0.03, W / 2 + 0.03, rise * (i + 1) + 0.45, z);
  }
  // 樓梯頂端的通道（後牆上的暗色開口）
  const top = rise * steps;
  const passage = new THREE.Mesh(new THREE.PlaneGeometry(W, Math.max(0.2, 3 - top)), dark);
  passage.position.set(0, top + Math.max(0.2, 3 - top) / 2, -depth / 2 - 0.004);
  g.add(passage);
  return g;
}
