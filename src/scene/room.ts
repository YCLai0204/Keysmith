import * as THREE from 'three';
import { SHADOW_MAP } from '../config';
import type { RoomStyle } from '../core/types';
import {
  brass, chestWoodMaterial, floorMaterial, paintedWhite,
  panelWoodMaterial, plasterMaterial, rugMaterial,
} from '../procedural/materials';
import { addBox, addPlane } from './helpers';

/** 房間內會隨時間（白天 / 黃昏 / 夜晚）變化的部分 */
export interface Room {
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  lampLight: THREE.PointLight;
  lampShade: THREE.MeshStandardMaterial;
  ceilLight: THREE.PointLight;
  ceilFixture: THREE.MeshStandardMaterial;
  skyCanvas: HTMLCanvasElement;
  skyTexture: THREE.CanvasTexture;
}

const W = 8, H = 3, D = 6;           // 房間寬、高、深（公尺）
const BACK_Z = -D / 2;
const WINDOW = { x0: -1.9, x1: -0.5, y0: 0.95, y1: 2.25 };

/** 建立房間結構（門等可互動物件另外由 objects/ 依專案資料放入） */
export function buildRoom(scene: THREE.Scene, style: RoomStyle = {}): Room {
  buildShell(scene, style);
  const sky = buildWindow(scene);
  addPlane(scene, rugMaterial(), 3, 2, new THREE.Vector3(0.2, 0.004, -0.7), 0, -Math.PI / 2);
  const lamp = buildTableLamp(scene);
  const ceil = buildCeilingLight(scene);
  const { sun, hemi } = buildLights(scene);
  return { sun, hemi, ...lamp, ...ceil, ...sky };
}

/** 地板、天花板、四面牆、護牆板、踢腳板 */
function buildShell(scene: THREE.Scene, { wall: wallColor, wainscot = [92, 58, 34] }: RoomStyle) {
  const wall = plasterMaterial(wallColor);
  addPlane(scene, floorMaterial(), W, D, new THREE.Vector3(0, 0, 0), 0, -Math.PI / 2);
  addPlane(scene, plasterMaterial([200, 196, 188]), W, D, new THREE.Vector3(0, H, 0), 0, Math.PI / 2);
  addPlane(scene, wall, D, H, new THREE.Vector3(-W / 2, H / 2, 0), Math.PI / 2);
  addPlane(scene, wall, D, H, new THREE.Vector3(W / 2, H / 2, 0), -Math.PI / 2);

  // 後牆拆成四塊，留出窗戶開口，陽光只會從窗戶照進來
  const { x0, x1, y0, y1 } = WINDOW;
  const piece = (ax: number, bx: number, ay: number, by: number) =>
    addPlane(scene, wall, bx - ax, by - ay, new THREE.Vector3((ax + bx) / 2, (ay + by) / 2, BACK_Z), 0, 0, true);
  piece(-W / 2, x0, 0, H);
  piece(x1, W / 2, 0, H);
  piece(x0, x1, 0, y0);
  piece(x0, x1, y1, H);

  if (wainscot) {
    addBox(scene, panelWoodMaterial(5, wainscot, 10, true), W, 0.9, 0.04, 0, 0.45, BACK_Z + 0.02, false);
    addBox(scene, paintedWhite, W, 0.05, 0.06, 0, 0.92, BACK_Z + 0.03, false);
  }
  addBox(scene, paintedWhite, 0.03, 0.12, D, -W / 2 + 0.015, 0.06, 0, false);
  addBox(scene, paintedWhite, 0.03, 0.12, D, W / 2 - 0.015, 0.06, 0, false);
}

/** 窗框、窗台與窗外天空（天空顏色由 lighting.ts 依時間重畫） */
function buildWindow(scene: THREE.Scene) {
  const { x0, x1, y0, y1 } = WINDOW;
  const fw = 0.07, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, z = BACK_Z;
  addBox(scene, paintedWhite, x1 - x0 + fw, fw, 0.12, cx, y0, z);
  addBox(scene, paintedWhite, x1 - x0 + fw, fw, 0.12, cx, y1, z);
  addBox(scene, paintedWhite, fw, y1 - y0, 0.12, x0, cy, z);
  addBox(scene, paintedWhite, fw, y1 - y0, 0.12, x1, cy, z);
  addBox(scene, paintedWhite, 0.035, y1 - y0, 0.05, cx, cy, z);
  addBox(scene, paintedWhite, x1 - x0, 0.035, 0.05, cx, cy, z);
  addBox(scene, paintedWhite, x1 - x0 + 0.3, 0.05, 0.22, cx, y0 - 0.04, z + 0.08);

  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 64;
  skyCanvas.height = 256;
  const skyTexture = new THREE.CanvasTexture(skyCanvas);
  skyTexture.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(x1 - x0, y1 - y0),
    new THREE.MeshBasicMaterial({ map: skyTexture, toneMapped: false }),
  );
  sky.position.set(cx, cy, z - 0.08);
  scene.add(sky);
  return { skyCanvas, skyTexture };
}

/** 右後方的邊桌與檯燈 */
function buildTableLamp(scene: THREE.Scene) {
  const wood = chestWoodMaterial(71), tx = 2.9, tz = -2.3;
  addBox(scene, wood, 0.7, 0.04, 0.5, tx, 0.7, tz);
  for (const [dx, dz] of [[-0.3, -0.2], [0.3, -0.2], [-0.3, 0.2], [0.3, 0.2]]) {
    addBox(scene, wood, 0.04, 0.68, 0.04, tx + dx, 0.34, tz + dz);
  }
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.04, 32), brass);
  base.position.set(tx, 0.74, tz);
  base.castShadow = true;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.35, 12), brass);
  stem.position.set(tx, 0.92, tz);
  const lampShade = new THREE.MeshStandardMaterial({
    color: 0xf1e3c4, emissive: 0xffc27a, emissiveIntensity: 0, roughness: 0.9, side: THREE.DoubleSide,
  });
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.19, 0.22, 32, 1, true), lampShade);
  shade.position.set(tx, 1.12, tz);
  const lampLight = new THREE.PointLight(0xffb866, 0, 7, 2);
  lampLight.position.set(tx, 1.08, tz);
  scene.add(base, stem, shade, lampLight);
  return { lampLight, lampShade };
}

/** 箱子上方的吸頂燈 */
function buildCeilingLight(scene: THREE.Scene) {
  const ceilFixture = new THREE.MeshStandardMaterial({
    color: 0xf5efe2, emissive: 0xfff1d6, emissiveIntensity: 0, roughness: 0.6,
  });
  const fixture = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.06, 40), ceilFixture);
  fixture.position.set(0.4, H - 0.03, -0.9);
  const ceilLight = new THREE.PointLight(0xfff1d6, 0, 12, 1.5);
  ceilLight.position.set(0.4, H - 0.15, -0.9);
  scene.add(fixture, ceilLight);
  return { ceilLight, ceilFixture };
}

/** 環境光與從窗戶照進來的陽光 / 月光 */
function buildLights(scene: THREE.Scene) {
  const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x7a6450, 1);
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_MAP, SHADOW_MAP);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 0.5, far: 25 });
  sun.shadow.radius = 4;          // 搭配 PCFShadowMap 做出柔和邊緣，比 PCFSoftShadowMap 省效能
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  sun.target.position.set(0.3, 0, 0.5);
  scene.add(hemi, sun, sun.target);
  return { sun, hemi };
}
