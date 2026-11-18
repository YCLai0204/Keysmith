import * as THREE from 'three';
import { partEmblem } from '../core/items';
import type { ItemDef, ObjectDef } from '../core/types';
import { brass } from '../procedural/materials';
import { loadImageTexture } from '../scene/imageTexture';
import { emblemBadge } from '../ui/itemIcons';
import type { BuildContext } from './registry';

/**
 * 零件：平放在地上（或箱子裡）的一片黃銅拼圖，撿起來放進背包，可以和別的道具組合。
 * 所有零件都長一樣，名稱由建造者自己取（例如「鑰匙柄」「齒輪」）；
 * 有組合的話，上面的圓窗畫著組合後會變成的東西（和背包圖示一樣，見 ui/itemIcons.ts）。
 * 大小約 9.3 × 1.4 × 9.3 公分（編輯器的碰撞箱，見 editor/layout.ts 的 part）。
 */

/** 方塊的半邊長、凸塊（凹洞）的半徑、圓心離邊的距離、接到方塊的頸部半寬 */
const HALF = 0.035, KNOB_R = 0.012, KNOB_OFF = 0.009, NECK = 0.007;
const DEPTH = 0.01, BEVEL = 0.002;

/** 拼圖片的輪廓：右邊、上面凸出去，左邊、下面凹進來（逆時針畫一圈） */
function pieceShape(): THREE.Shape {
  const s = new THREE.Shape();
  /** 沿著邊走到 from，畫一段圓弧到 to（圓心 c）；凸塊往外繞、凹洞往內繞 */
  const arc = (c: [number, number], from: [number, number], to: [number, number], clockwise: boolean) => {
    s.lineTo(from[0], from[1]);
    s.absarc(c[0], c[1], KNOB_R, Math.atan2(from[1] - c[1], from[0] - c[0]), Math.atan2(to[1] - c[1], to[0] - c[0]), clockwise);
  };
  s.moveTo(-HALF, -HALF);
  arc([0, -HALF + KNOB_OFF], [-NECK, -HALF], [NECK, -HALF], true);      // 下面：凹洞
  arc([HALF + KNOB_OFF, 0], [HALF, -NECK], [HALF, NECK], false);        // 右邊：凸塊
  arc([0, HALF + KNOB_OFF], [NECK, HALF], [-NECK, HALF], false);        // 上面：凸塊
  arc([-HALF + KNOB_OFF, 0], [-HALF, NECK], [-HALF, -NECK], true);      // 左邊：凹洞
  s.closePath();
  return s;
}

let geometry: THREE.BufferGeometry | null = null;

/** 所有零件共用同一個形狀（只做一次） */
function pieceGeometry(): THREE.BufferGeometry {
  if (geometry) return geometry;
  const geo = new THREE.ExtrudeGeometry(pieceShape(), {
    depth: DEPTH, bevelEnabled: true, bevelThickness: BEVEL, bevelSize: 0.0012, bevelSegments: 2, curveSegments: 10,
  });
  // 凸塊在右邊和上面，所以整片往左下移一點，讓中心在原點；再躺平放在地上
  const shift = -(KNOB_OFF + KNOB_R) / 2;
  geo.translate(shift, shift, -DEPTH / 2);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, DEPTH / 2 + BEVEL, 0);
  geo.userData.shared = true;   // 大家共用，編輯器重建物件時不能釋放
  geometry = geo;
  return geo;
}

/** 圓窗的直徑（公尺），和背包圖示的比例一樣（約方塊的 0.8 倍） */
const BADGE = HALF * 2 * 0.8;
const badgeGeometry = new THREE.PlaneGeometry(BADGE, BADGE).rotateX(-Math.PI / 2);
badgeGeometry.userData.shared = true;
const badgeMaterials = new Map<string, THREE.Material>();

/** 圓窗的材質：把背包用的 SVG 圖畫成貼圖（每種道具只做一次；圖載入完成時會通知畫面重畫） */
function badgeMaterial(emblem: Exclude<ItemDef['icon'], 'part'>): THREE.Material {
  let mat = badgeMaterials.get(emblem);
  if (!mat) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 64 64">${emblemBadge(emblem)}</svg>`;
    const map = loadImageTexture(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
    map.userData.shared = true;
    mat = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.75, metalness: 0 });
    mat.userData.shared = true;
    badgeMaterials.set(emblem, mat);
  }
  return mat;
}

export function buildPart(def: ObjectDef, ctx: BuildContext): THREE.Group {
  const mesh = new THREE.Mesh(pieceGeometry(), brass);
  mesh.castShadow = true;
  const g = new THREE.Group();
  g.add(mesh);
  const emblem = ctx.project && partEmblem(ctx.project, def.gives);
  if (emblem && emblem !== 'part') {
    // 貼在拼圖方塊的正中間（凸塊在右邊和後面，所以方塊中心往左前偏一點），稍微浮在表面上避免閃爍
    const badge = new THREE.Mesh(badgeGeometry, badgeMaterial(emblem));
    const center = -(KNOB_OFF + KNOB_R) / 2;
    badge.position.set(center, DEPTH + BEVEL * 2 + 0.0004, -center);
    badge.name = 'partBadge';
    g.add(badge);
  }
  return g;
}
