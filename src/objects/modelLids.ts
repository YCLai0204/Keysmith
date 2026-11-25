import * as THREE from 'three';
import type { ObjectKind } from '../core/types';

/**
 * 現成模型的箱子（木條箱、酒桶、復古皮箱、醫藥箱）：可以上鎖、放東西進去，打開時蓋子會動。
 * 模型的蓋子本來就是分開的零件，製作模型時（decor.ts 的 modelOf）把蓋子放進 MODEL_LID 群組，
 * 放進去的東西掛在 MODEL_CONTENTS 群組（原點 = 托盤中心；打開時和物件的方向一樣，放的位置都用打開時算）。
 * 托盤高度、內側大小都是從模型裡面射線量出來的（.tmp/e2e/measure.mjs）。
 */
export const MODEL_LID = 'modelLid';
export const MODEL_CONTENTS = 'modelContents';

export type LiddedKind = 'crate' | 'barrel' | 'suitcase' | 'medkit';

interface LidSpec {
  /** 會動的零件（模型裡的名稱） */
  parts: string[];
  /**
   * hinge：繞轉軸轉（axis x = 蓋子往後掀 / 往前倒，at = 轉軸在蓋子範圍的哪裡）；
   * slide：往上抬 lift 再往旁邊推 dx / 往前推 dz，推完放下來到 rest（蓋子底面剛好架在箱口上，不會浮在半空中）
   * （木條箱、酒桶的蓋子上可以放東西，用推的才不會把上面的東西翻倒，會跟著蓋子走）
   */
  move: { type: 'hinge'; angle: number; at: (lid: THREE.Box3) => THREE.Vector3 } | { type: 'slide'; lift: number; rest: number; dx: number; dz: number };
  /** 蓋子往上移、縮小一點（酒桶：桶蓋原本凹在桶口下面 3 公分，移到和桶口一樣高，裡面的東西才看得到） */
  seat?: { raise: number; shrink: number };
  /** 裡面放東西的托盤：高度、中心、可以放的半寬 / 半深（打開時的物件座標）；鑰匙的中心在這個高度，底板在下面 1 公分 */
  tray: { y: number; cx: number; cz: number; hx: number; hz: number };
  /** 開口（點選時判斷是不是從開口看進去）：開口平面的高度、寬、深 */
  opening: { h: number; w: number; d: number };
  /**
   * 加一層假的底：箱子太深時放進去的東西被前面的箱壁擋住（玩家的鏡頭大約往下看 12°～17°），墊高到靠近開口；
   * 托盤也盡量靠後面（離前面的箱壁越遠越看得到）
   */
  floor?: ({ shape: 'box'; w: number; d: number } | { shape: 'disk'; r: number }) & { cz: number; color: number };
}

/** 復古皮箱的前半片往前倒到地上（不是剛好 90°，不然外殼會和地板疊在一起閃爍） */
const SUITCASE_OPEN = 1.56;
/**
 * 前半片的轉軸：放在前半片底邊的正中間（離接縫、離地都是半片厚度的一半）。
 * 這樣倒下後外殼貼著地、原本的底邊立在後半片的接縫前面，兩半連在一起；
 * 以前繞最前面的邊倒下，倒下後和後半片中間空了一個前半片的厚度，看起來像斷開。
 */
const suitcaseHinge = (lid: THREE.Box3) => {
  const half = (lid.max.z - lid.min.z) / 2;
  return new THREE.Vector3(0, lid.min.y + half, lid.min.z + half);
};

export const LIDS: Record<LiddedKind, LidSpec> = {
  // 內側 x ±0.323、z -0.178～0.161、箱口 0.322、蓋子底下 0.308；蓋子推開後露出左半邊，托盤放在左半邊偏後面；墊一層木屑。
  // 前面的鎖扣留在箱子上（跟著蓋子推的話會穿過前面的箱壁）。
  // 蓋子底面 0.308 嵌在箱壁頂端 0.322 下面：推開後放下到 0.322 架在箱壁上；推 0.37 讓蓋子的左緣剛好過了鎖扣（x 0.01）
  crate: {
    parts: ['wooden_crate_01_lid'],
    move: { type: 'slide', lift: 0.03, rest: 0.014, dx: 0.37, dz: 0 },
    tray: { y: 0.28, cx: -0.165, cz: -0.05, hx: 0.15, hz: 0.12 },
    opening: { h: 0.322, w: 0.33, d: 0.34 },
    floor: { shape: 'box', w: 0.644, d: 0.337, cz: -0.008, color: 0xb8975e },
  },
  // 桶口 0.87、內側半徑 0.278～0.288。玩家的鏡頭離酒桶 5 公尺、只往下看 8° 左右，桶子裡面幾乎看不到，
  // 所以桶蓋移到和桶口一樣高（0.851～0.866，縮小一點才不會卡進桶板），裡面墊高到 0.828，放在左半邊；
  // 桶蓋抬起來往右推（往前推會擋住看進去的視線）
  barrel: {
    parts: ['wine_barrel_01_Lid'],
    seat: { raise: 0.03, shrink: 0.965 },
    // 桶蓋底面 0.851、桶口 0.87：推開後放下到 0.871 架在桶口上
    move: { type: 'slide', lift: 0.03, rest: 0.02, dx: 0.3, dz: 0 },
    tray: { y: 0.838, cx: -0.13, cz: -0.02, hx: 0.1, hz: 0.12 },
    opening: { h: 0.87, w: 0.26, d: 0.5 },
    floor: { shape: 'disk', r: 0.282, cz: -0.007, color: 0x4a2c1c },
  },
  // 前半片的內側：x ±0.336、高 0.03～0.52、外殼厚 0.019、前半片厚 0.106（z 0.013～0.119）；
  // 倒下來後東西放在前半片裡（殼底離地 0.019），前半片在 z 0.013～0.557
  suitcase: {
    parts: ['vintage_suitcase_01_top'],
    move: { type: 'hinge', angle: SUITCASE_OPEN, at: suitcaseHinge },
    tray: { y: 0.029, cx: 0, cz: 0.288, hx: 0.31, hz: 0.225 },
    opening: { h: 0.102, w: 0.66, d: 0.48 },
  },
  // 內側 x ±0.254、z ±0.16、底 0.005、蓋子底下 0.065；蓋子以後緣為軸往後掀；墊高到 0.044（和內側一樣的深灰色）
  medkit: {
    parts: ['medical_box_lid'],
    move: { type: 'hinge', angle: -1.9, at: lid => new THREE.Vector3(0, lid.min.y, lid.min.z) },
    tray: { y: 0.045, cx: 0, cz: 0, hx: 0.23, hz: 0.14 },
    opening: { h: 0.079, w: 0.5, d: 0.32 },
    floor: { shape: 'box', w: 0.506, d: 0.32, cz: -0.003, color: 0x2c2e31 },
  },
};

export const isLidded = (kind: ObjectKind): kind is LiddedKind => kind in LIDS;

/**
 * 把烤好的模型整理成可以打開的樣子（只做一次，之後每個物件複製這一份）：
 * 蓋子放進 MODEL_LID（轉軸在蓋子的邊上，或推開時原點不動）、加托盤和假的底、放東西的群組。
 */
export function rigLid(kind: LiddedKind, g: THREE.Group) {
  const spec = LIDS[kind];
  const meshes = spec.parts.map(n => g.getObjectByName(n)).filter((m): m is THREE.Mesh => !!(m as THREE.Mesh | undefined)?.isMesh);
  if (!meshes.length) return;
  if (spec.seat) {
    const { raise, shrink } = spec.seat;
    for (const m of meshes) {
      m.geometry.computeBoundingBox();
      const c = m.geometry.boundingBox!.getCenter(new THREE.Vector3());
      m.geometry.translate(-c.x, 0, -c.z).scale(shrink, 1, shrink).translate(c.x, raise, c.z);
    }
  }
  const pivot = new THREE.Group();
  pivot.name = MODEL_LID;
  if (spec.move.type === 'hinge') {
    const box = new THREE.Box3();
    for (const m of meshes) { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox!); }
    const at = spec.move.at(box);
    pivot.position.copy(at);
    for (const m of meshes) m.geometry.translate(-at.x, -at.y, -at.z);
  }
  pivot.userData.lid = { ...spec.move, at: undefined, base: pivot.position.toArray() };
  for (const m of meshes) pivot.add(m);
  g.add(pivot);

  // 放東西的群組：打開時原點在托盤中心（y = 0，放進去的東西 y = 托盤高度）
  const contents = new THREE.Group();
  contents.name = MODEL_CONTENTS;
  const open = new THREE.Vector3(spec.tray.cx, 0, spec.tray.cz);
  if (spec.move.type === 'hinge' && kind === 'suitcase') {
    // 跟著前半片一起倒下：在轉軸座標裡反轉回去，打開（轉 SUITCASE_OPEN）時剛好和物件同方向
    const back = new THREE.Euler(-spec.move.angle, 0, 0);
    contents.rotation.copy(back);
    contents.position.copy(open.clone().sub(pivot.position).applyEuler(back));
    pivot.add(contents);
  } else {
    contents.position.copy(open);
    g.add(contents);
  }
  g.userData.contents = MODEL_CONTENTS;
  // 推開的蓋子：放在上面的東西掛在蓋子上，一起推開
  if (spec.move.type === 'slide') g.userData.topPart = MODEL_LID;

  if (spec.floor) {
    const mat = new THREE.MeshStandardMaterial({ color: spec.floor.color, roughness: 0.95 });
    const geo = spec.floor.shape === 'box'
      ? new THREE.BoxGeometry(spec.floor.w, 0.02, spec.floor.d)
      : new THREE.CylinderGeometry(spec.floor.r, spec.floor.r, 0.02, 40);
    const floor = new THREE.Mesh(geo, mat);
    floor.name = 'modelTrayFloor';
    floor.userData.keepColor = true;        // 換外觀時不換色
    floor.position.set(0, spec.tray.y - 0.02, spec.floor.cz);
    floor.receiveShadow = true;
    g.add(floor);
  }
}

/** 每一幀讓蓋子平滑地開 / 關；回傳這一幀是否還在動 */
export function animateModelLid(node: THREE.Object3D, open: boolean): boolean {
  const pivot = node.getObjectByName(MODEL_LID);
  const lid = pivot?.userData.lid as ({ type: 'hinge'; angle: number } | { type: 'slide'; lift: number; rest: number; dx: number; dz: number }) & { base: number[]; t?: number } | undefined;
  if (!pivot || !lid) return false;
  const goal = open ? 1 : 0;
  let t = lid.t ?? 0;
  if (Math.abs(goal - t) < 1e-3) {
    if (t === goal) return false;
    t = goal;
  } else t += (goal - t) * 0.12;
  lid.t = t;
  if (lid.type === 'hinge') pivot.rotation.x = lid.angle * t;
  else {
    // 先抬起來（前 35%），再往旁邊推，最後 15% 放下來架在箱口上（關上時倒過來：抬起來、推回去、放下）
    const [bx, by, bz] = lid.base;
    const smooth = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };
    const ease = smooth((t - 0.25) / 0.6);
    const y = lid.lift * Math.min(1, t / 0.35) - (lid.lift - lid.rest) * smooth((t - 0.85) / 0.15);
    pivot.position.set(bx + lid.dx * ease, by + y, bz + lid.dz * ease);
  }
  return true;
}
