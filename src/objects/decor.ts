import * as THREE from 'three';
import type { ObjectDef, ObjectKind, Vec3 } from '../core/types';
import { bakeModel, modelTemplate, type ModelName } from '../scene/models';
import { tintedMaterial } from '../scene/tint';
import { setClockHands } from './clockHands';
import { isLidded, rigLid } from './modelLids';
import { skinOf } from './skins';

/**
 * 用現成模型（Poly Haven，CC0）做的家具、擺飾：扶手椅、沙發、圓咖啡桌、花瓶、床頭櫃、高背木椅、座鐘、半身像，
 * 第二批：床、老電視、落地鐘、油燈、藤籃、復古皮箱、立式黑板、吧台椅、酒桶、木條箱；
 * 第三批：課桌、課椅、醫藥箱、屏風、茶几、提燈、手提音響、相框、放大鏡、烏克麗麗。
 * 每種一個模型，縮放成 size（寬、高、深，公尺），底部中心在物件原點、正面朝 +z。
 * 外觀風格（props.skin）把模型的顏色換掉（照原本的明暗上色，木紋、布紋還看得到）；
 * 模型沒載入時畫一個同樣大小的簡單方塊，不會讓畫面壞掉。
 */
export type ModelDecorKind = 'armchair' | 'sofa' | 'coffeetable' | 'vase' | 'nightstand' | 'chair' | 'mantelclock' | 'bust'
  | 'bed' | 'tv' | 'grandclock' | 'oillamp' | 'basket' | 'suitcase' | 'chalkboard' | 'stool' | 'barrel' | 'crate'
  | 'schooldesk' | 'schoolchair' | 'medkit' | 'screen' | 'teatable' | 'lantern' | 'boombox' | 'photoframe' | 'magnifier' | 'ukulele';

interface ModelDecor {
  model: ModelName;
  /** 放進房間的大小（寬、高、深）；照模型實際的比例，只有高背木椅縮小了（原本 2.27 公尺，比門還高） */
  size: Vec3;
  /** 換外觀時只換非金屬的部分（wood）或整個換（all） */
  tint: 'wood' | 'all';
  /** 只換這些材質（名稱符合）的顏色，例如黑板只換木框、板子維持黑色；沒寫 = 全部 */
  tintOnly?: RegExp;
  /** 模型裡的玻璃（材質名稱有 glass）換成程式的透明玻璃：原本的玻璃貼圖壓縮後變成不透明的黑色，會擋住後面的鐘面、照片 */
  clearGlass?: boolean;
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
  bed: { model: 'gothicbed_01', size: [1.491, 1.534, 2.04], tint: 'wood', fallback: 0x5a3a26 },
  tv: { model: 'television_01', size: [0.6, 0.457, 0.471], tint: 'wood', fallback: 0x6a4a30 },
  grandclock: { model: 'vintage_grandfather_clock_01', size: [0.626, 2.191, 0.427], tint: 'wood', clearGlass: true, fallback: 0x4a2a1a },
  // 原本 0.8 公尺高（燈罩很長），縮成桌上放得下的 0.45 公尺
  oillamp: { model: 'vintage_oil_lamp', size: [0.124, 0.45, 0.124], tint: 'all', clearGlass: true, fallback: 0xb08d57 },
  basket: { model: 'wicker_basket_01', size: [0.383, 0.117, 0.294], tint: 'all', fallback: 0xb89060 },
  suitcase: { model: 'vintage_suitcase_01', size: [0.694, 0.568, 0.239], tint: 'wood', fallback: 0x46553e },
  chalkboard: { model: 'standing_chalkboard_01', size: [0.92, 1.509, 0.759], tint: 'wood', tintOnly: /frame/, fallback: 0x2a3a30 },
  stool: { model: 'bar_chair_round_01', size: [0.483, 0.751, 0.486], tint: 'wood', fallback: 0x6a4a30 },
  barrel: { model: 'wine_barrel_01', size: [0.742, 0.87, 0.756], tint: 'wood', fallback: 0x7a5030 },
  crate: { model: 'wooden_crate_01', size: [0.825, 0.35, 0.409], tint: 'wood', fallback: 0x9a7448 },
  schooldesk: { model: 'schooldesk_01', size: [0.712, 0.883, 0.546], tint: 'wood', fallback: 0x5c5047 },
  schoolchair: { model: 'schoolchair_01', size: [0.566, 1.006, 0.675], tint: 'wood', fallback: 0x50545e },
  medkit: { model: 'medical_box', size: [0.525, 0.098, 0.35], tint: 'all', fallback: 0xc03030 },
  screen: { model: 'chinese_screen_panels', size: [1.294, 1.603, 0.377], tint: 'wood', fallback: 0x503020 },
  teatable: { model: 'chinese_tea_table', size: [0.841, 0.499, 0.836], tint: 'wood', fallback: 0x503829 },
  lantern: { model: 'wooden_lantern_01', size: [0.221, 0.53, 0.235], tint: 'wood', clearGlass: true, fallback: 0x6f553e },
  // 原本 0.72 公尺寬，縮成 0.6；換外觀時整個機身換色（喇叭維持黑色）
  boombox: { model: 'boombox', size: [0.6, 0.39, 0.154], tint: 'all', tintOnly: /^boombox$/, fallback: 0x656565 },
  // 相框、放大鏡、烏克麗麗：製作素材時已經轉好方向（相框面朝前、放大鏡和烏克麗麗躺平），見 .tmp/assets-src/orient.mjs
  photoframe: { model: 'picture_frame_front', size: [0.201, 0.25, 0.1], tint: 'all', clearGlass: true, fallback: 0x6a4a30 },
  magnifier: { model: 'magnifying_glass_flat', size: [0.132, 0.027, 0.272], tint: 'all', fallback: 0x8a6a40 },
  ukulele: { model: 'ukulele_flat', size: [0.178, 0.051, 0.527], tint: 'wood', fallback: 0xa07040 },
};

export const isModelDecor = (kind: ObjectKind): kind is ModelDecorKind => kind in MODEL_DECOR;

/**
 * 座鐘的指針（製作素材時從鐘的本體拆出來的兩個零件，.tmp/assets-src/clockprep.mjs）：模型原本指著 3:00。
 * 兩根指針都繞鐘面中心轉：分針左右對稱（中心的 x 就是鐘面中心）、時針上下對稱（中心的 y 就是鐘面中心）。
 */
const MANTEL_HANDS = { hour: 'mantel_clock_hour_hand', minute: 'mantel_clock_minute_hand' };
/** 落地鐘的指針：原始檔裡指針零件的原點就在鐘面中心（模型載入時零件的位置會被烤進形狀裡，所以先記下來） */
const GRAND_HANDS = { hour: 'vintage_grandfather_clock_01_HourHand', minute: 'vintage_grandfather_clock_01_MinuteHand' };

/** 落地鐘、油燈的燈罩、提燈、相框的玻璃：和掛鐘一樣的淡淡半透明玻璃（大家共用一個，編輯器重建物件時不能釋放） */
let glass: THREE.MeshStandardMaterial | null = null;
function clearGlass() {
  glass ??= new THREE.MeshStandardMaterial({ name: 'clear_glass', color: 0xffffff, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.15, depthWrite: false });
  glass.userData.shared = true;
  return glass;
}

const baked = new Map<ModelDecorKind, THREE.Group | null>();
function modelOf(kind: ModelDecorKind): THREE.Group | null {
  if (!baked.has(kind)) {
    const { model, size, clearGlass: swapGlass } = MODEL_DECOR[kind];
    let toBaked = (v: THREE.Vector3) => v;
    const g = bakeModel(model,
      s => new THREE.Vector3(size[0] / s.x, size[1] / s.y, size[2] / s.z),
      (box, k) => {
        const c = box.getCenter(new THREE.Vector3());
        const o = new THREE.Vector3(c.x * k.x, box.min.y * k.y, c.z * k.z);
        toBaked = v => v.multiply(k).sub(o);      // 原始模型的座標 → 烤好的座標
        return o;
      });
    if (g && kind === 'mantelclock') pivotHands(g, MANTEL_HANDS);
    if (g && kind === 'grandclock') {
      const src = modelTemplate(model)!;
      src.updateWorldMatrix(true, true);
      const hand = src.getObjectByName(GRAND_HANDS.hour);
      if (hand) pivotHands(g, GRAND_HANDS, toBaked(new THREE.Vector3().setFromMatrixPosition(hand.matrixWorld)));
    }
    // 木條箱、酒桶、復古皮箱、醫藥箱：蓋子拆出來可以打開（modelLids.ts）
    if (g && isLidded(kind)) rigLid(kind, g);
    if (g && swapGlass) g.traverse(n => { const m = n as THREE.Mesh; if (m.isMesh && /glass/.test((m.material as THREE.Material).name)) m.material = clearGlass(); });
    baked.set(kind, g);
  }
  return baked.get(kind)!;
}

/**
 * 把指針的旋轉中心移到鐘面中心（形狀往回移、零件本身放到鐘面中心），之後只要設定 rotation.z。
 * 沒給中心的話（座鐘）：分針左右對稱、時針上下對稱，用兩根指針的範圍算出來
 */
function pivotHands(g: THREE.Group, names: { hour: string; minute: string }, at?: THREE.Vector3) {
  const hour = g.getObjectByName(names.hour) as THREE.Mesh | undefined, minute = g.getObjectByName(names.minute) as THREE.Mesh | undefined;
  if (!hour || !minute) return;
  const center = (m: THREE.Mesh) => { m.geometry.computeBoundingBox(); return m.geometry.boundingBox!.getCenter(new THREE.Vector3()); };
  const pivot = at ? new THREE.Vector3(at.x, at.y, 0) : new THREE.Vector3(center(minute).x, center(hour).y, 0);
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
  if (kind === 'mantelclock' || kind === 'grandclock') setClockHands(g, def.props?.time ?? '10:10');
  const skin = skinOf(def);
  const color = skin?.wood ?? skin?.tint;
  // 第一個外觀 = 模型原本的樣子，不用換
  if (skin && color && skin !== skinOf({ kind, props: undefined })) {
    g.traverse(n => {
      const mesh = n as THREE.Mesh;
      const mat = mesh.material as THREE.Material;
      if (spec.tintOnly && !spec.tintOnly.test(mat?.name ?? '')) return;
      if (mesh.isMesh && !mat.transparent && !mesh.userData.keepColor) mesh.material = tintedMaterial(mesh.material as THREE.Material, color, skin.id, spec.tint);
    });
  }
  return g;
}
