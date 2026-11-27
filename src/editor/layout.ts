import { isOnSurface } from '../core/compile';
import { TRINKETS, trinketLook } from '../core/items';
import type { ObjectDef, ObjectKind, SceneDef, Vec3 } from '../core/types';
import { CONTAINERS, holderFor, isContainer, onTopOf, type ContainerSpec } from '../objects/containers';
import { MODEL_DECOR } from '../objects/decor';
import { isWallMounted } from '../objects/registry';
import { BACK_Z, ROOM_D, ROOM_W } from '../scene/room';

/**
 * 物件擺放規則：每個物件佔一個「碰撞箱」（跟著物件旋轉的長方體），
 * 同一層（地板 / 後牆 / 某個箱子的托盤）的碰撞箱不能重疊；位置也限制在房間範圍內。
 * 編輯器選取時畫出的黃色外框就是這個碰撞箱，看到的就是實際判定的範圍。
 */

/** 物件在哪一層互相碰撞：地板、後牆、某個箱子的托盤；null = 不參與碰撞（地毯、線索文字） */
type Layer = 'floor' | 'wall' | `tray:${string}`;

/** 碰撞箱（物件自己的座標，沒有旋轉時）：size = 寬、高、深，center = 中心相對物件原點的位置 */
export interface Footprint { size: Vec3; center: Vec3 }

/** 依照各物件 3D 模型的實際尺寸（見 src/objects/） */
export const FOOTPRINT: Partial<Record<ObjectKind, Footprint>> = {
  chest: { size: [0.845, 0.615, 0.52], center: [0, 0.307, 0] },      // Poly Haven 的寶箱模型（箱蓋關著時）
  safe: { size: [0.6, 0.7, 0.64], center: [0, 0.35, 0.045] },        // 含門上的轉盤和把手
  cabinet: { size: [0.8, 1.2, 0.49], center: [0, 0.6, 0.02] },
  desk: { size: [1.2, 0.76, 0.606], center: [0, 0.38, 0.003] },    // 桌面 + 抽屜的把手（關著時）
  bookshelf: { size: [1.0, 1.9, 0.32], center: [0, 0.95, 0] },
  stairs: { size: [1.08, 2.0, 1.28], center: [0.04, 1.0, 0] },
  plant: { size: [0.4, 0.9, 0.43], center: [0, 0.45, 0] },       // Poly Haven 的盆栽模型縮到 0.9 公尺高
  candle: { size: [0.5, 1.36, 0.26], center: [0, 0.68, 0] },        // 三支蠟燭的寬度（一支的也用這個，比較好選）
  painting: { size: [1.0, 0.77, 0.035], center: [0, 0, 0.02] },    // Poly Haven 的畫框模型
  clock: { size: [0.45, 0.45, 0.066], center: [0, 0, 0.033] },     // Poly Haven 的掛鐘模型
  button: { size: [0.224, 0.28, 0.06], center: [0, 0, 0.03] },   // 底板 0.16×0.2 放大 1.4 倍
  key: { size: [0.24, 0.02, 0.08], center: [-0.004, 0, 0] },
  flashlight: { size: [0.21, 0.064, 0.064], center: [0, 0.032, 0] },
  lighter: { size: [0.157, 0.128, 0.028], center: [0.002, 0.064, 0] },  // Poly Haven 的復古打火機模型（蓋子打開）
  part: { size: [0.093, 0.014, 0.093], center: [0, 0.007, 0] },        // 一片拼圖，見 objects/part.ts
  letter: { size: [0.42, 0.012, 0.28], center: [0, 0.006, 0] },
  note: { size: [0.2, 0.006, 0.2], center: [0, 0.003, 0] },
  table: { size: [0.7, 1.23, 0.5], center: [0, 0.615, 0] },         // 桌面 + 檯燈
  rug: { size: [3, 0.01, 2], center: [0, 0, 0] },
  door: { size: [1.09, 2.2, 0.1], center: [0, 1.1, 0] },
  window: { size: [1.7, 1.4, 0.25], center: [0, -0.015, 0.065] },    // 含下方窗台
  // 現成模型的家具、擺飾（objects/decor.ts）：模型縮放成剛好這個大小，底部中心在原點
  ...Object.fromEntries(Object.entries(MODEL_DECOR).map(([k, m]) => [k, { size: m.size, center: [0, m.size[1] / 2, 0] as Vec3 }])),
};

/**
 * 放在桌面上時要往上墊多少：鑰匙的原點在正中間（厚 2 公分），信封、紙條墊一點點才不會和桌面閃爍；
 * 箱子裡面：托盤高度本來就留了鑰匙的空間（containers.ts 的 keyRoom），鑰匙不用墊，其他東西先往下再墊這麼多
 */
const TOP_LIFT: Partial<Record<ObjectKind, number>> = { key: 0.01, letter: 0.002, note: 0.002, part: 0.001, trinket: 0.001 };

/** 箱子內部托盤的半寬 / 半深 */
/** 地板上物件中心最遠可以到哪（太前面會跑出鏡頭） */
const FRONT_Z = 1.3;
/** 後牆的護牆板有厚度，地上的東西不能塞進去 */
const BACK_LIMIT = BACK_Z + 0.06;
const WINDOW_Y = { min: 1.65, max: 2.2 };
const GAP = 0.01;

export const isWallKind = (kind: ObjectKind) => kind === 'door' || kind === 'window' || kind === 'painting' || kind === 'clock' || kind === 'button';
/** 這個物件現在在後牆上（門、窗，或貼在牆上的手寫紙條） */
export const isOnWall = (def: ObjectDef) => (isWallKind(def.kind) && !def.parent) || isWallMounted(def);
/** 牆上紙條的高度範圍（中心點），以及護牆板的高度（紙條在這以下要貼在護牆板前面） */
const NOTE_Y = { min: 0.35, max: 2.7 };
const WAINSCOT_TOP = 0.97;
export const WALL_Z = BACK_Z;
/** 門的位置固定貼在牆前一點（門框有厚度） */
export const DOOR_Z = BACK_Z + 0.1;

/** 平面上的長方形（會旋轉）：中心、兩個方向的半長、旋轉角度 */
interface Box2 { cx: number; cy: number; hx: number; hy: number; rot: number }

function layerOf(def: ObjectDef): Layer | null {
  if (isOnSurface(def) || def.kind === 'rug') return null;
  if (def.parent) return `tray:${def.parent}${def.onTop ? ':top' : ''}`;    // 書桌裡面和上面是不同的兩層
  return isOnWall(def) ? 'wall' : 'floor';
}

/** 牆上的紙條在牆面上佔 20×20 公分，中心就是物件位置 */
const WALL_NOTE: Footprint = { size: [0.2, 0.2, 0.01], center: [0, 0, 0] };
/** 物件的碰撞箱（小東西照樣子不同，其他照種類；線索文字沒有，用文字本身的大小） */
export const objectFootprint = (def: Pick<ObjectDef, 'kind' | 'props'>): Footprint | undefined =>
  def.kind === 'trinket' ? TRINKETS[trinketLook(def)] : FOOTPRINT[def.kind];
const footprintOf = (def: ObjectDef): Footprint =>
  (isWallMounted(def) ? WALL_NOTE : objectFootprint(def)) ?? { size: [0.2, 0.2, 0.2], center: [0, 0.1, 0] };

/** 碰撞用的長方形：地上的東西看俯視（x, z，會旋轉），牆上的東西看正面（x, y） */
function boxOf(def: ObjectDef, p: Vec3, rot = def.rotationY ?? 0): Box2 {
  const { size, center } = footprintOf(def);
  if (isOnWall(def)) {
    return { cx: p[0] + center[0], cy: p[1] + center[1], hx: size[0] / 2, hy: size[1] / 2, rot: 0 };
  }
  // three.js 繞 y 軸轉 rot：物件的 x 方向變成 (cos, -sin)（俯視的 x, z）
  const c = Math.cos(rot), s = Math.sin(rot);
  return { cx: p[0] + center[0] * c + center[2] * s, cy: p[2] - center[0] * s + center[2] * c, hx: size[0] / 2, hy: size[2] / 2, rot };
}

/** 兩個會旋轉的長方形是否重疊（分離軸判定：在任一邊的方向上投影分得開就沒重疊） */
function overlaps(a: Box2, b: Box2, gap = GAP): boolean {
  const axes = (r: number): [number, number][] => [[Math.cos(r), -Math.sin(r)], [Math.sin(r), Math.cos(r)]];
  const radius = (box: Box2, [ax, ay]: [number, number]) => {
    const [[ux, uy], [vx, vy]] = axes(box.rot);
    return box.hx * Math.abs(ux * ax + uy * ay) + box.hy * Math.abs(vx * ax + vy * ay);
  };
  const dx = b.cx - a.cx, dy = b.cy - a.cy;
  return [...axes(a.rot), ...axes(b.rot)].every(axis =>
    Math.abs(dx * axis[0] + dy * axis[1]) < radius(a, axis) + radius(b, axis) + gap);
}

/** 旋轉後在 x、z 方向各佔多寬（只用來限制不要超出房間） */
function halfExtents(def: ObjectDef, rot = def.rotationY ?? 0): [number, number] {
  const b = boxOf(def, [0, 0, 0], rot);
  const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot));
  return [Math.abs(b.cx) + c * b.hx + s * b.hy, Math.abs(b.cy) + s * b.hx + c * b.hy];
}

/** 把位置限制在可以放的範圍內 */
/** scene：放在容器裡的東西要知道是哪種容器（不同容器裡面的空間大小不同） */
export function clampPosition(def: ObjectDef, p: Vec3, scene?: SceneDef, rot = def.rotationY ?? 0): Vec3 {
  const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
  if (isOnSurface(def)) return p;
  if (def.parent) {
    const [hx, hz] = halfExtents(def, rot);
    const kind = parentKind(def, scene);
    const tray = holderFor(def, kind) ?? CONTAINERS.chest!;
    // 托盤高度是照鑰匙訂的箱子（keyRoom）：其他東西往下放到底板上，再墊一樣的一點點
    const y = onTopOf(def, kind) ? tray.shelfY + (TOP_LIFT[def.kind] ?? 0)
      : tray.keyRoom && def.kind !== 'key' ? tray.shelfY - tray.keyRoom + (TOP_LIFT[def.kind] ?? 0)
        : tray.shelfY;
    return [clamp(p[0], -tray.hx + hx, tray.hx - hx), y, clamp(p[2], -tray.hz + hz, tray.hz - hz)];
  }
  if (isOnWall(def)) {
    const hx = footprintOf(def).size[0] / 2;
    const x = clamp(p[0], -ROOM_W / 2 + hx + 0.05, ROOM_W / 2 - hx - 0.05);
    if (def.kind === 'door') return [x, 0, DOOR_Z];
    if (def.kind === 'window') return [x, clamp(p[1], WINDOW_Y.min, WINDOW_Y.max), WALL_Z];
    if (def.kind === 'painting' || def.kind === 'clock' || def.kind === 'button') {
      // 掛在護牆板上方，不要碰到天花板
      const hy = footprintOf(def).size[1] / 2;
      return [x, clamp(p[1], WAINSCOT_TOP + hy + 0.02, 2.9 - hy), WALL_Z + 0.004];
    }
    // 紙條：碰到護牆板的高度就貼在護牆板前面，不會陷進木板裡
    const y = clamp(p[1], NOTE_Y.min, NOTE_Y.max);
    return [x, y, WALL_Z + (y - WALL_NOTE.size[1] / 2 < WAINSCOT_TOP ? 0.046 : 0.004)];
  }
  const [hx, hz] = def.kind === 'rug' ? [0.5, 0.5] : halfExtents(def, rot);
  return [
    clamp(p[0], -ROOM_W / 2 + hx + 0.03, ROOM_W / 2 - hx - 0.03),
    p[1],
    clamp(p[2], Math.max(BACK_LIMIT + hz, -ROOM_D / 2), FRONT_Z),
  ];
}

/** 放在這個位置（和方向）會不會和同一層的其他物件重疊 */
export function fits(scene: SceneDef, def: ObjectDef, p: Vec3, rot = def.rotationY ?? 0): boolean {
  const layer = layerOf(def);
  if (!layer) return true;
  const me = boxOf(def, p, rot);
  // 桌面中間不能放的地方（邊桌的檯燈）
  const block = def.parent ? holderFor(def, parentKind(def, scene))?.block : undefined;
  if (block && overlaps(me, { cx: 0, cy: 0, hx: block.hx, hy: block.hz, rot: 0 })) return false;
  return scene.objects.every(o => o.id === def.id || layerOf(o) !== layer || !overlaps(me, boxOf(o, o.position)));
}

/** 提醒用：真的疊進去 1 公分以上才算，剛好貼在一起不算 */
const OVERLAP_DEPTH = -0.01;

/** 和 def 疊在一起的物件 */
export function overlapping(scene: SceneDef, def: ObjectDef): ObjectDef[] {
  const layer = layerOf(def);
  if (!layer) return [];
  const me = boxOf(def, def.position);
  return scene.objects.filter(o => o.id !== def.id && layerOf(o) === layer && overlaps(me, boxOf(o, o.position), OVERLAP_DEPTH));
}

/** 房間裡所有疊在一起的物件（每一對只列一次） */
export function overlapPairs(scene: SceneDef): [ObjectDef, ObjectDef][] {
  const pairs: [ObjectDef, ObjectDef][] = [];
  scene.objects.forEach((a, i) => {
    for (const b of overlapping(scene, a)) if (scene.objects.indexOf(b) > i) pairs.push([a, b]);
  });
  return pairs;
}

/**
 * 拖曳時決定物件的新位置：想去的地方被擋住時，試著只沿一個方向滑動（貼著其他物件邊緣移動），
 * 都不行就留在原地。
 */
export function resolveMove(scene: SceneDef, def: ObjectDef, wanted: Vec3, from: Vec3): Vec3 {
  const tries: Vec3[] = [
    wanted,
    [wanted[0], wanted[1], from[2]],
    [from[0], wanted[1], wanted[2]],
    [wanted[0], from[1], from[2]],
  ];
  for (const t of tries) {
    const p = clampPosition(def, t, scene);
    if (fits(scene, def, p)) return p;
  }
  return from;
}

/** 從候選位置中找第一個放得下的；都放不下就回傳第一個 */
function firstFree(scene: SceneDef, def: ObjectDef, candidates: Vec3[]): Vec3 {
  const ok = candidates.map(c => clampPosition(def, c, scene)).find(p => fits(scene, def, p));
  return ok ?? clampPosition(def, candidates[0], scene);
}

/** 新物件的預設位置：找一個空的地方 */
export function freeSpot(scene: SceneDef, def: ObjectDef): Vec3 {
  if (def.kind === 'door') return firstFree(scene, def, [1.8, 3.0, 0.6, -3.1, -0.6].map(x => [x, 0, DOOR_Z] as Vec3));
  if (isWallMounted(def)) {
    const grid: Vec3[] = [];
    for (const y of [1.5, 1.2, 2.2]) for (const x of [0, 0.6, -0.6, 2.6, -2.6, 3.2, -3.2]) grid.push([x, y, WALL_Z]);
    return firstFree(scene, def, grid);
  }
  if (def.kind === 'window') return firstFree(scene, def, [-1.2, 1.2, -3, 3, 0].map(x => [x, 1.6, WALL_Z] as Vec3));
  if (def.kind === 'button') {
    const grid: Vec3[] = [];
    for (const y of [1.35, 1.6]) for (const x of [-1.6, -1.3, -1.0, -0.7, 0.7, 1.0, 1.3, 1.6, -2.2, 2.2]) grid.push([x, y, WALL_Z]);
    return firstFree(scene, def, grid);
  }
  if (def.kind === 'painting' || def.kind === 'clock') {
    const grid: Vec3[] = [];
    for (const y of [1.9, 1.6, 2.3]) for (const x of [0.4, -0.4, 2.6, -2.6, 1.4, -1.4, 3.2, -3.2]) grid.push([x, y, WALL_Z]);
    return firstFree(scene, def, grid);
  }
  if (def.kind === 'stairs') return firstFree(scene, def, [-2.6, 2.6, -1.2, 1.2, 0].map(x => [x, 0, BACK_LIMIT + 0.64] as Vec3));
  const y = def.kind === 'letter' || def.kind === 'note' ? 0.005 : def.kind === 'key' ? 0.01 : def.kind === 'rug' ? 0.004 : 0;
  const grid: Vec3[] = [];
  for (const z of [-1.2, -0.4, -2, 0.4]) for (const x of [0, 1, -1, 2, -2, 3, -3]) grid.push([x, y, z]);
  return firstFree(scene, def, grid);
}

/** 哪些物件裡面可以放哪些東西（小東西都比零件小、比零件薄，放得下零件的地方都放得下） */
const CONTAINS: Partial<Record<ObjectKind, ObjectKind[]>> = {
  chest: ['key', 'part', 'trinket', 'flashlight', 'lighter', 'magnifier', 'letter', 'note'],
  safe: ['key', 'part', 'trinket', 'flashlight', 'lighter', 'magnifier', 'letter', 'note'],
  cabinet: ['key', 'part', 'trinket', 'flashlight', 'lighter', 'magnifier', 'letter', 'note'],
  desk: ['key', 'part', 'trinket', 'magnifier', 'letter', 'note'],          // 抽屜的托盤很淺，只放扁平的東西
  // 現成模型的箱子（modelLids.ts）：照裡面的空間大小（蓋子下面的高度、托盤寬度）
  crate: ['key', 'part', 'trinket', 'note'],                    // 蓋子只推開一半、木屑到蓋子只有 3 公分，放扁平的東西
  barrel: ['key', 'part', 'trinket', 'note'],                   // 墊高的底到桶蓋只有 2 公分
  suitcase: ['key', 'part', 'trinket', 'flashlight', 'magnifier', 'letter', 'note'],
  medkit: ['key', 'part', 'trinket', 'letter', 'note'],         // 墊高的底到蓋子只有 2 公分，只放扁平的東西
};
/** 放在家具上面（containers.ts 的 TOPS）：道具、紙條，還有小擺飾 */
const ON_TOP: ObjectKind[] = ['key', 'part', 'trinket', 'flashlight', 'lighter', 'letter', 'note', 'vase', 'mantelclock', 'bust', 'tv', 'oillamp', 'basket',
  'medkit', 'lantern', 'boombox', 'photoframe', 'magnifier', 'ukulele'];
const TOP_HOLDERS: ObjectKind[] = ['coffeetable', 'nightstand', 'table', 'desk', 'cabinet', 'safe', 'bookshelf', 'barrel', 'crate', 'schooldesk', 'teatable'];
export const canContain = (container: ObjectKind, item: ObjectKind) => CONTAINS[container]?.includes(item) ?? false;
export const canHoldOnTop = (holder: ObjectKind, item: ObjectKind) => TOP_HOLDERS.includes(holder) && ON_TOP.includes(item);
/** 這種物件能不能被放進 / 放到別的東西上 */
export const isContainable = (item: ObjectKind) => ON_TOP.includes(item) || Object.values(CONTAINS).some(list => list.includes(item));

/** 在容器裡找空位時試的位置（依那一層的大小排成格子；最後再試前後的邊，邊桌檯燈的前面） */
function trayGrid(t: ContainerSpec = CONTAINERS.chest!): Vec3[] {
  const grid: Vec3[] = [];
  for (const fz of [0.1, -0.5, 0.6]) for (const fx of [-0.15, -0.6, 0.38, 0.7, -0.8]) grid.push([fx * t.hx, 0, fz * t.hz]);
  for (const fz of [0.9, -0.9]) for (const fx of [0, -0.6, 0.6]) grid.push([fx * t.hx, 0, fz * t.hz]);
  return grid;
}

/** 放在哪種容器裡 */
function parentKind(def: ObjectDef, scene: SceneDef | undefined): ObjectKind {
  return (def.parent && scene?.objects.find(o => o.id === def.parent)?.kind) || 'chest';
}

/**
 * 把 def 放進 containerId（top = 放在上面）的話，有沒有空位：有就回傳位置，沒有（或根本不能放）回傳 null。
 * 拖曳預覽用這個判斷，確定真的放得進去才顯示「放進去」。top 沒寫：能裝東西的放裡面、桌子放上面。
 */
export function findTraySpot(scene: SceneDef, def: ObjectDef, containerId: string, top?: boolean): Vec3 | null {
  const container = scene.objects.find(o => o.id === containerId);
  if (!container || container.id === def.id) return null;
  const onTop = top ?? !isContainer(container.kind);
  if (!(onTop ? canHoldOnTop(container.kind, def.kind) : canContain(container.kind, def.kind))) return null;
  const probe: ObjectDef = { ...def, parent: containerId };
  // 只能放上面的家具不寫 onTop（一定是上面）；書桌、櫃子、保險箱放上面才寫
  if (onTop && isContainer(container.kind)) probe.onTop = true; else delete probe.onTop;
  if (probe.props?.mount) { probe.props = { ...probe.props }; delete probe.props.mount; }
  return trayGrid(holderFor(probe, container.kind)).map(c => clampPosition(probe, c, scene)).find(p => fits(scene, probe, p)) ?? null;
}

/** 放進箱子時，在托盤上找空位（找不到就放中間） */
export function freeTraySpot(scene: SceneDef, def: ObjectDef): Vec3 {
  const kind = parentKind(def, scene);
  return (def.parent && findTraySpot(scene, def, def.parent, onTopOf(def, kind))) || firstFree(scene, def, trayGrid(holderFor(def, kind)));
}

/** 從箱子拿出來、複製物件時，在某個位置附近找空位 */
export function freeSpotNear(scene: SceneDef, def: ObjectDef, near: Vec3): Vec3 {
  const offsets = [[0.7, 0.5], [-0.7, 0.5], [0.9, 0], [-0.9, 0], [0, 0.7], [0.7, -0.5], [-0.7, -0.5], [1.4, 0], [-1.4, 0]];
  const y = def.kind === 'letter' || def.kind === 'note' ? 0.005 : def.kind === 'key' ? 0.01 : def.kind === 'flashlight' || def.kind === 'lighter' ? 0 : near[1];
  if (isOnWall(def)) return firstFree(scene, def, [0.3, -0.3, 1.3, -1.3, 2.4, -2.4].map(dx => [near[0] + dx, near[1], near[2]] as Vec3));
  const c = firstFree(scene, def, offsets.map(([dx, dz]) => [near[0] + dx, y, near[2] + dz] as Vec3));
  return fits(scene, def, c) ? c : freeSpot(scene, def);
}
