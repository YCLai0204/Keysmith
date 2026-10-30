import * as THREE from 'three';
import type { ObjectDef, ObjectKind } from '../core/types';
import { LID_PIVOT, animateLid, buildChest } from './chest';
import { buildClue, orientOnSurface } from './clue';
import { DOOR_LEAF, animateDoor, buildDoor } from './door';
import { buildButton } from './button';
import { buildFlashlight } from './flashlight';
import { buildKey } from './key';
import { SAFE_DOOR, animateHingedDoor, buildBookshelf, buildCabinet, buildClock, buildPainting, buildPlant, buildSafe, buildStairs } from './furniture';
import { buildLetter } from './letter';
import { buildNote } from './note';
import { buildRug } from './rug';
import { buildTable } from './table';
import { buildWindow } from './window';

/** 每種物件：怎麼建立 3D 模型、狀態改變時畫面怎麼變（update 回傳畫面是否有變化） */
interface ObjectBehavior {
  build(def: ObjectDef): THREE.Object3D;
  update?(node: THREE.Object3D, state: string): boolean;
}

/** 撿起來的東西：被拿走後消失 */
const hideWhenTaken = (n: THREE.Object3D, s: string) => {
  const visible = s !== 'taken';
  if (n.visible === visible) return false;
  n.visible = visible;
  return true;
};

const behaviors: Record<ObjectKind, ObjectBehavior> = {
  chest: { build: buildChest, update: (n, s) => animateLid(n, s === 'open') },
  key: { build: buildKey, update: hideWhenTaken },
  flashlight: { build: buildFlashlight, update: hideWhenTaken },
  door: { build: buildDoor, update: (n, s) => animateDoor(n, s === 'open') },
  safe: { build: buildSafe, update: (n, s) => animateHingedDoor(n, s === 'open') },
  cabinet: { build: buildCabinet, update: (n, s) => animateHingedDoor(n, s === 'open') },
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
  button: { build: buildButton },
};

/** 擺飾：可以移動，但玩家點了沒有反應，點擊判定也會穿過它們（例如點到箱子上的線索文字＝點箱子） */
const DECOR = new Set<ObjectKind>(['window', 'table', 'rug', 'clue', 'bookshelf', 'painting', 'clock', 'plant']);
export const isDecor = (kind: ObjectKind) => DECOR.has(kind);

/** 物件上會動的部分；貼在上面的線索會跟著一起動 */
export const MOVING_PARTS = [LID_PIVOT, DOOR_LEAF, SAFE_DOOR];

/** 依資料建立物件的 3D 模型，並標記 objectId 供點擊判斷 */
export function buildObject(def: ObjectDef): THREE.Object3D {
  const node = behaviors[def.kind].build(def);
  node.userData = { objectId: def.id, kind: def.kind };
  applyTransform(node, def);
  return node;
}

/** 套用位置與方向；線索文字依表面方向貼合，其他物件只繞垂直軸旋轉 */
export function applyTransform(node: THREE.Object3D, def: ObjectDef) {
  node.position.set(...def.position);
  if (def.kind === 'clue') orientOnSurface(node, def.normal ?? [0, 0, 1], def.rotationY ?? 0);
  // 貼在牆上的紙條：先往前翻 90° 讓紙面朝向房間（問號朝上），rotationY 變成在牆面上的旋轉
  else if (isWallMounted(def)) node.rotation.set(Math.PI / 2, def.rotationY ?? 0, 0);
  else node.rotation.set(0, def.rotationY ?? 0, 0);
}

/** 提示紙條可以貼在後牆上（放在箱子裡時不算） */
export const isWallMounted = (def: ObjectDef) => def.kind === 'note' && def.props?.mount === 'wall' && !def.parent;

/** 物件要加到父物件的哪個部分（箱蓋、門板或整個物件） */
export function attachTarget(parent: THREE.Object3D, def: ObjectDef): THREE.Object3D {
  return (def.part && parent.getObjectByName(def.part)) || parent;
}

/** 每一幀把遊戲狀態套到 3D 模型上（含子物件、3D 檢視中的複製品）；回傳是否有任何變化 */
export function syncObjects(root: THREE.Object3D, stateOf: (id: string) => string): boolean {
  let changed = false;
  root.traverse(n => {
    const { objectId, kind } = n.userData as { objectId?: string; kind?: ObjectKind };
    if (objectId && kind && behaviors[kind].update?.(n, stateOf(objectId))) changed = true;
  });
  return changed;
}

/** 從被點到的網格往上找，回傳所屬物件的 id；skipDecor 時跳過擺飾，找它所在的物件 */
export function findObjectId(obj: THREE.Object3D | null, skipDecor = false): string | null {
  for (let n = obj; n; n = n.parent) {
    const { objectId, kind } = n.userData as { objectId?: string; kind?: ObjectKind };
    if (typeof objectId === 'string' && !(skipDecor && kind && isDecor(kind))) return objectId;
  }
  return null;
}

/** 自己和所有上層都可見才算可見（被拿走的鑰匙不能再被點到） */
export function isVisible(obj: THREE.Object3D): boolean {
  for (let n: THREE.Object3D | null = obj; n; n = n.parent) if (!n.visible) return false;
  return true;
}
