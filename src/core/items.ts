import type { ComboDef, ItemDef, ObjectDef, Project, TrinketLook, Trigger } from './types';

/**
 * 道具的種類與道具組合。
 * 零件是可以撿起來的小東西（樣子都是一片拼圖），名稱由建造者自己取，通常拿來組合，或拿去打開機關。
 */

/** 新零件的預設名稱和說明（放進背包後滑鼠移上去看得到） */
export const PART_DEFAULT = { name: '零件', description: '好像可以和別的東西拼在一起。' };

/**
 * 以前的版本零件有四種樣子（鑰匙柄、鑰匙齒、齒輪、寶石），舊專案升級時（版本 3 以前）換成 part，見 migrate.ts。
 * 現在的 gear、gem 是「小東西」的樣子，和這裡無關（升級只看舊版本的專案）
 */
export const OLD_PART_ICONS = ['keyhead', 'keyblade', 'gear', 'gem'];

/** 組合出來的道具可以是哪些樣子（名稱是給編輯器選的） */
export const ITEM_ICON_LABEL: Record<ItemDef['icon'], string> = {
  key: '🔑 鑰匙', flashlight: '🔦 手電筒', lighter: '🔥 打火機', part: '🧩 零件', magnifier: '🔍 放大鏡',
  watch: '⌚ 懷錶', coin: '🪙 硬幣', card: '💳 卡片', gear: '⚙️ 齒輪', battery: '🔋 電池', gem: '💎 寶石',
};

/**
 * 「小東西」的六種樣子：選了樣子，3D 模型（objects/trinket.ts）、背包圖示（ui/itemIcons.ts）、預設名稱和說明跟著換。
 * size / center = 模型的大小（公尺，編輯器的碰撞箱，平放在地上，底部在 0）
 */
export const TRINKETS: Record<TrinketLook, { label: string; name: string; description: string; size: [number, number, number]; center: [number, number, number] }> = {
  watch: { label: '懷錶', name: '懷錶', description: '一支蓋子闔起來的懷錶。', size: [0.078, 0.013, 0.056], center: [0.011, 0.0065, 0] },
  coin: { label: '硬幣', name: '硬幣', description: '一枚舊銅幣。', size: [0.044, 0.005, 0.044], center: [0, 0.0025, 0] },
  card: { label: '卡片', name: '門禁卡', description: '一張磁卡，好像可以刷開什麼。', size: [0.086, 0.003, 0.054], center: [0, 0.0015, 0] },
  gear: { label: '齒輪', name: '齒輪', description: '一個黃銅齒輪。', size: [0.072, 0.008, 0.072], center: [0, 0.004, 0] },
  battery: { label: '電池', name: '電池', description: '一顆電池。', size: [0.053, 0.014, 0.014], center: [0.001, 0.007, 0] },
  gem: { label: '寶石', name: '寶石', description: '一顆紅色的寶石。', size: [0.044, 0.022, 0.044], center: [0, 0.011, 0] },
};
export const TRINKET_LOOKS = Object.keys(TRINKETS) as TrinketLook[];
export const isTrinketLook = (icon: string | undefined): icon is TrinketLook => !!icon && icon in TRINKETS;
/** 小東西現在的樣子（沒設定就是懷錶） */
export const trinketLook = (o: Pick<ObjectDef, 'props'>): TrinketLook => (isTrinketLook(o.props?.look) ? o.props.look : 'watch');

/**
 * 撿起來會放進背包的物件：鑰匙、零件、小東西、手電筒、打火機，還有設成「玩家可以撿起來用」的放大鏡
 * （放大鏡也可以只是桌上的擺飾，沒有 gives 就是擺飾）
 */
export const isPickupObject = (o: Pick<ObjectDef, 'kind' | 'gives'>) =>
  o.kind === 'key' || o.kind === 'part' || o.kind === 'trinket' || o.kind === 'flashlight' || o.kind === 'lighter' || (o.kind === 'magnifier' && !!o.gives);

/** 組合的觸發：兩個道具照 id 排序，玩家先選哪一個都一樣 */
export function comboTrigger(x: string, y: string): Extract<Trigger, { event: 'items.combined' }> {
  const [a, b] = x < y ? [x, y] : [y, x];
  return { event: 'items.combined', a, b };
}

/** 這兩個道具有沒有組合 */
export const findCombo = (p: Project, x: string, y: string): ComboDef | undefined =>
  p.combos?.find(c => (c.a === x && c.b === y) || (c.a === y && c.b === x));

/** 組合出這個道具的組合（沒有就是 undefined） */
export const comboMaking = (p: Project, item: string): ComboDef | undefined => p.combos?.find(c => c.result === item);

/**
 * 零件組合後最後會變成什麼（畫在拼圖中間的圓窗裡）：沿著組合往下找，
 * 例如 A ＋ B ＝ C（零件）、C ＋ D ＝ 鑰匙，A 就畫鑰匙。沒有組合、或最後還是零件就是 undefined（空白的拼圖）。
 */
export function partEmblem(p: Project, itemId: string | undefined): ItemDef['icon'] | undefined {
  const seen = new Set<string>();
  for (let id = itemId; id && !seen.has(id);) {
    seen.add(id);
    const combo = p.combos?.find(c => c.a === id || c.b === id);
    const result = combo && p.items.find(i => i.id === combo.result);
    if (!result) return undefined;
    if (result.icon !== 'part') return result.icon;
    id = result.id;
  }
  return undefined;
}
