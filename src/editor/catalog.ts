import { newId } from '../core/ids';
import { BUTTON_COLORS } from '../objects/button';
import { defaultDecor } from '../core/migrate';
import { PART_DEFAULT } from '../core/items';
import type { Color, ItemDef, ObjectDef, ObjectKind, SceneDef, Vec3 } from '../core/types';
import { freeSpot } from './layout';

/** 貼在表面上的物件：從物件庫選了之後要點畫面上的表面貼上 */
export type SurfaceKind = 'clue' | 'hotspot';
export const isSurfaceKind = (kind: ObjectKind): kind is SurfaceKind => kind === 'clue' || kind === 'hotspot';

/**
 * 物件庫：編輯器左側可以加入的物件，相關的放在同一組（可以展開、收合）；
 * clue、hotspot 是「點表面貼上」，不是直接加入。id 用來記住每一組有沒有收起來。
 */
export const PALETTE: { id: string; icon: string; group: string; items: { kind: ObjectKind; icon: string; label: string; desc: string }[] }[] = [
  {
    id: 'box', icon: '📦', group: '箱子與櫃子',
    items: [
      { kind: 'chest', icon: '📦', label: '木箱', desc: '可以上鎖，裡面能放鑰匙' },
      { kind: 'safe', icon: '🔐', label: '保險箱', desc: '鐵製，門往前開' },
      { kind: 'cabinet', icon: '🗄️', label: '櫃子', desc: '有門的木櫃，中間一層放東西' },
      { kind: 'desk', icon: '🗃️', label: '書桌', desc: '抽屜可以上鎖，拉出來放東西' },
    ],
  },
  {
    id: 'item', icon: '🎒', group: '道具（撿起來放進背包）',
    items: [
      { kind: 'key', icon: '🔑', label: '鑰匙', desc: '打開上鎖的門、箱子' },
      { kind: 'part', icon: '🧩', label: '零件', desc: '一片拼圖，名稱自己取，可以在背包組合' },
      { kind: 'flashlight', icon: '🔦', label: '手電筒', desc: '照出隱藏的字' },
      { kind: 'lighter', icon: '🔥', label: '打火機', desc: '點亮燭台' },
    ],
  },
  {
    id: 'exit', icon: '🚪', group: '門與樓梯',
    items: [
      { kind: 'door', icon: '🚪', label: '門', desc: '通往其他房間' },
      { kind: 'stairs', icon: '🪜', label: '樓梯', desc: '上樓到另一個房間' },
    ],
  },
  {
    id: 'clue', icon: '🔢', group: '線索與文字',
    items: [
      { kind: 'clue', icon: '🔢', label: '線索文字', desc: '貼在牆、地板、箱子任何表面' },
      { kind: 'letter', icon: '✉️', label: '信封', desc: '劇情文字，或讀完就通關' },
      { kind: 'note', icon: '📝', label: '手寫紙條', desc: '寫幾行字，點了可以拿起來看' },
      { kind: 'clock', icon: '🕰️', label: '時鐘', desc: '可以設定指針時間當線索' },
    ],
  },
  {
    id: 'light', icon: '🕯️', group: '機關與燈光',
    items: [
      { kind: 'button', icon: '🔴', label: '按鈕', desc: '掛在牆上，照順序按可以開鎖' },
      { kind: 'hotspot', icon: '🔳', label: '暗格', desc: '貼在任何表面，點開拿到藏的東西' },
      { kind: 'candle', icon: '🕯️', label: '燭台', desc: '照亮周圍，可以讓玩家用打火機點' },
      { kind: 'table', icon: '🛋️', label: '邊桌檯燈', desc: '晚上檯燈會亮' },
    ],
  },
  {
    id: 'decor', icon: '🪴', group: '家具與裝飾',
    items: [
      { kind: 'bookshelf', icon: '📚', label: '書櫃', desc: '書背上可以貼線索' },
      { kind: 'painting', icon: '🖼️', label: '畫框', desc: '掛在牆上，可以放自己的照片' },
      { kind: 'window', icon: '🪟', label: '窗戶', desc: '陽光會從窗戶照進來' },
      { kind: 'rug', icon: '🟥', label: '地毯', desc: '其他東西可以放在上面' },
      { kind: 'plant', icon: '🪴', label: '盆栽', desc: '擺飾' },
    ],
  },
  {
    id: 'living', icon: '🛋️', group: '客廳與臥室',
    items: [
      { kind: 'sofa', icon: '🛋️', label: '沙發', desc: '雙人沙發，可以換布的顏色' },
      { kind: 'armchair', icon: '💺', label: '扶手椅', desc: '單人沙發椅，可以換布的顏色' },
      { kind: 'chair', icon: '🪑', label: '高背木椅', desc: '雕花的高背椅' },
      { kind: 'coffeetable', icon: '☕', label: '圓咖啡桌', desc: '桌面可以放鑰匙、紙條、花瓶' },
      { kind: 'nightstand', icon: '🛏️', label: '床頭櫃', desc: '桌面可以放鑰匙、紙條、座鐘' },
      { kind: 'vase', icon: '🏺', label: '花瓶', desc: '擺飾，可以放在桌上' },
      { kind: 'mantelclock', icon: '⏰', label: '座鐘', desc: '擺飾，可以放在桌上' },
      { kind: 'bust', icon: '🗿', label: '半身像', desc: '大理石雕像，可以放在桌上' },
    ],
  },
];

export const KIND_LABEL: Record<ObjectKind, string> = {
  chest: '木箱', safe: '保險箱', cabinet: '櫃子', desk: '書桌', key: '鑰匙', flashlight: '手電筒', lighter: '打火機', part: '零件', hotspot: '暗格', door: '門', stairs: '樓梯', letter: '信封', note: '手寫紙條',
  window: '窗戶', table: '邊桌檯燈', rug: '地毯', clue: '線索文字', bookshelf: '書櫃', painting: '畫框', clock: '時鐘', plant: '盆栽', button: '按鈕', candle: '燭台',
  armchair: '扶手椅', sofa: '沙發', coffeetable: '圓咖啡桌', vase: '花瓶', nightstand: '床頭櫃', chair: '高背木椅', mantelclock: '座鐘', bust: '半身像',
};
export const KIND_ICON: Record<ObjectKind, string> = {
  chest: '📦', safe: '🔐', cabinet: '🗄️', desk: '🗃️', key: '🔑', flashlight: '🔦', lighter: '🔥', part: '🧩', hotspot: '🔳', door: '🚪', stairs: '🪜', letter: '✉️', note: '📝',
  window: '🪟', table: '🛋️', rug: '🟥', clue: '🔢', bookshelf: '📚', painting: '🖼️', clock: '🕰️', plant: '🪴', button: '🔴', candle: '🕯️',
  armchair: '💺', sofa: '🛋️', coffeetable: '☕', vase: '🏺', nightstand: '🛏️', chair: '🪑', mantelclock: '⏰', bust: '🗿',
};

/** 牆面顏色預設（null = 預設的米白灰泥） */
export const WALL_PRESETS: { name: string; color: Color | null }[] = [
  { name: '米白', color: null },
  { name: '灰綠', color: [150, 168, 148] },
  { name: '霧藍', color: [150, 165, 185] },
  { name: '鵝黃', color: [220, 200, 150] },
  { name: '磚紅', color: [170, 110, 90] },
  { name: '深灰', color: [105, 105, 110] },
];

/** 護牆板顏色預設（null = 不要護牆板，undefined = 預設深木色） */
export const WAINSCOT_PRESETS: { name: string; color: Color | null | undefined }[] = [
  { name: '深木', color: undefined },
  { name: '胡桃', color: [70, 45, 30] },
  { name: '淺木', color: [150, 110, 70] },
  { name: '白漆', color: [215, 210, 200] },
  { name: '不要', color: null },
];

export const DEFAULT_WALL: Color = [218, 208, 190];
export const DEFAULT_WAINSCOT: Color = [92, 58, 34];

/** 按鈕的預設名稱，例如「紅色按鈕」；改顏色時如果名稱還是預設的就跟著改 */
export const buttonName = (color: string) => `${BUTTON_COLORS[color]?.name ?? ''}色按鈕`;

/** 建立新物件的預設值（放在房間裡空的地方）；鑰匙、手電筒、打火機會一起建立對應的背包道具 */
export function createObject(kind: Exclude<ObjectKind, SurfaceKind>, scene: SceneDef): { object: ObjectDef; item?: ItemDef } {
  const object: ObjectDef = { id: newId('obj'), kind, name: KIND_LABEL[kind], position: [0, 0, 0], rotationY: 0 };
  let item: ItemDef | undefined;
  switch (kind) {
    case 'chest':
      Object.assign(object, {
        inspectable: true, rotationY: -0.3,
        lock: { type: 'number', digits: 4, answer: '1234', wrongMessage: '密碼不對…' },
        openMessage: '喀噠！箱子打開了。',
      });
      break;
    case 'safe':
      Object.assign(object, {
        inspectable: true,
        lock: { type: 'number', digits: 4, answer: '2580', wrongMessage: '保險箱沒有反應…' },
        openMessage: '保險箱的門打開了。',
      });
      break;
    case 'cabinet':
      Object.assign(object, { inspectable: true, openMessage: '櫃子打開了。' });
      break;
    case 'desk':
      // 抽屜很淺，從遠處幾乎看不到裡面：預設可以拿起來 360° 看
      Object.assign(object, { inspectable: true, openMessage: '抽屜拉開了。' });
      break;
    case 'clock':
    case 'mantelclock':
      object.props = { time: '10:10' };
      break;
    case 'candle':
      object.props = { arms: '3' };
      break;
    case 'button': {
      // 新的按鈕輪流用不同顏色，名稱跟著顏色（例如「藍色按鈕」）
      const colors = Object.keys(BUTTON_COLORS);
      const color = colors[scene.objects.filter(o => o.kind === 'button').length % colors.length];
      object.props = { color };
      object.name = buttonName(color);
      break;
    }
    case 'key':
      item = { id: newId('item'), name: object.name, description: '一把黃銅鑰匙。', icon: 'key' };
      object.gives = item.id;
      break;
    case 'flashlight':
      item = { id: newId('item'), name: object.name, description: '打開後可以照出隱藏的字。', icon: 'flashlight' };
      object.gives = item.id;
      break;
    case 'lighter':
      item = { id: newId('item'), name: object.name, description: '可以點亮燭台。', icon: 'lighter' };
      object.gives = item.id;
      break;
    case 'part':
      // 名稱先用「零件 1」「零件 2」…（同一個房間不重複），建造者再自己改
      object.name = `${PART_DEFAULT.name} ${scene.objects.filter(o => o.kind === 'part').length + 1}`;
      item = { id: newId('item'), name: object.name, description: PART_DEFAULT.description, icon: 'part' };
      object.gives = item.id;
      break;
    case 'door':
      object.openMessage = '門打開了！';
      break;
    case 'letter':
      object.message = '信裡寫著：「……」';
      break;
    case 'note':
      object.message = '……';
      break;
  }
  object.position = freeSpot(scene, object);
  return { object, item };
}

/** 貼在表面上的線索文字；placement 由 3D 畫面點到的表面算出 */
export interface Placement {
  parent?: string;
  part?: string;
  position: Vec3;
  normal: Vec3;
  /** 文字在表面上的旋轉，自動算成從目前的鏡頭看是正的 */
  rotationY: number;
}

export function createClue(placement: Placement, text = '1234'): ObjectDef {
  return {
    id: newId('obj'), kind: 'clue', name: `線索 ${text}`,
    ...placement,
    props: { text, color: 'ink', size: '0.2' },
  };
}

/** 貼在表面上的暗格，預設裡面藏一把鑰匙 */
export function createHotspot(placement: Placement): { object: ObjectDef; item: ItemDef } {
  const item: ItemDef = { id: newId('item'), name: '小鑰匙', description: '從暗格裡找到的鑰匙。', icon: 'key' };
  const object: ObjectDef = {
    id: newId('obj'), kind: 'hotspot', name: '暗格',
    ...placement, rotationY: 0,     // 不跟線索一樣自動轉正：一律和表面對齊，要轉再自己調「方向」
    gives: item.id,
    props: { look: 'panel' },
  };
  return { object, item };
}

export function createScene(index: number): SceneDef {
  return { id: newId('scene'), name: `房間 ${index}`, time: 'day', room: {}, objects: defaultDecor() };
}

export const toHex = (c: Color) => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
export const fromHex = (hex: string): Color => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as Color;
