import * as THREE from 'three';
import type { ObjectDef, ObjectKind, Vec3 } from '../core/types';
import { bakeModel, type ModelName } from '../scene/models';
import { tintedMaterial } from '../scene/tint';
import { setClockHands } from './clockHands';
import { skinOf } from './skins';

/**
 * 用現成模型（Poly Haven，CC0）做的家具、擺飾：扶手椅、沙發、圓咖啡桌、花瓶、床頭櫃、高背木椅、座鐘、半身像。
 * 每種一個模型，縮放成 size（寬、高、深，公尺），底部中心在物件原點、正面朝 +z。
 * 外觀風格（props.skin）把模型的顏色換掉（照原本的明暗上色，木紋、布紋還看得到）；
 * 模型沒載入時畫一個同樣大小的簡單方塊，不會讓畫面壞掉。
 */
export type ModelDecorKind = 'armchair' | 'sofa' | 'coffeetable' | 'vase' | 'nightstand' | 'chair' | 'mantelclock' | 'bust';

interface ModelDecor {
  model: ModelName;
  /** 放進房間的大小（寬、高、深）；照模型實際的比例，只有高背木椅縮小了（原本 2.27 公尺，比門還高） */
  size: Vec3;
  /** 換外觀時只換非金屬的部分（wood）或整個換（all） */
  tint: 'wood' | 'all';
  /** 模型沒載入時的方塊顏色 */
  fallback: number;
}

export const MODEL_DECOR: Record<ModelDecorKind, ModelDecor> = {
  armchair: { model: 'armchair_01', size: [0.848, 1.065, 0.766], tint: 'wood', fallback: 0xd8d4cc },
  sofa: { model: 'sofa_01', size: [1.571, 0.797, 0.658], tint: 'wood', fallback: 0xb8ab98 },
  coffeetable: { model: 'coffee_table_round_01', size: [1.301, 0.491, 1.301], tint: 'wood', fallback: 0xe0e0e0 },
  vase: { model: 'ceramic_vase_01', size: [0.204, 0.4, 0.203], tint: 'all', fallback: 0xe8e4dc },
  nightstand: { model: 'classicnightstand_01', size: [0.568, 0.7, 0.424], tint: 'wood', fallback: 0x3a2a20 },
  chair: { model: 'woodenchair_01', size: [0.484, 1.6, 0.463], tint: 'wood', fallback: 0x6a3a28 },
  mantelclock: { model: 'mantel_clock_01', size: [0.342, 0.16, 0.126], tint: 'wood', fallback: 0x5a3020 },
  bust: { model: 'marble_bust_01', size: [0.272, 0.515, 0.3], tint: 'all', fallback: 0xe0dcd4 },
};

export const isModelDecor = (kind: ObjectKind): kind is ModelDecorKind => kind in MODEL_DECOR;

/**
 * 座鐘的指針（製作素材時從鐘的本體拆出來的兩個零件，.tmp/assets-src/clockprep.mjs）：模型原本指著 3:00。
 * 兩根指針都繞鐘面中心轉：分針左右對稱（中心的 x 就是鐘面中心）、時針上下對稱（中心的 y 就是鐘面中心）。
 */
const MANTEL_HANDS = { hour: 'mantel_clock_hour_hand', minute: 'mantel_clock_minute_hand' };

const baked = new Map<ModelDecorKind, THREE.Group | null>();
function modelOf(kind: ModelDecorKind): THREE.Group | null {
  if (!baked.has(kind)) {
    const { model, size } = MODEL_DECOR[kind];
    const g = bakeModel(model,
      s => new THREE.Vector3(size[0] / s.x, size[1] / s.y, size[2] / s.z),
      (box, k) => { const c = box.getCenter(new THREE.Vector3()); return new THREE.Vector3(c.x * k.x, box.min.y * k.y, c.z * k.z); });
    if (g && kind === 'mantelclock') pivotHands(g);
    baked.set(kind, g);
  }
  return baked.get(kind)!;
}

/** 把指針的旋轉中心移到鐘面中心（形狀往回移、零件本身放到鐘面中心），之後只要設定 rotation.z */
function pivotHands(g: THREE.Group) {
  const hour = g.getObjectByName(MANTEL_HANDS.hour) as THREE.Mesh | undefined, minute = g.getObjectByName(MANTEL_HANDS.minute) as THREE.Mesh | undefined;
  if (!hour || !minute) return;
  const center = (m: THREE.Mesh) => { m.geometry.computeBoundingBox(); return m.geometry.boundingBox!.getCenter(new THREE.Vector3()); };
  const pivot = new THREE.Vector3(center(minute).x, center(hour).y, 0);
  for (const m of [hour, minute]) {
    m.geometry.translate(-pivot.x, -pivot.y, 0);
    m.position.copy(pivot);
  }
}

export function buildModelDecor(def: ObjectDef): THREE.Group {
  const kind = def.kind as ModelDecorKind;
  const spec = MODEL_DECOR[kind];
  const tpl = modelOf(kind);
  if (!tpl) {
    const g = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(...spec.size), new THREE.MeshStandardMaterial({ color: spec.fallback, roughness: 0.8 }));
    box.position.y = spec.size[1] / 2;
    box.castShadow = box.receiveShadow = true;
    g.add(box);
    return g;
  }
  const g = tpl.clone(true);
  if (kind === 'mantelclock') setClockHands(g, def.props?.time ?? '10:10');
  const skin = skinOf(def);
  const color = skin?.wood ?? skin?.tint;
  // 第一個外觀 = 模型原本的樣子，不用換
  if (skin && color && skin !== skinOf({ kind, props: undefined })) {
    g.traverse(n => {
      const mesh = n as THREE.Mesh;
      if (mesh.isMesh && !(mesh.material as THREE.Material).transparent) mesh.material = tintedMaterial(mesh.material as THREE.Material, color, skin.id, spec.tint);
    });
  }
  return g;
}
