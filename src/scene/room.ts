import * as THREE from 'three';
import { SHADOW_MAP } from '../config';
import './shadowFilter';   // 柔和陰影改用比較省的畫法（要在任何材質編譯前載入）
import type { RoomStyle } from '../core/types';
import { WINDOW_H, WINDOW_W } from '../objects/window';
import { floorMaterial, paintedWhite, panelWoodMaterial, plasterMaterial } from '../procedural/materials';
import {
  carpetFloorMaterial, metalFloorMaterial, metalWallMaterial, stoneFloorMaterial, stoneWallMaterial,
  tileFloorMaterial, wallpaperMaterial,
} from '../procedural/surfaces';
import { addBox, addPlane } from './helpers';
import { loadImageTexture } from './imageTexture';

/** 房間內會隨時間（白天 / 黃昏 / 夜晚）變化的部分 */
export interface Room {
  /** 房間所在的 3D 場景（檯燈等物件也在裡面，applyTime 會一起調整） */
  root: THREE.Scene;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  ceilLight: THREE.PointLight;
  ceilFixture: THREE.MeshStandardMaterial;
  skyCanvas: HTMLCanvasElement;
  skyTexture: THREE.CanvasTexture;
  /** 依窗戶位置重新挖後牆的洞（只重建形狀，不重新產生貼圖） */
  setWindows(centers: { x: number; y: number }[]): void;
  /**
   * 選色時的即時預覽：不重新產生貼圖，直接把現有的材質染成新顏色（from = 現在的顏色、to = 新顏色）。
   * 只是近似，選好之後編輯器會照新顏色重建房間。
   */
  previewColor(part: RoomColorPart, from: Rgb, to: Rgb): void;
}

export type RoomColorPart = 'wall' | 'floor' | 'wainscot';
type Rgb = [number, number, number];

export const ROOM_W = 8, ROOM_H = 3, ROOM_D = 6;   // 房間寬、高、深（公尺）
export const BACK_Z = -ROOM_D / 2;
const W = ROOM_W, H = ROOM_H, D = ROOM_D;

/** 建立房間結構（門、窗、家具等可移動的東西另外由 objects/ 依專案資料放入） */
export function buildRoom(scene: THREE.Scene, style: RoomStyle = {}): Room {
  const { wall, floor, wainscot } = buildShell(scene, style);
  // 有上傳後牆圖片就整面鋪上去（窗戶的洞照樣挖）
  const backMaterial = style.backImage
    ? new THREE.MeshStandardMaterial({ map: loadImageTexture(style.backImage), roughness: 0.9 })
    : wall;
  const sky = buildSky(scene);
  const ceil = buildCeilingLight(scene);
  const { sun, hemi } = buildLights(scene);

  let backWall: THREE.Mesh | null = null;
  const setWindows = (centers: { x: number; y: number }[]) => {
    if (backWall) {
      backWall.geometry.dispose();
      scene.remove(backWall);
    }
    backWall = new THREE.Mesh(backWallGeometry(centers), backMaterial);
    backWall.position.z = BACK_Z;
    backWall.castShadow = true;      // 擋住陽光，只讓光從窗戶的洞照進來
    backWall.receiveShadow = true;
    scene.add(backWall);
  };
  setWindows([]);
  const parts: Record<RoomColorPart, THREE.MeshStandardMaterial | null> = { wall, floor, wainscot };
  const from = new THREE.Color(), to = new THREE.Color();
  const previewColor = (part: RoomColorPart, a: Rgb, b: Rgb) => {
    const mat = parts[part];
    if (!mat) return;
    // 貼圖是用 a 這個顏色畫的：乘上 b / a（換算成實際亮度再相除）就大約等於用 b 畫
    from.setRGB(...a.map(v => Math.max(v, 8) / 255) as Rgb, THREE.SRGBColorSpace);
    to.setRGB(...b.map(v => v / 255) as Rgb, THREE.SRGBColorSpace);
    mat.color.setRGB(to.r / from.r, to.g / from.g, to.b / from.b);
  };
  return { root: scene, sun, hemi, ...ceil, ...sky, setWindows, previewColor };
}

/** 後牆：一整面牆挖掉每個窗戶的開口；貼圖座標換算成 0~1，和其他牆的紋理大小一致 */
function backWallGeometry(centers: { x: number; y: number }[]): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-W / 2, 0).lineTo(W / 2, 0).lineTo(W / 2, H).lineTo(-W / 2, H).closePath();
  for (const { x, y } of centers) {
    const hole = new THREE.Path();
    const x0 = x - WINDOW_W / 2, x1 = x + WINDOW_W / 2, y0 = y - WINDOW_H / 2, y1 = y + WINDOW_H / 2;
    hole.moveTo(x0, y0).lineTo(x0, y1).lineTo(x1, y1).lineTo(x1, y0).closePath();
    shape.holes.push(hole);
  }
  const geo = new THREE.ShapeGeometry(shape);
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + W / 2) / W, pos.getY(i) / H);
  return geo;
}

/** 地板、天花板、左右牆、護牆板、踢腳板；回傳牆面材質（後牆也用）和地板、護牆板的材質（選色預覽用） */
function buildShell(scene: THREE.Scene, style: RoomStyle) {
  const { wainscot = [92, 58, 34] } = style;
  const wall = wallMaterial(style);
  const floor = floorFor(style);
  let panel: THREE.MeshStandardMaterial | null = null;
  addPlane(scene, floor, W, D, new THREE.Vector3(0, 0, 0), 0, -Math.PI / 2);
  const ceiling = style.wallKind === 'metal' ? metalWallMaterial([120, 128, 138]) : style.wallKind === 'stone' ? stoneWallMaterial([110, 102, 92]) : plasterMaterial([200, 196, 188]);
  addPlane(scene, ceiling, W, D, new THREE.Vector3(0, H, 0), 0, Math.PI / 2);
  addPlane(scene, wall, D, H, new THREE.Vector3(-W / 2, H / 2, 0), Math.PI / 2);
  addPlane(scene, wall, D, H, new THREE.Vector3(W / 2, H / 2, 0), -Math.PI / 2);

  if (wainscot) {
    addBox(scene, panel = panelWoodMaterial(5, wainscot, 10, true), W, 0.9, 0.04, 0, 0.45, BACK_Z + 0.02, false);
    addBox(scene, paintedWhite, W, 0.05, 0.06, 0, 0.92, BACK_Z + 0.03, false);
  }
  addBox(scene, paintedWhite, 0.03, 0.12, D, -W / 2 + 0.015, 0.06, 0, false);
  addBox(scene, paintedWhite, 0.03, 0.12, D, W / 2 - 0.015, 0.06, 0, false);
  // 沒有護牆板時，後牆也要有踢腳板（和左右牆一樣）
  if (!wainscot) addBox(scene, paintedWhite, W, 0.12, 0.03, 0, 0.06, BACK_Z + 0.015, false);
  // 天花板線板：牆和天花板交接的地方兩層白色木條（石牆、金屬牆的房間不加）
  if (style.wallKind !== 'stone' && style.wallKind !== 'metal') {
    for (const [t, h, y] of [[0.035, 0.09, H - 0.045], [0.07, 0.035, H - 0.0175]]) {
      addBox(scene, paintedWhite, W, h, t, 0, y, BACK_Z + t / 2, false);
      addBox(scene, paintedWhite, t, h, D, -W / 2 + t / 2, y, 0, false);
      addBox(scene, paintedWhite, t, h, D, W / 2 - t / 2, y, 0, false);
    }
  }
  return { wall, floor, wainscot: panel };
}

/** 依房間設定挑地板材質 */
function floorFor({ floor = 'wood', floorColor }: RoomStyle): THREE.MeshStandardMaterial {
  switch (floor) {
    case 'wood': return floorMaterial();
    case 'lightwood': return floorMaterial([196, 160, 118]);
    case 'tile': return tileFloorMaterial(floorColor ?? [226, 224, 218]);
    case 'checker': return tileFloorMaterial(floorColor ?? [228, 226, 220], [52, 54, 60]);
    case 'stone': return stoneFloorMaterial(floorColor);
    case 'metal': return metalFloorMaterial();
    case 'carpet': return carpetFloorMaterial(floorColor ?? [120, 90, 80]);
  }
}

/** 依房間設定挑牆面材質；壁紙的條紋用牆面顏色加深 */
function wallMaterial({ wallKind = 'plaster', wall }: RoomStyle): THREE.MeshStandardMaterial {
  switch (wallKind) {
    case 'plaster': return plasterMaterial(wall);
    case 'stone': return stoneWallMaterial(wall);
    case 'metal': return metalWallMaterial(wall);
    case 'wallpaper': {
      const base = wall ?? [236, 200, 206];
      return wallpaperMaterial(base, [base[0] * 0.88, base[1] * 0.85, base[2] * 0.88]);
    }
  }
}

/** 後牆外面的天空（從窗戶看出去）；顏色由 lighting.ts 依時間重畫 */
function buildSky(scene: THREE.Scene) {
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 64;
  skyCanvas.height = 256;
  const skyTexture = new THREE.CanvasTexture(skyCanvas);
  skyTexture.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(W + 2, 2.4),
    new THREE.MeshBasicMaterial({ map: skyTexture, toneMapped: false }),
  );
  sky.position.set(0, 1.9, BACK_Z - 0.4);
  sky.userData.noPlace = true;       // 線索文字不能貼在天空上
  scene.add(sky);
  return { skyCanvas, skyTexture };
}

/** 天花板中央的吸頂燈 */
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
