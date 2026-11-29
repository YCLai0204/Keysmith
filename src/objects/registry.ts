import * as THREE from 'three';
import { isOnSurface } from '../core/compile';
import { isClockKind } from '../core/locks';
import type { ObjectDef, ObjectKind, Project } from '../core/types';
import { LID_PIVOT, animateLid, buildChest } from './chest';
import { buildClue, orientOnSurface } from './clue';
import { DOOR_LEAF, animateDoor, buildDoor } from './door';
import { buildButton } from './button';
import { buildCandle, setCandleLit } from './candle';
import { DESK_DRAWER, animateDrawer, buildDesk } from './desk';
import { buildFlashlight } from './flashlight';
import { animateHotspot, buildHotspot } from './hotspot';
import { buildKey } from './key';
import { buildLighter } from './lighter';
import { buildPart } from './part';
import { buildTrinket } from './trinket';
import { SAFE_DOOR, animateHingedDoor, buildBookshelf, buildCabinet, buildClock, buildPainting, buildPlant, buildSafe, buildStairs } from './furniture';
import { addContactShadow } from './contactShadow';
import { buildLetter } from './letter';
import { buildNote } from './note';
import { buildRug } from './rug';
import { buildTable } from './table';
import { buildWindow } from './window';
import { buildModelDecor } from './decor';
import { MODEL_LID, animateModelLid } from './modelLids';

/** 建立模型時可以參考的整個專案（例如零件要知道組合後變成什麼）；沒有就當成沒有組合 */
export interface BuildContext {
  project?: Project;
}

/** 每種物件：怎麼建立 3D 模型、狀態改變時畫面怎麼變（update 回傳畫面是否有變化） */
interface ObjectBehavior {
  build(def: ObjectDef, ctx: BuildContext): THREE.Object3D;
  update?(node: THREE.Object3D, state: string): boolean;
}

/** 撿起東西的動畫多久（毫秒）、往上飄多高（公尺） */
const PICKUP_MS = 450, PICKUP_RISE = 0.3;

/**
 * 撿起來的東西：被拿走時往上飄、轉半圈、縮小，然後消失。
 * 動畫進行中回傳 true（畫面要繼續重畫），播完就一直是 false。
 */
const hideWhenTaken = (n: THREE.Object3D, s: string) => {
  const ud = n.userData as { takenAt?: number; baseY?: number; baseRotY?: number; baseScale?: number };
  if (s !== 'taken') {
    if (n.visible && ud.takenAt === undefined) return false;
    // 回到沒被拿走的狀態（例如重新開始）：放回原位
    if (ud.takenAt !== undefined) {
      n.position.y = ud.baseY!;
      n.rotation.y = ud.baseRotY!;
      n.scale.setScalar(ud.baseScale!);
      delete ud.takenAt;
    }
    n.visible = true;
    return true;
  }
  if (!n.visible) return false;
  const now = performance.now();
  if (ud.takenAt === undefined) Object.assign(ud, { takenAt: now, baseY: n.position.y, baseRotY: n.rotation.y, baseScale: n.scale.x });
  const t = Math.min(1, (now - ud.takenAt!) / PICKUP_MS);
  const ease = 1 - (1 - t) ** 3;           // 一開始快、最後慢下來
  n.position.y = ud.baseY! + PICKUP_RISE * ease;
  n.rotation.y = ud.baseRotY! + Math.PI * ease;
  n.scale.setScalar(ud.baseScale! * (1 - t * t));
  if (t >= 1) n.visible = false;
  return true;
};

/** 現成模型的箱子：蓋子打開 / 關上 */
const lidded: ObjectBehavior = { build: buildModelDecor, update: (n, s) => animateModelLid(n, s === 'open') };

const behaviors: Record<ObjectKind, ObjectBehavior> = {
  chest: { build: buildChest, update: (n, s) => animateLid(n, s === 'open') },
  key: { build: buildKey, update: hideWhenTaken },
  flashlight: { build: buildFlashlight, update: hideWhenTaken },
  lighter: { build: buildLighter, update: hideWhenTaken },
  part: { build: buildPart, update: hideWhenTaken },
  trinket: { build: buildTrinket, update: hideWhenTaken },
  door: { build: buildDoor, update: (n, s) => animateDoor(n, s === 'open') },
  safe: { build: buildSafe, update: (n, s) => animateHingedDoor(n, s === 'open') },
  cabinet: { build: buildCabinet, update: (n, s) => animateHingedDoor(n, s === 'open') },
  desk: { build: buildDesk, update: (n, s) => animateDrawer(n, s === 'open') },
  stairs: { build: buildStairs },
  bookshelf: { build: buildBookshelf },
  painting: { build: buildPainting },
  clock: { build: buildClock },
  plant: { build: buildPlant },
  letter: { build: buildLetter },
  note: { build: buildNote },
  window: { build: buildWindow },
  table: { build: buildTable },
  rug: { build: buildRug },
  clue: { build: buildClue },
  hotspot: { build: buildHotspot, update: (n, s) => animateHotspot(n, s === 'open') },
  button: { build: buildButton },
  candle: { build: buildCandle, update: (n, s) => setCandleLit(n, s === 'open') },
  armchair: { build: buildModelDecor },
  sofa: { build: buildModelDecor },
  coffeetable: { build: buildModelDecor },
  vase: { build: buildModelDecor },
  nightstand: { build: buildModelDecor },
  chair: { build: buildModelDecor },
  mantelclock: { build: buildModelDecor },
  bust: { build: buildModelDecor },
  bed: { build: buildModelDecor },
  tv: { build: buildModelDecor },
  grandclock: { build: buildModelDecor },
  oillamp: { build: buildModelDecor },
  basket: { build: buildModelDecor },
  suitcase: lidded,
  chalkboard: { build: buildModelDecor },
  stool: { build: buildModelDecor },
  barrel: lidded,
  crate: lidded,
  schooldesk: { build: buildModelDecor },
  schoolchair: { build: buildModelDecor },
  medkit: lidded,
  screen: { build: buildModelDecor },
  teatable: { build: buildModelDecor },
  lantern: { build: buildModelDecor },
  boombox: { build: buildModelDecor },
  photoframe: { build: buildModelDecor },
  // 放大鏡：設成玩家可以撿起來用（有 gives）時，撿走就不見
  magnifier: { build: buildModelDecor, update: hideWhenTaken },
  ukulele: { build: buildModelDecor },
};

/**
 * 擺飾：可以移動，但玩家點了沒有反應，點擊判定也會穿過它們（例如點到箱子上的線索文字＝點箱子）。
 * 燭台設成要用打火機點的話就不算擺飾（玩家要點得到它）。
 * 木條箱、酒桶、復古皮箱、醫藥箱可以打開，不算擺飾。
 */
const DECOR = new Set<ObjectKind>(['window', 'table', 'rug', 'clue', 'bookshelf', 'painting', 'clock', 'plant', 'candle',
  'armchair', 'sofa', 'coffeetable', 'vase', 'nightstand', 'chair', 'mantelclock', 'bust',
  'bed', 'tv', 'grandclock', 'oillamp', 'basket', 'chalkboard', 'stool',
  'schooldesk', 'schoolchair', 'screen', 'teatable', 'lantern', 'boombox', 'photoframe', 'magnifier', 'ukulele']);
export const isDecor = (def: Pick<ObjectDef, 'kind' | 'requires' | 'lock' | 'gives'>) =>
  DECOR.has(def.kind) && def.requires == null && !def.lock && !(def.kind === 'magnifier' && def.gives);
/** 畫框放了自己的照片：試玩時點了可以放大看照片 */
export const isPhoto = (def: Pick<ObjectDef, 'kind' | 'props'>) => def.kind === 'painting' && !!def.props?.image;

/** 試玩時點了會穿過去的擺飾（時鐘例外：點了可以放大看指針；放了照片的畫框也例外：點了放大看照片） */
export const passesClicks = (def: Pick<ObjectDef, 'kind' | 'requires' | 'lock' | 'gives' | 'props'>) => isDecor(def) && !isClockKind(def.kind) && !isPhoto(def);

/** 站在地上的家具：底下加一圈淡淡的接觸陰影，看起來是放在地上，不是浮著 */
const STANDING = new Set<ObjectKind>(['chest', 'safe', 'cabinet', 'desk', 'bookshelf', 'table', 'plant', 'candle', 'stairs',
  'armchair', 'sofa', 'coffeetable', 'nightstand', 'chair', 'vase', 'bust',
  'bed', 'tv', 'grandclock', 'oillamp', 'basket', 'suitcase', 'chalkboard', 'stool', 'barrel', 'crate',
  'schooldesk', 'schoolchair', 'medkit', 'screen', 'teatable', 'lantern', 'boombox', 'photoframe', 'magnifier', 'ukulele']);

/** 物件上會動的部分；貼在上面的線索會跟著一起動 */
export const MOVING_PARTS = [LID_PIVOT, DOOR_LEAF, SAFE_DOOR, DESK_DRAWER, MODEL_LID];

/** 依資料建立物件的 3D 模型，並標記 objectId 供點擊判斷 */
export function buildObject(def: ObjectDef, ctx: BuildContext = {}): THREE.Object3D {
  // 不認得的種類（理論上讀檔時已經清掉）：畫成空的，不要讓整個畫面壞掉
  const node = behaviors[def.kind]?.build(def, ctx) ?? new THREE.Group();
  node.userData = { ...node.userData, objectId: def.id, kind: def.kind, decor: passesClicks(def) };
  if (STANDING.has(def.kind) && !def.parent) addContactShadow(node);
  applyTransform(node, def);
  return node;
}

/** 套用位置與方向；線索文字、暗格依表面方向貼合，其他物件只繞垂直軸旋轉 */
export function applyTransform(node: THREE.Object3D, def: ObjectDef) {
  node.position.set(...def.position);
  if (isOnSurface(def)) orientOnSurface(node, def.normal ?? [0, 0, 1], def.rotationY ?? 0);
  // 貼在牆上的紙條：先往前翻 90° 讓紙面朝向房間（問號朝上），rotationY 變成在牆面上的旋轉
  else if (isWallMounted(def)) node.rotation.set(Math.PI / 2, def.rotationY ?? 0, 0);
  else node.rotation.set(0, def.rotationY ?? 0, 0);
}

/** 手寫紙條可以貼在後牆上（放在箱子裡時不算） */
export const isWallMounted = (def: ObjectDef) => def.kind === 'note' && def.props?.mount === 'wall' && !def.parent;

/**
 * 物件要加到父物件的哪個部分（箱蓋、門板或整個物件）。
 * 放進去（不是貼在表面）的東西：父物件有指定裝東西的部分（書桌的抽屜）就放在那裡，跟著一起拉出來。
 * 放在上面的東西：蓋子用推的（木條箱、酒桶）就放在蓋子上，跟著一起推開。
 */
export function attachTarget(parent: THREE.Object3D, def: ObjectDef): THREE.Object3D {
  const { contents, topPart } = parent.userData as { contents?: string; topPart?: string };
  return (def.part && parent.getObjectByName(def.part))
    || (contents && !isOnSurface(def) && !def.onTop && parent.getObjectByName(contents))
    || (topPart && !isOnSurface(def) && def.onTop && parent.getObjectByName(topPart))
    || parent;
}

/** 每一幀把遊戲狀態套到 3D 模型上（含子物件、3D 檢視中的複製品）；回傳是否有任何變化 */
export function syncObjects(root: THREE.Object3D, stateOf: (id: string) => string): boolean {
  let changed = false;
  root.traverse(n => {
    const { objectId, kind } = n.userData as { objectId?: string; kind?: ObjectKind };
    if (objectId && kind && behaviors[kind]?.update?.(n, stateOf(objectId))) changed = true;
  });
  return changed;
}

/** 從被點到的網格往上找，回傳所屬物件的 id；skipDecor 時跳過擺飾，找它所在的物件 */
export function findObjectId(obj: THREE.Object3D | null, skipDecor = false): string | null {
  for (let n = obj; n; n = n.parent) {
    const { objectId, decor } = n.userData as { objectId?: string; decor?: boolean };
    if (typeof objectId === 'string' && !(skipDecor && decor)) return objectId;
  }
  return null;
}

/** 自己和所有上層都可見才算可見（被拿走的鑰匙不能再被點到） */
export function isVisible(obj: THREE.Object3D): boolean {
  for (let n: THREE.Object3D | null = obj; n; n = n.parent) if (!n.visible) return false;
  return true;
}
