import * as THREE from 'three';
import type { ObjectDef, ObjectKind } from '../core/types';
import { animateLid, buildChest } from './chest';
import { animateDoor, buildDoor } from './door';
import { buildKey } from './key';
import { buildLetter } from './letter';

/** 每種物件：怎麼建立 3D 模型、狀態改變時畫面怎麼變（update 回傳畫面是否有變化） */
interface ObjectBehavior {
  build(def: ObjectDef): THREE.Object3D;
  update?(node: THREE.Object3D, state: string): boolean;
}

const behaviors: Record<ObjectKind, ObjectBehavior> = {
  chest: { build: d => buildChest(d.props?.clue), update: (n, s) => animateLid(n, s === 'open') },
  key: {
    build: buildKey,
    update: (n, s) => {
      const visible = s !== 'taken';
      if (n.visible === visible) return false;
      n.visible = visible;
      return true;
    },
  },
  door: { build: buildDoor, update: (n, s) => animateDoor(n, s === 'open') },
  letter: { build: buildLetter },
};

/** 依資料建立物件的 3D 模型，並標記 objectId 供點擊判斷 */
export function buildObject(def: ObjectDef): THREE.Object3D {
  const node = behaviors[def.kind].build(def);
  node.userData = { objectId: def.id, kind: def.kind };
  node.position.set(...def.position);
  node.rotation.y = def.rotationY ?? 0;
  return node;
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

/** 從被點到的網格往上找，回傳所屬物件的 id */
export function findObjectId(obj: THREE.Object3D | null): string | null {
  for (let n = obj; n; n = n.parent) {
    if (typeof n.userData.objectId === 'string') return n.userData.objectId;
  }
  return null;
}

/** 自己和所有上層都可見才算可見（被拿走的鑰匙不能再被點到） */
export function isVisible(obj: THREE.Object3D): boolean {
  for (let n: THREE.Object3D | null = obj; n; n = n.parent) if (!n.visible) return false;
  return true;
}
