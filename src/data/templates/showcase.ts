import type { Color, FloorKind, ItemDef, LockDef, ObjectDef, Project, Rule, SceneDef, WallKind } from '../../core/types';
import { CEILING_LABEL, FLOOR_LABEL, LAMP_LABEL, THEMES, WALL_LABEL, type Theme } from '../themes';

/**
 * 模板「機關展示館」：前 18 個房間每間放一種解謎工具（含放大鏡），答案直接寫在牆上，方便測試和觀察每種機關；
 * 第 4 關「物件展示」把每種物件的每個外觀都擺出來（地上標名稱），方便一次比較。
 * 分成 7 個大關（第 7 關「更多擺飾」是第三批現成模型，最後一間「可以打開的箱子」示範木條箱、酒桶、皮箱、醫藥箱上鎖、放東西、一個接一個打開；第 5 關是現成模型的家具（6 間），第 6 關「主題展示」每個房間主題一間：牆、地板、天花板、燈、時間和家具外觀都照主題）；第 2 關的「道具組合」示範零件和組合（鑰匙柄 + 鑰匙齒 = 鑰匙），「包包」放 12 樣東西讓道具欄塞滿、多的放進包包；
 * 第 3 關的「規則・計數」「規則・燭台」示範進階規則與變數（打開 3 個暗格 → 寶箱打開；點亮 2 個燭台 → 櫃子打開），
 * 「規則・跟著打開」示範在謎題流程圖拉線做出來的規則（左邊木箱打開 → 右邊木箱跟著打開）。
 * 第一個房間是「目錄」：牆上每個房間一個按鈕，按了直接傳送過去；其他每個房間左上角都有「回目錄」按鈕（都是進階規則）。
 * 房間也可以用畫面左右的箭頭繞一圈（不用先解開前一間）；通關信在大廳的「通關箱」裡，
 * 要用最後一間「暗格」裡的鑰匙打開。
 */

const WALL_Z = -2.998;   // 後牆表面再往前一點點，線索文字才不會和牆面閃爍

/** 貼在後牆上的文字；hidden = true 是手電筒照到才看得到，'tiny' 是很小、要用放大鏡看 */
function wallText(id: string, text: string, x: number, y: number, size = 0.22, color = 'ink', hidden: boolean | 'tiny' = false): ObjectDef {
  return {
    id, kind: 'clue', name: `牆上的字 ${text}`, position: [x, y, WALL_Z], normal: [0, 0, 1], rotationY: 0,
    props: { text, color, size: String(size), ...(hidden ? { hidden: hidden === 'tiny' ? 'tiny' : 'light' } : {}) },
  };
}

/** 每個房間後牆上方的標題（金色大字）和下方的答案 */
const title = (room: string, text: string) => wallText(`${room}_title`, text, 0, 2.45, 0.3, 'gold');
const answer = (room: string, text: string, x = 0, y = 1.75, color = 'ink') => wallText(`${room}_answer`, `答案：${text}`, x, y, 0.24, color);

/** 上了鎖、可以拿起來看的木箱 */
function lockedChest(room: string, lock: LockDef, extra: Partial<ObjectDef> = {}): ObjectDef {
  return {
    id: `${room}_chest`, kind: 'chest', name: '木箱', position: [0, 0, -1.3], inspectable: true,
    lock, openMessage: '✓ 解開了！', ...extra,
  };
}

/** 深色的牆（例如紅磚、石牆、木牆板）上用白色粉筆字，淺色的牆用墨水字，才看得清楚 */
const isDark = (wall: Color | undefined) => !!wall && 0.3 * wall[0] + 0.59 * wall[1] + 0.11 * wall[2] < 150;
const inkOn = (wall: Color | undefined) => (isDark(wall) ? 'chalk' : 'ink');

interface RoomStyleArgs { wall?: Color; wallKind?: WallKind; wainscot?: Color | null; floor?: FloorKind; floorColor?: Color }

function room(id: string, name: string, style: RoomStyleArgs, objects: ObjectDef[], extra: Partial<SceneDef> = {}): SceneDef {
  return { id, name, time: 'day', room: { ...style }, objects, ...extra };
}

/** 「包包」房間地上的 12 樣東西：[代號, 物件種類, 名稱]（前 6 個排前面一排） */
const BAG_STUFF: [string, ObjectDef['kind'], string][] = [
  ['iron', 'key', '鐵鑰匙'], ['silver', 'key', '銀鑰匙'], ['gold', 'key', '金鑰匙'],
  ['flash', 'flashlight', '手電筒'], ['lighter', 'lighter', '打火機'], ['gear', 'part', '齒輪'],
  ['head', 'part', '鑰匙柄'], ['blade', 'part', '鑰匙齒'], ['bulb', 'part', '燈泡'],
  ['battery', 'part', '電池'], ['coin', 'part', '銅幣'], ['gem', 'part', '紅寶石'],
];
const BAG_ICON: Record<string, ItemDef['icon']> = { key: 'key', flashlight: 'flashlight', lighter: 'lighter', part: 'part' };

const scenes: SceneDef[] = [
  room('sc_hall', '大廳・數字鎖', { wall: [218, 208, 190] }, [
    title('sc_hall', '數字鎖'),
    answer('sc_hall', '2580'),
    {
      id: 'sc_hall_intro', kind: 'note', name: '說明紙條', position: [-2.2, 1.55, -2.996], props: { mount: 'wall' },
      message: '這是機關展示館：每個房間一種機關，答案都寫在牆上。可以回「目錄」按按鈕直接到想看的房間（每個房間左上角都有「回目錄」按鈕），也可以用畫面左右的箭頭（或鍵盤 ← →）換房間。「道具組合」示範把兩半鑰匙拼起來；「規則・計數」「規則・燭台」「規則・跟著打開」示範進階規則（在編輯器左邊「⚙ 進階規則」「🔗 道具組合」可以看設定）。「主題展示」每個房間主題一間，可以比較牆、地板、天花板、燈和家具的樣子。通關箱要用「暗格」房間裡找到的鑰匙打開（在目錄按「暗格」）。',
    },
    lockedChest('sc_hall', { type: 'number', digits: 4, answer: '2580', wrongMessage: '密碼不對…' }, { position: [-0.9, 0, -1.3] }),
    {
      id: 'sc_hall_final', kind: 'chest', name: '通關箱', position: [1.3, 0, -1.4], rotationY: -0.3, inspectable: true,
      requires: 'sc_item_hskey', openMessage: '通關箱打開了！',
    },
    { id: 'sc_hall_letter', kind: 'letter', name: '通關信', parent: 'sc_hall_final', position: [0, 0.36, 0], ending: true, message: '恭喜！你把機關展示館逛完了。' },
    wallText('sc_hall_hint', '通關箱：用「暗格」房間的鑰匙', 1.4, 1.3, 0.18),
  ], { hints: ['右上角的 💡 就是提示：一次看一個，從模糊到明確。', '木箱的密碼寫在牆上。', '密碼是 2580。'] }),
  room('sc_date', '日期鎖', { wall: [150, 165, 185] }, [
    title('sc_date', '日期鎖'),
    answer('sc_date', '12月25日（1225）'),
    lockedChest('sc_date', { type: 'date', format: 'md', answer: '1225', wrongMessage: '日期不對…' }),
  ]),
  room('sc_letters', '字母轉盤', { wall: [220, 200, 150] }, [
    title('sc_letters', '字母轉盤'),
    answer('sc_letters', 'OPEN'),
    lockedChest('sc_letters', { type: 'letters', length: 4, answer: 'OPEN', wrongMessage: '字母不對…' }),
  ]),
  room('sc_text', '文字密碼', { wall: [150, 168, 148] }, [
    title('sc_text', '文字密碼'),
    answer('sc_text', '芝麻開門'),
    lockedChest('sc_text', { type: 'text', answer: '芝麻開門', placeholder: '輸入通關密語', wrongMessage: '答案不對…' }),
  ]),
  room('sc_colors', '顏色轉盤', { wallKind: 'wallpaper', wall: [235, 225, 210] }, [
    title('sc_colors', '顏色轉盤'),
    answer('sc_colors', '紅 綠 藍 黃'),
    lockedChest('sc_colors', { type: 'colors', length: 4, answer: 'RGBY', wrongMessage: '顏色不對…' }),
  ]),
  room('sc_symbols', '符號轉盤', { wallKind: 'stone', wall: [170, 160, 145] }, [
    title('sc_symbols', '符號轉盤'),
    answer('sc_symbols', '★ ♥ ▲', 0, 1.75, 'chalk'),
    lockedChest('sc_symbols', { type: 'symbols', length: 3, answer: '★♥▲', wrongMessage: '符號不對…' }),
  ]),
  room('sc_dirs', '方向鎖', { wall: [170, 110, 90] }, [
    title('sc_dirs', '方向鎖'),
    answer('sc_dirs', '↑ ↓ ← →', 0, 1.75),
    lockedChest('sc_dirs', { type: 'directions', length: 4, answer: 'UDLR', wrongMessage: '方向不對…' }),
  ]),
  room('sc_pattern', '九宮格手勢', { wall: [105, 105, 110] }, [
    wallText('sc_pattern_title', '九宮格手勢', 0, 2.45, 0.3, 'gold'),
    wallText('sc_pattern_answer', '答案：1→4→7→8→9', 0, 1.8, 0.24, 'chalk'),
    wallText('sc_pattern_tip', '（1 是左上角，橫著數到 9）', 0, 1.4, 0.18, 'chalk'),
    lockedChest('sc_pattern', { type: 'pattern', answer: '14789', wrongMessage: '圖案不對…' }),
  ]),
  room('sc_dial', '刻度轉盤', { wallKind: 'metal', wall: [150, 155, 160], floor: 'metal' }, [
    title('sc_dial', '刻度轉盤'),
    answer('sc_dial', '30 → 12 → 5'),
    wallText('sc_dial_tip', '右轉到 30 → 左轉到 12 → 右轉到 5', 0, 1.35, 0.18),
    {
      id: 'sc_dial_safe', kind: 'safe', name: '保險箱', position: [0, 0, -1.6], inspectable: true,
      lock: { type: 'dial', ticks: 40, count: 3, answer: '30-12-5', wrongMessage: '轉盤沒有反應…' }, openMessage: '✓ 解開了！',
    },
  ]),
  // 轉時鐘：點掛鐘轉指針，轉到 7:45（床頭櫃上的座鐘是線索）木箱就打開
  room('sc_clock', '轉時鐘', { wall: [226, 214, 186], wainscot: [150, 110, 70], floor: 'lightwood' }, [
    title('sc_clock', '轉時鐘'),
    answer('sc_clock', '把掛鐘轉到 7:45'),
    wallText('sc_clock_tip', '點掛鐘轉指針（線索：床頭櫃上的座鐘），轉對了木箱就會打開', 0, 1.42, 0.15),
    { id: 'sc_clock_wall', kind: 'clock', name: '掛鐘', position: [-2.4, 1.85, -2.996], props: { time: '12:00' }, lock: { type: 'clock', answer: '7:45' }, opens: 'sc_clock_chest' },
    { id: 'sc_clock_stand', kind: 'nightstand', name: '床頭櫃', position: [2.3, 0, -2.2] },
    { id: 'sc_clock_mantel', kind: 'mantelclock', name: '座鐘', parent: 'sc_clock_stand', position: [0, 0.7, 0], props: { time: '07:45' } },
    { id: 'sc_clock_chest', kind: 'chest', name: '木箱', position: [0, 0, -1.3], inspectable: true, initialState: 'locked' },
  ]),
  room('sc_buttons', '按鈕順序', { wall: [218, 208, 190], floor: 'checker' }, [
    title('sc_buttons', '按鈕順序'),
    answer('sc_buttons', '紅 → 藍 → 紅 → 綠', 0, 2.0),
    wallText('sc_buttons_tip', '按錯不用重來，接著按對的順序就會開', 0, 1.68, 0.15),
    { id: 'sc_btn_red', kind: 'button', name: '紅色按鈕', position: [-0.8, 1.35, -2.996], props: { color: 'red' } },
    { id: 'sc_btn_blue', kind: 'button', name: '藍色按鈕', position: [0, 1.35, -2.996], props: { color: 'blue' } },
    { id: 'sc_btn_green', kind: 'button', name: '綠色按鈕', position: [0.8, 1.35, -2.996], props: { color: 'green' } },
    lockedChest('sc_buttons', {
      type: 'sequence', length: 4, answer: 'sc_btn_red,sc_btn_blue,sc_btn_red,sc_btn_green',
      buttons: ['sc_btn_red', 'sc_btn_blue', 'sc_btn_green'],
    }),
  ]),
  room('sc_key', '鑰匙', { wall: [150, 165, 185], floor: 'lightwood' }, [
    title('sc_key', '鑰匙'),
    wallText('sc_key_answer', '撿鑰匙 → 背包選取 → 點櫃子', 0, 1.75, 0.22),
    { id: 'sc_key_key', kind: 'key', name: '銅鑰匙', position: [-1.2, 0.01, -0.6], rotationY: 0.5, gives: 'sc_item_key' },
    {
      id: 'sc_key_cabinet', kind: 'cabinet', name: '櫃子', position: [0.8, 0, -2.2], inspectable: true,
      requires: 'sc_item_key', openMessage: '✓ 用鑰匙打開了！',
    },
  ]),
  room('sc_desk', '書桌・抽屜', { wall: [214, 226, 206], floor: 'lightwood' }, [
    title('sc_desk', '書桌・抽屜'),
    answer('sc_desk', '3816'),
    wallText('sc_desk_tip', '解開抽屜 → 鑰匙跟著拉出來 → 打開木箱', 0, 1.42, 0.16),
    {
      id: 'sc_desk_desk', kind: 'desk', name: '書桌', position: [-0.9, 0, -1.8], inspectable: true,
      lock: { type: 'number', digits: 4, answer: '3816', wrongMessage: '密碼不對…' }, openMessage: '✓ 抽屜拉開了！',
    },
    // 放在抽屜的托盤上（座標是抽屜的，跟著抽屜一起拉出來；0.681 = objects/containers.ts 的 desk.shelfY）
    { id: 'sc_desk_key', kind: 'key', name: '抽屜裡的鑰匙', parent: 'sc_desk_desk', position: [0, 0.681, 0.06], rotationY: 0, gives: 'sc_item_deskkey' },
    {
      id: 'sc_desk_chest', kind: 'chest', name: '木箱', position: [1.3, 0, -1.3], rotationY: -0.25, inspectable: true,
      requires: 'sc_item_deskkey', openMessage: '✓ 用抽屜裡的鑰匙打開了！',
    },
    { id: 'sc_desk_note', kind: 'note', name: '木箱裡的紙條', parent: 'sc_desk_chest', position: [0, 0.36, 0], message: '書桌的抽屜可以上鎖，打開時往前拉出來；放在抽屜裡的東西會跟著出來。' },
  ]),
  room('sc_flash', '手電筒', { wallKind: 'stone', wall: [140, 130, 115], floor: 'stone' }, [
    title('sc_flash', '手電筒'),
    wallText('sc_flash_tip', '打開手電筒照牆的右邊', -0.6, 1.95, 0.2, 'chalk'),
    wallText('sc_flash_next', '下一間停電：用手電筒找地上的打火機', 0, 1.25, 0.17, 'chalk'),
    wallText('sc_flash_hidden', '答案：0429', 1.8, 1.45, 0.26, 'ink', true),
    { id: 'sc_flash_light', kind: 'flashlight', name: '手電筒', position: [-1.4, 0, -0.5], rotationY: 0.4, gives: 'sc_item_flash' },
    lockedChest('sc_flash', { type: 'number', digits: 4, answer: '0429', wrongMessage: '密碼不對…' }, { position: [-0.4, 0, -1.4] }),
  ]),
  // 放大鏡：答案寫得很小（只看得到一點污漬），撿起放大鏡、在背包點一下拿出來，對著牆上的污漬看
  room('sc_magnify', '放大鏡', { wall: [226, 218, 200], floor: 'lightwood' }, [
    title('sc_magnify', '放大鏡'),
    wallText('sc_magnify_tip', '撿起放大鏡 → 背包點一下拿出來', 0, 1.98, 0.18),
    wallText('sc_magnify_tip2', '右邊的牆上好像有一點污漬…', 0, 1.66, 0.16),
    wallText('sc_magnify_tiny', '答案：2648', 1.7, 1.3, 0.07, 'ink', 'tiny'),
    { id: 'sc_magnify_glass', kind: 'magnifier', name: '放大鏡', position: [-1.2, 0, -0.4], rotationY: 0.5, gives: 'sc_item_magnifier' },
    lockedChest('sc_magnify', { type: 'number', digits: 4, answer: '2648', wrongMessage: '密碼不對…' }, { position: [-0.3, 0, -1.4] }),
  ]),
  room('sc_dark', '停電・打火機', { wallKind: 'stone', wall: [150, 135, 115], floor: 'stone' }, [
    title('sc_dark', '停電・打火機'),
    answer('sc_dark', '7391', 0, 1.75, 'chalk'),
    wallText('sc_dark_tip', '打火機 → 背包選取 → 點燭台', 0, 1.35, 0.18, 'chalk'),
    { id: 'sc_dark_lighter', kind: 'lighter', name: '打火機', position: [0.5, 0, -0.5], rotationY: -0.3, gives: 'sc_item_lighter' },
    { id: 'sc_dark_candle1', kind: 'candle', name: '燭台（左）', position: [-1.6, 0, -2.4], props: { arms: '3', lit: '0' }, requires: '*lighter' },
    { id: 'sc_dark_candle2', kind: 'candle', name: '燭台（右）', position: [1.6, 0, -2.4], props: { arms: '3', lit: '0' }, requires: '*lighter' },
    lockedChest('sc_dark', { type: 'number', digits: 4, answer: '7391', wrongMessage: '密碼不對…' }, { position: [-0.6, 0, -1.2] }),
  ], { time: 'night', dark: true }),
  room('sc_combo', '道具組合', { wall: [222, 210, 232], floor: 'lightwood' }, [
    title('sc_combo', '道具組合'),
    wallText('sc_combo_tip', '撿起鑰匙柄 → 打開牆上的暗格拿鑰匙齒', 0, 1.98, 0.18),
    wallText('sc_combo_tip2', '背包點一個、再點另一個 → 拼成鑰匙 → 打開木箱', 0, 1.66, 0.16),
    { id: 'sc_combo_head', kind: 'part', name: '鑰匙柄', position: [-1.1, 0, -0.5], rotationY: 0.4, gives: 'sc_item_head' },
    {
      id: 'sc_combo_hs', kind: 'hotspot', name: '牆上的暗格', position: [-2.3, 1.3, WALL_Z], normal: [0, 0, 1], rotationY: 0,
      gives: 'sc_item_blade', message: '暗格裡藏著另外半把鑰匙。', props: { look: 'panel', size: '0.2' },
    },
    {
      id: 'sc_combo_chest', kind: 'chest', name: '木箱', position: [0.9, 0, -1.3], rotationY: -0.2, inspectable: true,
      requires: 'sc_item_combokey', openMessage: '✓ 用拼好的鑰匙打開了！',
    },
    {
      id: 'sc_combo_note', kind: 'note', name: '木箱裡的紙條', parent: 'sc_combo_chest', position: [0, 0.36, 0],
      message: '道具組合在編輯器左邊的「🔗 道具組合」設定：道具 A ＋ 道具 B ＝ 新的道具。零件在物件庫的「道具」裡，名稱自己取。',
    },
  ]),
  // 包包：地上 12 樣東西，全部撿起來會塞滿道具欄的 6 格、多的放進包包；兩組組合可以在包包裡試
  room('sc_bag', '包包', { wall: [214, 200, 180], floor: 'lightwood' }, [
    title('sc_bag', '包包'),
    wallText('sc_bag_tip', '把地上的東西全部撿起來：道具欄 6 格放滿後，會放進右邊的包包', 0, 2.05, 0.15),
    wallText('sc_bag_tip2', '點包包打開 → 拖到格子裡 / 在包包裡組合', 0, 1.78, 0.15),
    wallText('sc_bag_tip3', '鑰匙柄 + 鑰匙齒 = 寶箱鑰匙（打開寶箱）　燈泡 + 電池 = 小手電筒', 0, 1.5, 0.13),
    ...BAG_STUFF.map(([key, kind, name], i): ObjectDef => ({
      id: `sc_bag_${key}`, kind, name,
      position: [+((i % 6 - 2.5) * 0.75).toFixed(2), kind === 'key' ? 0.01 : 0, i < 6 ? -0.7 : -1.5],
      rotationY: 0.3 + (i % 3) * 0.4, gives: `sc_item_bag_${key}`,
    })),
    {
      id: 'sc_bag_chest', kind: 'chest', name: '寶箱', position: [0, 0, -2.3], inspectable: true,
      requires: 'sc_item_bag_chestkey', openMessage: '✓ 用拼好的寶箱鑰匙打開了！',
    },
  ]),
  room('sc_count', '規則・計數', { wallKind: 'wallpaper', wall: [225, 215, 235], floor: 'lightwood' }, [
    title('sc_count', '進階規則・計數'),
    wallText('sc_count_rule', '打開 3 個暗格 → 寶箱自己打開', 0, 2.05, 0.2),
    wallText('sc_count_tip', '每打開一個暗格，變數「暗格」+1', 0, 1.25, 0.17),
    ...[-1.6, 0, 1.6].map((x, i): ObjectDef => ({
      id: `sc_count_hs${i + 1}`, kind: 'hotspot', name: `暗格 ${i + 1}`, position: [x, 1.65, WALL_Z], normal: [0, 0, 1], rotationY: 0,
      message: `找到第 ${i + 1} 個暗格！`, props: { look: 'panel', size: '0.2' },
    })),
    {
      id: 'sc_count_chest', kind: 'chest', name: '寶箱', position: [0, 0, -1.2], inspectable: true,
      initialState: 'locked',      // 由進階規則打開
    },
    { id: 'sc_count_note', kind: 'note', name: '寶箱裡的紙條', parent: 'sc_count_chest', position: [0, 0.36, 0], message: '這個寶箱是「進階規則」打開的：3 個暗格都打開後，變數「暗格」變成 3，規則就把寶箱打開。' },
  ]),
  room('sc_rulecandle', '規則・燭台', { wall: [150, 168, 148], floor: 'wood' }, [
    title('sc_rulecandle', '進階規則・燭台'),
    wallText('sc_rulecandle_rule', '兩個燭台都點亮 → 櫃子自己打開', 0, 2.05, 0.2),
    wallText('sc_rulecandle_tip', '點亮一個燭台，變數「燭光」+1', 0, 1.65, 0.17),
    { id: 'sc_rulecandle_lighter', kind: 'lighter', name: '打火機', position: [-0.9, 0, -0.5], rotationY: 0.3, gives: 'sc_item_lighter' },
    { id: 'sc_rulecandle_c1', kind: 'candle', name: '左燭台', position: [-2.2, 0, -2.4], props: { arms: '3', lit: '0' }, requires: '*lighter' },
    { id: 'sc_rulecandle_c2', kind: 'candle', name: '右燭台', position: [2.2, 0, -2.4], props: { arms: '3', lit: '0' }, requires: '*lighter' },
    {
      id: 'sc_rulecandle_cabinet', kind: 'cabinet', name: '櫃子', position: [0.6, 0, -2.2], inspectable: true,
      initialState: 'locked',      // 由進階規則打開
    },
  ]),
  room('sc_link', '規則・跟著打開', { wall: [200, 214, 226], floor: 'wood' }, [
    title('sc_link', '進階規則・跟著打開'),
    answer('sc_link', '4826', 0, 2.0),
    wallText('sc_link_tip', '左邊的木箱打開 → 右邊的木箱跟著打開', 0, 1.66, 0.17),
    wallText('sc_link_tip2', '在謎題流程圖拉線就能做出這種規則', 0, 1.36, 0.15),
    lockedChest('sc_link', { type: 'number', digits: 4, answer: '4826', wrongMessage: '密碼不對…' }, { name: '左邊的木箱', position: [-1.0, 0, -1.3], rotationY: 0.2 }),
    {
      id: 'sc_link_chest2', kind: 'chest', name: '右邊的木箱', position: [1.0, 0, -1.3], rotationY: -0.2, inspectable: true,
      initialState: 'locked',      // 由進階規則打開
    },
    {
      id: 'sc_link_note', kind: 'note', name: '右邊木箱裡的紙條', parent: 'sc_link_chest2', position: [0, 0.36, 0],
      message: '這個木箱沒有密碼：左邊的木箱打開時，進階規則把它也打開。在編輯器的「🧩 謎題流程」裡，按住一格右邊的圓點拉到另一格，就能做出這種規則；點線可以拿掉。',
    },
  ]),
  room('sc_hotspot', '暗格', { wall: [218, 208, 190], floor: 'wood' }, [
    title('sc_hotspot', '暗格'),
    wallText('sc_hotspot_answer', '牆上有小木板暗格', 0, 1.95, 0.22),
    wallText('sc_hotspot_answer2', '箱子背面還有一個看不出來的', 0, 1.6, 0.18),
    {
      id: 'sc_hotspot_wall', kind: 'hotspot', name: '牆上的暗格', position: [-2.2, 1.45, WALL_Z], normal: [0, 0, 1], rotationY: 0,
      gives: 'sc_item_hskey', message: '暗格裡有一把鑰匙，好像是大廳通關箱的。', props: { look: 'panel', size: '0.2' },
    },
    {
      id: 'sc_hotspot_chest', kind: 'chest', name: '木箱', position: [0.8, 0, -1.3], rotationY: -0.2, inspectable: true,
    },
    {
      id: 'sc_hotspot_back', kind: 'hotspot', name: '箱子背面的暗格', parent: 'sc_hotspot_chest', position: [0, 0.22, -0.253], normal: [0, 0, -1], rotationY: 0,
      message: '找到了！箱子背面藏著一個看不出來的暗格（點箱子拿起來，轉到背面）。', props: { look: 'hidden' },
    },
  ]),
];

// ---------- 第 4 關：物件展示（每種物件的每個外觀；不上鎖、不加規則，不影響可通關檢查） ----------

/** 外觀的名稱（和編輯器的「外觀」色塊一樣；objects/skins.ts） */
const WOOD8: [string, string][] = [['oak', '原木'], ['walnut', '深胡桃'], ['light', '淺木'], ['white', '白漆'], ['red', '紅漆'], ['blue', '藍漆'], ['black', '黑漆'], ['steel', '金屬']];

/** 地上的名稱標籤（放在物件前面） */
function floorLabel(id: string, text: string, x: number, z: number): ObjectDef {
  return {
    id, kind: 'clue', name: `名稱 ${text}`, position: [x, 0.003, z], normal: [0, 1, 0], rotationY: 0,
    props: { text, color: 'ink', size: '0.2' },
  };
}

/** 每個外觀放一個物件，前面標名稱；skin 是第一個（原本的樣子）時不寫 props.skin */
function gallery(room: string, kind: ObjectDef['kind'], skins: [string, string][], spots: [number, number][], labelDz: number, extra: Partial<ObjectDef> = {}): ObjectDef[] {
  return skins.flatMap(([skin, label], i) => {
    const [x, z] = spots[i];
    const props = { ...extra.props, ...(i === 0 ? {} : { skin }) };
    return [
      { id: `${room}_${skin}`, kind, name: label, position: [x, 0, z] as [number, number, number], ...extra, ...(Object.keys(props).length ? { props } : {}) },
      floorLabel(`${room}_${skin}_label`, label, x, z + labelDz),
    ];
  });
}

/** 牆上的東西下面寫名稱 */
function wallLabel(id: string, text: string, x: number, y: number): ObjectDef {
  return wallText(id, text, x, y, 0.12);
}

/** 排成一排（前後兩排的話後排會被前排擋住），x 從左到右間隔 gap；離後牆遠一點，看起來比較大 */
const row = (n: number, gap: number, z: number): [number, number][] =>
  Array.from({ length: n }, (_, i) => [+((i - (n - 1) / 2) * gap).toFixed(3), z] as [number, number]);

/**
 * 箱子、櫃子、書桌、保險箱一開始關著（沒上鎖的話會一直開著，門板擋到旁邊、也看不到外面的顏色）；
 * 牆上的按鈕按一下全部打開（進階規則），看得到裡面
 */
const galleryRules: Rule[] = [];
function openAllButton(room: string, ids: string[], x = 0, y = 2.05): ObjectDef[] {
  galleryRules.push({
    id: `${room}_openall`, when: { event: 'object.clicked', target: `${room}_btn` },
    then: [...ids.map(target => ({ action: 'object.setState' as const, target, state: 'open' })), { action: 'ui.message', text: '全部打開了。' }],
  });
  return [
    { id: `${room}_btn`, kind: 'button', name: '全部打開', position: [x, y, -2.996], props: { color: 'green' } },
    wallText(`${room}_btn_label`, '按這裡全部打開', x, y - 0.2, 0.15),
  ];
}
const CLOSED: Partial<ObjectDef> = { initialState: 'locked' };
const idsOf = (room: string, skins: [string, string][]) => skins.map(([skin]) => `${room}_${skin}`);

const GALLERY_WALL = { wall: [236, 234, 228] as Color, floor: 'lightwood' as FloorKind };
const WOOD_A = WOOD8.slice(0, 4), WOOD_B = WOOD8.slice(4);
const SAFES: [string, string][] = [['green', '墨綠'], ['black', '黑'], ['gray', '鐵灰'], ['red', '紅'], ['gold', '金']];
const FABRICS: [string, string][] = [['blue', '霧藍'], ['green', '墨綠'], ['red', '酒紅'], ['mustard', '芥末黃'], ['gray', '深灰']];
const FABRIC6: [string, string][] = [['linen', '米色'], ...FABRICS];
const ARMCHAIR6: [string, string][] = [['linen', '白色'], ...FABRICS];
const CHAIR6: [string, string][] = [['oak', '原木'], ['walnut', '深胡桃'], ['light', '淺木'], ['white', '白漆'], ['black', '黑漆'], ['red', '紅漆']];
const NIGHTSTANDS: [string, string][] = [['oak', '深木'], ['light', '淺木'], ['white', '白漆'], ['red', '紅漆'], ['blue', '藍漆']];
const VASES: [string, string][] = [['white', '白瓷'], ['green', '青瓷'], ['blue', '藍瓷'], ['black', '黑瓷'], ['terracotta', '陶土']];
// 第二批現成模型的外觀（和 objects/skins.ts 一樣）
const GRANDCLOCKS: [string, string][] = [['oak', '深木'], ['light', '淺木'], ['white', '白漆'], ['black', '黑漆']];
const SUITCASES: [string, string][] = [['green', '墨綠'], ['brown', '咖啡色'], ['black', '黑色'], ['red', '酒紅'], ['blue', '霧藍']];
const BOARDS: [string, string][] = [['oak', '原木'], ['walnut', '深胡桃'], ['light', '淺木'], ['white', '白漆'], ['black', '黑漆'], ['red', '紅漆']];
const BARRELS: [string, string][] = [['oak', '原木'], ['walnut', '深胡桃'], ['light', '淺木'], ['black', '黑漆']];
const OILLAMPS: [string, string][] = [['brass', '黃銅'], ['silver', '銀'], ['copper', '紅銅'], ['iron', '鑄鐵']];
const CRATES: [string, string][] = [['pine', '松木'], ['walnut', '深胡桃'], ['white', '白漆'], ['black', '黑漆'], ['green', '軍綠']];
const BASKETS: [string, string][] = [['natural', '原色藤'], ['white', '白色'], ['dark', '深色'], ['black', '黑色']];
// 第三批
const SCHOOLDESKS: [string, string][] = [['oak', '原木'], ['walnut', '深胡桃'], ['light', '淺木'], ['white', '白漆'], ['black', '黑漆'], ['red', '紅漆']];
const SCHOOLCHAIRS: [string, string][] = [['navy', '深藍'], ['red', '紅'], ['green', '綠'], ['yellow', '黃'], ['gray', '灰']];
const TEATABLES: [string, string][] = [['oak', '深木'], ['light', '淺木'], ['red', '紅漆'], ['black', '黑漆']];
const LANTERNS: [string, string][] = [['oak', '原木'], ['walnut', '深胡桃'], ['black', '黑漆'], ['red', '紅漆']];
const BOOMBOXES: [string, string][] = [['gray', '銀灰'], ['black', '黑'], ['red', '紅'], ['blue', '藍'], ['white', '白']];
/** 外觀的 props：第一個（原本的樣子）不用寫 */
const skinProps = (list: [string, string][], i: number, extra: Record<string, string> = {}) =>
  (i || Object.keys(extra).length ? { props: { ...extra, ...(i ? { skin: list[i][0] } : {}) } } : {});

/**
 * 大型家具排前後兩排：後排靠牆（名稱寫在後牆上，高度 labelY），前排的名稱寫在地上。
 * 鏡頭比家具高，後排從前排上面看得到（只有最下面一點點被擋住）
 */
function furnitureRows(room: string, kind: ObjectDef['kind'], skins: [string, string][], backX: number[], backZ: number, frontX: number[], frontZ: number, labelY: number): ObjectDef[] {
  return skins.flatMap(([skin, label], i): ObjectDef[] => {
    const back = i < backX.length;
    const x = back ? backX[i] : frontX[i - backX.length];
    const z = back ? backZ : frontZ;
    return [
      { id: `${room}_${skin}`, kind, name: label, position: [x, 0, z], ...(i ? { props: { skin } } : {}) },
      back ? wallLabel(`${room}_${skin}_label`, label, x, labelY) : floorLabel(`${room}_${skin}_label`, label, x, z + 0.5),
    ];
  });
}

// 插在「暗格」房間前面：暗格留在最後一間
scenes.splice(scenes.findIndex(sc => sc.id === 'sc_hotspot'), 0,
  room('sc_gal_chest', '展示・木箱', GALLERY_WALL, [
    title('sc_gal_chest', '木箱的外觀'),
    ...gallery('sc_gal_chest', 'chest', WOOD8, row(8, 0.95, -2.0), 0.45, CLOSED),
    ...openAllButton('sc_gal_chest', idsOf('sc_gal_chest', WOOD8)),
  ]),
  room('sc_gal_cabinet', '展示・櫃子', GALLERY_WALL, [
    title('sc_gal_cabinet', '櫃子的外觀'),
    ...gallery('sc_gal_cabinet', 'cabinet', WOOD8, row(8, 0.95, -1.8), 0.42, CLOSED),
    ...openAllButton('sc_gal_cabinet', idsOf('sc_gal_cabinet', WOOD8)),
  ]),
  // 書桌比較寬，一排放不下 8 張：分成兩間
  room('sc_gal_desk', '展示・書桌（一）', GALLERY_WALL, [
    title('sc_gal_desk', '書桌的外觀（一）'),
    ...gallery('sc_gal_desk', 'desk', WOOD_A, row(4, 1.65, -1.3), 0.55, CLOSED),
    ...openAllButton('sc_gal_desk', idsOf('sc_gal_desk', WOOD_A)),
  ]),
  room('sc_gal_desk2', '展示・書桌（二）', GALLERY_WALL, [
    title('sc_gal_desk2', '書桌的外觀（二）'),
    ...gallery('sc_gal_desk2', 'desk', WOOD_B, row(4, 1.65, -1.3), 0.55, CLOSED),
    ...openAllButton('sc_gal_desk2', idsOf('sc_gal_desk2', WOOD_B)),
  ]),
  room('sc_gal_safe', '展示・保險箱與門', GALLERY_WALL, [
    wallText('sc_gal_safe_title', '保險箱和門的外觀', 0, 2.72, 0.26, 'gold'),
    // 保險箱放在兩扇門中間（從鏡頭看過去），門板大部分看得到
    ...gallery('sc_gal_safe', 'safe', SAFES, row(5, 0.9, -1.3), 0.55, CLOSED),
    ...openAllButton('sc_gal_safe', idsOf('sc_gal_safe', SAFES), -2.5, 2.78),   // 後牆擺滿了門，按鈕放在門的上面
    // 門沒上鎖會一直開著（看不到門板的顏色），所以都要用這把展示用的鑰匙開；名稱寫在門的上面（地上的字會被保險箱擋住）
    { id: 'sc_gal_doorkey', kind: 'key', name: '展示用鑰匙', position: [0, 0.01, 0.6], gives: 'sc_item_galkey' },
    ...([['wood', '原木'], ['walnut', '深胡桃'], ['white', '白漆'], ['red', '紅漆'], ['blue', '藍漆'], ['black', '黑漆']] as [string, string][]).flatMap(([skin, label], i): ObjectDef[] => {
      const x = -3.125 + i * 1.25;
      return [
        { id: `sc_gal_door_${skin}`, kind: 'door', name: `門・${label}`, position: [x, 0, -2.95], goto: 'sc_hall', requires: 'sc_item_galkey', ...(i ? { props: { skin } } : {}) },
        wallText(`sc_gal_door_${skin}_label`, label, x, 2.4, 0.15),
      ];
    }),
  ]),
  // 書櫃一排也放不下 8 個：分成兩間
  room('sc_gal_shelf', '展示・書櫃（一）', GALLERY_WALL, [
    title('sc_gal_shelf', '書櫃的外觀（一）'),
    ...gallery('sc_gal_shelf', 'bookshelf', WOOD_A, row(4, 1.7, -1.7), 0.35),
  ]),
  room('sc_gal_shelf2', '展示・書櫃（二）', GALLERY_WALL, [
    title('sc_gal_shelf2', '書櫃的外觀（二）'),
    ...gallery('sc_gal_shelf2', 'bookshelf', WOOD_B, row(4, 1.7, -1.7), 0.35),
  ]),
  room('sc_gal_table', '展示・邊桌', GALLERY_WALL, [
    title('sc_gal_table', '邊桌的外觀'),
    ...gallery('sc_gal_table', 'table', WOOD8, row(8, 0.9, -1.7), 0.42),
  ]),
  room('sc_gal_decor', '展示・擺飾', GALLERY_WALL, [
    title('sc_gal_decor', '擺飾的外觀'),
    ...gallery('sc_gal_decor', 'plant', [['terracotta', '陶土'], ['white', '白瓷'], ['black', '黑瓷'], ['blue', '藍瓷'], ['green', '青瓷']],
      [[-2.6, -0.8], [-2.0, -0.8], [-1.4, -0.8], [-0.8, -0.8], [-0.2, -0.8]], 0.38),
    ...gallery('sc_gal_decor', 'candle', [['brass', '黃銅'], ['silver', '銀'], ['gold', '金'], ['iron', '鑄鐵']],
      [[0.6, -0.8], [1.3, -0.8], [2.0, -0.8], [2.7, -0.8]], 0.3, { props: { arms: '3' } }),
    ...([['chrome', '銀色'], ['gold', '金色'], ['black', '黑色'], ['copper', '銅色']] as [string, string][]).flatMap(([skin, label], i): ObjectDef[] => {
      const x = -3.2 + i * 0.7;
      return [
        { id: `sc_gal_clock_${skin}`, kind: 'clock', name: `時鐘・${label}`, position: [x, 1.75, -2.996], props: { time: '10:10', ...(i ? { skin } : {}) } },
        wallLabel(`sc_gal_clock_${skin}_label`, label, x, 1.38),
      ];
    }),
    ...([['gold', '金框'], ['silver', '銀框'], ['black', '黑框'], ['wood', '木框']] as [string, string][]).flatMap(([skin, label], i): ObjectDef[] => {
      const x = -0.15 + i * 1.12;
      return [
        { id: `sc_gal_paint_${skin}`, kind: 'painting', name: `畫框・${label}`, position: [x, 1.75, -2.996], ...(i ? { props: { skin } } : {}) },
        wallLabel(`sc_gal_paint_${skin}_label`, label, x, 1.2),
      ];
    }),
  ]),
  // 背包道具的樣子：鑰匙、零件、手電筒、打火機（只是擺出來看，點了不會撿起來，會拿起來 360° 查看）
  room('sc_gal_items', '展示・道具', GALLERY_WALL, [
    title('sc_gal_items', '道具的樣子'),
    wallText('sc_gal_items_tip', '零件長得都一樣，名稱自己取，可以在背包組合', 0, 1.9, 0.16),
    wallText('sc_gal_items_tip2', '東西很小：點一下可以拿起來 360° 轉著看', 0, 1.6, 0.15),
    ...([['key', '鑰匙'], ['part', '零件'], ['flashlight', '手電筒'], ['lighter', '打火機']] as [ObjectDef['kind'], string][])
      .flatMap(([kind, label], i): ObjectDef[] => {
        const [x, z] = row(4, 0.9, -1.1)[i];
        return [
          { id: `sc_gal_items_${kind}`, kind, name: label, position: [x, kind === 'key' ? 0.01 : 0, z], rotationY: 0.3, inspectable: true },
          floorLabel(`sc_gal_items_${kind}_label`, label, x, z + 0.3),
        ];
      }),
  ]),
  // 第 5 關：現成模型的家具、擺飾（objects/decor.ts）。後排的名稱寫在後牆上（地上的會被前排擋住）
  room('sc_gal_sofa', '展示・沙發', GALLERY_WALL, [
    title('sc_gal_sofa', '沙發的外觀'),
    ...furnitureRows('sc_gal_sofa', 'sofa', FABRIC6, [-2.4, 0, 2.4], -2.3, [-2.4, 0, 2.4], -1.1, 1.15),
  ]),
  room('sc_gal_chair', '展示・椅子', GALLERY_WALL, [
    title('sc_gal_chair', '高背木椅和扶手椅的外觀'),
    // 高背木椅在後排、扶手椅在前排，左右錯開半格，後排的椅背從兩張扶手椅中間看得到
    ...furnitureRows('sc_gal_chair', 'chair', CHAIR6, row(6, 1.05, 0).map(([x]) => x + 0.5), -2.45, [], 0, 1.85),
    // 扶手椅的代號前面加 arm（兩種椅子都有「紅」，代號不能重複）
    ...gallery('sc_gal_chair_arm', 'armchair', ARMCHAIR6, row(6, 1.05, -1.1), 0.5),
  ]),
  room('sc_gal_small', '展示・床頭櫃與小擺飾', GALLERY_WALL, [
    title('sc_gal_small', '床頭櫃、花瓶、座鐘、半身像'),
    wallText('sc_gal_small_tip', '桌子、書桌、櫃子、保險箱、書櫃的上面都可以放鑰匙、紙條、花瓶、座鐘、半身像', 0, 2.12, 0.14),
    // 每個床頭櫃上放一個花瓶：床頭櫃和花瓶的外觀各 5 種，一起展示
    ...NIGHTSTANDS.flatMap(([skin, label], i): ObjectDef[] => {
      const [x, z] = row(5, 1.35, -2.3)[i];
      const [vskin, vlabel] = VASES[i];
      const id = `sc_gal_small_ns_${skin}`;
      return [
        { id, kind: 'nightstand', name: `床頭櫃・${label}`, position: [x, 0, z], ...(i ? { props: { skin } } : {}) },
        { id: `sc_gal_small_vase_${vskin}`, kind: 'vase', name: `花瓶・${vlabel}`, parent: id, position: [0, 0.7, 0], ...(i ? { props: { skin: vskin } } : {}) },
        wallLabel(`${id}_label`, `${label}／${vlabel}`, x, 1.4),     // 地上的會被前面的半身像擋住
      ];
    }),
    { id: 'sc_gal_small_table', kind: 'coffeetable', name: '圓咖啡桌', position: [-1.9, 0, -1.0] },
    { id: 'sc_gal_small_clock', kind: 'mantelclock', name: '座鐘', parent: 'sc_gal_small_table', position: [0, 0.491, 0] },
    floorLabel('sc_gal_small_table_label', '咖啡桌／座鐘', -1.9, -0.2),
    ...gallery('sc_gal_small', 'bust', [['marble', '大理石'], ['bronze', '銅色'], ['black', '黑石']], [[0.3, -1.0], [1.2, -1.0], [2.1, -1.0]], 0.4),
  ]),
  // 第二批現成模型（objects/decor.ts）
  room('sc_gal_bed', '展示・床與時鐘', GALLERY_WALL, [
    wallText('sc_gal_bed_title', '床、落地鐘、復古皮箱', 0, 2.72, 0.26, 'gold'),
    // 床只有一種樣子（床單和木頭在同一張貼圖，不能換色）
    { id: 'sc_gal_bed_bed', kind: 'bed', name: '床', position: [-2.75, 0, -1.95] },
    floorLabel('sc_gal_bed_bed_label', '床', -2.75, -0.55),
    // 落地鐘靠後牆一排，名稱寫在鐘的上面（地上的會被前面的皮箱擋住）
    ...GRANDCLOCKS.flatMap(([skin, label], i): ObjectDef[] => {
      const x = -1.05 + i * 0.8;
      return [
        { id: `sc_gal_bed_clock_${skin}`, kind: 'grandclock', name: `落地鐘・${label}`, position: [x, 0, -2.75], ...skinProps(GRANDCLOCKS, i, { time: '10:10' }) },
        wallLabel(`sc_gal_bed_clock_${skin}_label`, label, x, 2.32),
      ];
    }),
    ...SUITCASES.flatMap(([skin, label], i): ObjectDef[] => {
      const x = -1.1 + i * 0.85;
      return [
        { id: `sc_gal_bed_case_${skin}`, kind: 'suitcase', name: `皮箱・${label}`, position: [x, 0, -1.2], ...skinProps(SUITCASES, i) },
        floorLabel(`sc_gal_bed_case_${skin}_label`, label, x, -0.65),
      ];
    }),
  ]),
  room('sc_gal_board', '展示・黑板與椅子', GALLERY_WALL, [
    title('sc_gal_board', '立式黑板、吧台椅'),
    // 黑板的名稱直接用粉筆字寫在黑板上（黑板上也可以貼線索）
    ...BOARDS.flatMap(([skin, label], i): ObjectDef[] => {
      const [x, z] = row(6, 1.15, -2.4)[i];
      const id = `sc_gal_board_${skin}`;
      return [
        { id, kind: 'chalkboard', name: `黑板・${label}`, position: [x, 0, z], ...skinProps(BOARDS, i) },
        { id: `${id}_label`, kind: 'clue', name: `名稱 ${label}`, parent: id, position: [0, 1.0, 0.25], normal: [0, 0, 1], rotationY: 0, props: { text: label, color: 'chalk', size: '0.16' } },
      ];
    }),
    ...gallery('sc_gal_stool', 'stool', CHAIR6, row(6, 1.05, -1.0), 0.55),
  ]),
  room('sc_gal_barrel', '展示・酒桶與木箱', GALLERY_WALL, [
    wallText('sc_gal_barrel_title', '酒桶、油燈、木條箱、藤籃、老電視', 0, 2.45, 0.24, 'gold'),
    // 酒桶靠後牆，桶蓋上放油燈；名稱寫在後牆上
    ...BARRELS.flatMap(([skin, label], i): ObjectDef[] => {
      const x = -3.0 + i * 0.9;
      const [lamp, lampLabel] = OILLAMPS[i];
      const id = `sc_gal_barrel_${skin}`;
      return [
        { id, kind: 'barrel', name: `酒桶・${label}`, position: [x, 0, -2.5], ...skinProps(BARRELS, i) },
        { id: `sc_gal_barrel_lamp_${lamp}`, kind: 'oillamp', name: `油燈・${lampLabel}`, parent: id, onTop: true, position: [0, 0.866, 0], ...skinProps(OILLAMPS, i) },
        wallLabel(`${id}_label`, `${label}／${lampLabel}`, x, 1.55),
      ];
    }),
    // 老電視放在圓咖啡桌上
    { id: 'sc_gal_barrel_table', kind: 'coffeetable', name: '圓咖啡桌', position: [2.6, 0, -2.25] },
    { id: 'sc_gal_barrel_tv', kind: 'tv', name: '老電視', parent: 'sc_gal_barrel_table', position: [0, 0.491, 0] },
    wallLabel('sc_gal_barrel_tv_label', '老電視', 2.6, 1.55),
    // 木條箱排前面，箱蓋上放藤籃
    ...CRATES.flatMap(([skin, label], i): ObjectDef[] => {
      const [x, z] = row(5, 1.0, -1.2)[i];
      const id = `sc_gal_barrel_crate_${skin}`;
      const basket = BASKETS[i];
      return [
        { id, kind: 'crate', name: `木條箱・${label}`, position: [x, 0, z], ...skinProps(CRATES, i) },
        ...(basket ? [{ id: `sc_gal_barrel_basket_${basket[0]}`, kind: 'basket', name: `藤籃・${basket[1]}`, parent: id, onTop: true, position: [0, 0.35, 0], ...skinProps(BASKETS, i) } as ObjectDef] : []),
        floorLabel(`${id}_label`, basket ? `${label}／${basket[1]}` : label, x, z + 0.6),
      ];
    }),
  ]),
  // 第三批現成模型
  room('sc_gal_class', '展示・課桌與課椅', GALLERY_WALL, [
    title('sc_gal_class', '課桌、課椅'),
    // 課桌靠後牆一排，名稱寫在後牆上（地上的會被前面的課椅擋住）
    ...SCHOOLDESKS.flatMap(([skin, label], i): ObjectDef[] => {
      const [x, z] = row(6, 1.1, -2.5)[i];
      return [
        { id: `sc_gal_class_desk_${skin}`, kind: 'schooldesk', name: `課桌・${label}`, position: [x, 0, z], ...skinProps(SCHOOLDESKS, i) },
        wallLabel(`sc_gal_class_desk_${skin}_label`, label, x, 1.15),
      ];
    }),
    // 課椅放在兩張課桌中間的前面，課桌從椅子中間看得到
    ...gallery('sc_gal_class_chair', 'schoolchair', SCHOOLCHAIRS, row(5, 1.1, -1.4), 0.6),
  ]),
  room('sc_gal_misc', '展示・茶几與小東西', GALLERY_WALL, [
    wallText('sc_gal_misc_title', '屏風、茶几、桌上的小東西、提燈、手提音響', 0, 2.45, 0.22, 'gold'),
    { id: 'sc_gal_misc_screen', kind: 'screen', name: '屏風', position: [-3.05, 0, -2.6] },
    wallLabel('sc_gal_misc_screen_label', '屏風', -3.05, 1.85),
    // 茶几靠後牆，每張上面放不同的小東西；名稱寫在後牆上
    ...TEATABLES.flatMap(([skin, label], i): ObjectDef[] => {
      const x = -1.55 + i * 1.05;
      const id = `sc_gal_misc_table_${skin}`;
      const tops: [ObjectDef['kind'], string, number, number][][] = [
        [['tv', '老電視', 0, 0]],
        [['oillamp', '油燈', -0.22, 0], ['basket', '藤籃', 0.13, 0]],
        [['photoframe', '相框', -0.18, 0.1], ['magnifier', '放大鏡', 0.18, 0]],
        [['medkit', '醫藥箱', 0, 0]],
      ];
      return [
        { id, kind: 'teatable', name: `茶几・${label}`, position: [x, 0, -2.4], ...skinProps(TEATABLES, i) },
        ...tops[i].map(([kind, name, dx, dz]): ObjectDef => ({ id: `${id}_${kind}`, kind, name, parent: id, position: [dx, 0.499, dz] })),
        wallLabel(`${id}_label`, `${label}／${tops[i].map(t => t[1]).join('、')}`, x, 1.3),
      ];
    }),
    // 提燈放在右後方，名稱寫在後牆上
    ...LANTERNS.flatMap(([skin, label], i): ObjectDef[] => {
      const x = 2.4 + i * 0.45;
      return [
        { id: `sc_gal_misc_lantern_${skin}`, kind: 'lantern', name: `提燈・${label}`, position: [x, 0, -2.6], ...skinProps(LANTERNS, i) },
        wallLabel(`sc_gal_misc_lantern_${skin}_label`, label, x, 1.03),
      ];
    }),
    wallLabel('sc_gal_misc_lantern_title', '提燈', 3.08, 1.22),
    ...gallery('sc_gal_misc_boombox', 'boombox', BOOMBOXES, [[-2.6, -1.1], [-1.75, -1.1], [-0.9, -1.1], [-0.05, -1.1], [0.8, -1.1]], 0.35),
    { id: 'sc_gal_misc_ukulele', kind: 'ukulele', name: '烏克麗麗', position: [2.0, 0, -1.2] },
    floorLabel('sc_gal_misc_ukulele_label', '烏克麗麗', 2.0, -0.75),
  ]),
  // 有蓋子的箱子（木條箱、酒桶、復古皮箱、醫藥箱）都可以上鎖、放東西，一個接一個打開：
  // 皮箱（沒上鎖，點一下）→ 木條箱（皮箱裡的鑰匙）→ 落地鐘轉到 4:07（一次轉 1 分鐘）打開酒桶 → 醫藥箱（酒桶裡的鑰匙）
  room('sc_gal_open', '展示・可以打開的箱子', GALLERY_WALL, [
    title('sc_gal_open', '可以打開的箱子'),
    wallText('sc_gal_open_tip1', '皮箱沒上鎖，點一下就打開；裡面的鑰匙打開木條箱', 0, 2.05, 0.15),
    wallText('sc_gal_open_tip2', '木條箱裡的紙條寫著落地鐘要轉到幾點；酒桶裡的鑰匙打開醫藥箱', 0, 1.85, 0.15),
    { id: 'sc_gal_open_suitcase', kind: 'suitcase', name: '皮箱', position: [-2.7, 0, -1.9] },
    { id: 'sc_gal_open_key1', kind: 'key', name: '木條箱的鑰匙', parent: 'sc_gal_open_suitcase', position: [0, 0.029, 0], gives: 'sc_item_open_crate' },
    floorLabel('sc_gal_open_suitcase_label', '① 皮箱', -2.7, -0.95),
    { id: 'sc_gal_open_crate', kind: 'crate', name: '木條箱', position: [-1.3, 0, -2.3], requires: 'sc_item_open_crate' },
    { id: 'sc_gal_open_note1', kind: 'note', name: '紙條', parent: 'sc_gal_open_crate', position: [0, 0.28, 0], message: '落地鐘轉到 4:07' },
    // 蓋子上的紙條：推開蓋子時跟著走
    { id: 'sc_gal_open_note0', kind: 'note', name: '蓋子上的紙條', parent: 'sc_gal_open_crate', onTop: true, position: [0.15, 0.35, 0], message: '木條箱的鑰匙在皮箱裡' },
    floorLabel('sc_gal_open_crate_label', '② 木條箱', -1.3, -1.75),
    { id: 'sc_gal_open_barrel', kind: 'barrel', name: '酒桶', position: [0, 0, -2.3], initialState: 'locked' },
    { id: 'sc_gal_open_key2', kind: 'key', name: '醫藥箱的鑰匙', parent: 'sc_gal_open_barrel', position: [0, 0.838, 0], rotationY: Math.PI / 2, gives: 'sc_item_open_medkit' },
    floorLabel('sc_gal_open_barrel_label', '④ 酒桶', 0, -1.75),
    { id: 'sc_gal_open_table', kind: 'teatable', name: '茶几', position: [1.45, 0, -2.0] },
    { id: 'sc_gal_open_medkit', kind: 'medkit', name: '醫藥箱', parent: 'sc_gal_open_table', onTop: true, position: [0, 0.499, 0], requires: 'sc_item_open_medkit' },
    { id: 'sc_gal_open_letter', kind: 'letter', name: '信', parent: 'sc_gal_open_medkit', position: [0, 0.045, 0], message: '四種箱子都打開了！' },
    floorLabel('sc_gal_open_medkit_label', '⑤ 醫藥箱', 1.45, -1.3),
    { id: 'sc_gal_open_clock', kind: 'grandclock', name: '落地鐘', position: [3.2, 0, -2.65], props: { time: '12:00' }, lock: { type: 'clock', answer: '4:07' }, opens: 'sc_gal_open_barrel' },
    floorLabel('sc_gal_open_clock_label', '③ 落地鐘', 3.2, -2.0),
  ]),
);

/**
 * 第 6 關：每個主題一間房（data/themes.ts）。房間的牆、地板、天花板、燈和時間照主題設定，
 * 擺一樣的家具（沙發、咖啡桌和花瓶、扶手椅、椅子、書櫃、盆栽、地毯、窗戶、畫、時鐘），外觀換成主題的樣子，方便比較。
 * 後牆上寫這個主題用了哪種牆、地板、天花板、燈
 */
function themeRoom(t: Theme): SceneDef {
  const id = `sc_theme_${t.id}`;
  /** 物件換成主題的外觀（主題沒寫的種類維持原本的樣子） */
  const skinned = (o: ObjectDef): ObjectDef => {
    const skin = t.skins[o.kind];
    return skin ? { ...o, props: { ...o.props, skin } } : o;
  };
  const info = (k: number, text: string) => wallText(`${id}_info${k}`, text, 0, +(1.65 - k * 0.2).toFixed(2), 0.15, inkOn(t.room.wall));
  return {
    id, name: `主題・${t.name}`, time: t.time, room: { ...t.room }, objects: [
      // 標題：淺色的牆（清水模、白磁磚）上金色字看不清楚，改用紅色。
      // 比其他房間的標題低一點：吊燈、燈籠、蠟燭吊燈掛在中間，標題放在 2.45 公尺會被擋住
      wallText(`${id}_title`, `${t.icon} ${t.name}`, 0, 1.95, 0.3, isDark(t.room.wall) ? 'gold' : 'red'),
      info(0, `牆：${WALL_LABEL[t.room.wallKind ?? 'plaster']}　地板：${FLOOR_LABEL[t.room.floor ?? 'wood']}`),
      info(1, `天花板：${CEILING_LABEL[t.room.ceiling ?? 'plaster']}`),   // 沒寫天花板的只有「獨棟老宅」（灰泥牆 → 灰泥天花板）
      info(2, `燈：${LAMP_LABEL[t.room.lamp ?? 'round']}`),
      ...[
        { id: `${id}_window`, kind: 'window', name: '窗戶', position: [-2.3, 1.6, -3] },
        { id: `${id}_painting`, kind: 'painting', name: '畫', position: [1.85, 1.5, -2.996] },
        { id: `${id}_clock`, kind: 'clock', name: '掛鐘', position: [1.85, 2.2, -2.996], props: { time: '10:10' } },
        { id: `${id}_rug`, kind: 'rug', name: '地毯', position: [0, 0.004, -1.3] },
        { id: `${id}_sofa`, kind: 'sofa', name: '沙發', position: [0, 0, -2.55] },
        { id: `${id}_table`, kind: 'coffeetable', name: '圓咖啡桌', position: [0, 0, -1.3] },
        { id: `${id}_vase`, kind: 'vase', name: '花瓶', parent: `${id}_table`, position: [0, 0.491, 0] },
        { id: `${id}_armchair`, kind: 'armchair', name: '扶手椅', position: [-2.0, 0, -1.3], rotationY: 0.6 },
        { id: `${id}_chair`, kind: 'chair', name: '椅子', position: [2.0, 0, -1.4], rotationY: -0.6 },
        { id: `${id}_shelf`, kind: 'bookshelf', name: '書櫃', position: [3.3, 0, -2.75] },
        { id: `${id}_plant`, kind: 'plant', name: '盆栽', position: [-3.4, 0, -2.6] },
      ].map(o => skinned(o as ObjectDef)),
    ],
  };
}
const THEME_ROOMS = THEMES.map(themeRoom);
// 也插在「暗格」房間前面
scenes.splice(scenes.findIndex(sc => sc.id === 'sc_hotspot'), 0, ...THEME_ROOMS);

// 分成 6 個大關（只是整理用；最前面再加一個「目錄」大關，見下面）
const CHAPTERS: { id: string; name: string; rooms: string[] }[] = [
  { id: 'sc_ch1', name: '密碼鎖', rooms: ['sc_hall', 'sc_date', 'sc_letters', 'sc_text', 'sc_colors', 'sc_symbols', 'sc_dirs', 'sc_pattern', 'sc_dial', 'sc_clock'] },
  { id: 'sc_ch2', name: '道具與機關', rooms: ['sc_buttons', 'sc_key', 'sc_desk', 'sc_flash', 'sc_magnify', 'sc_dark', 'sc_combo', 'sc_bag'] },
  { id: 'sc_ch3', name: '暗格與規則', rooms: ['sc_count', 'sc_rulecandle', 'sc_link', 'sc_hotspot'] },
  { id: 'sc_ch4', name: '物件展示', rooms: ['sc_gal_chest', 'sc_gal_cabinet', 'sc_gal_desk', 'sc_gal_desk2', 'sc_gal_safe', 'sc_gal_shelf', 'sc_gal_shelf2', 'sc_gal_table', 'sc_gal_decor', 'sc_gal_items'] },
  { id: 'sc_ch5', name: '家具展示', rooms: ['sc_gal_sofa', 'sc_gal_chair', 'sc_gal_small', 'sc_gal_bed', 'sc_gal_board', 'sc_gal_barrel'] },
  { id: 'sc_ch6', name: '主題展示', rooms: THEME_ROOMS.map(s => s.id) },
  { id: 'sc_ch7', name: '更多擺飾', rooms: ['sc_gal_class', 'sc_gal_misc', 'sc_gal_open'] },
];

/**
 * 目錄：放在最前面的房間。後牆上一個大關一排（左邊寫大關名稱），每個房間一個按鈕，下面寫房間名稱，按了就傳送過去；
 * 其他每個房間後牆左上角放「回目錄」按鈕。全部用進階規則（按鈕被點 → 前往房間）。
 */
const INDEX = 'sc_index';
/** 每個大關的按鈕顏色 */
const INDEX_COLORS: Record<string, string> = { sc_ch1: 'red', sc_ch2: 'blue', sc_ch3: 'green', sc_ch4: 'yellow', sc_ch5: 'white', sc_ch6: 'black', sc_ch7: 'white' };
/**
 * 目錄牆上一排放哪幾個大關：牆只放得下 5 排，房間少的「家具展示」接在「暗格與規則」後面、「更多擺飾」接在「道具與機關」後面；
 * 一排超過 9 個按鈕時（例如「主題展示」12 間），按鈕間隔縮小一點才放得下
 */
const INDEX_ROWS: string[][] = [['sc_ch1'], ['sc_ch2', 'sc_ch7'], ['sc_ch3', 'sc_ch5'], ['sc_ch4'], ['sc_ch6']];
/** 按鈕下面的名稱：拿掉「展示・」「規則・」「主題・」，大廳只寫「大廳」，比較短；太長的另外取短一點的名稱 */
const SHORT: Record<string, string> = { sc_gal_small: '床頭櫃擺飾', sc_gal_misc: '茶几擺飾', sc_gal_open: '開箱子' };
const shortName = (id: string, name: string) => SHORT[id] ?? name.replace(/^(展示|規則|主題)・/, '').replace(/^大廳・.*/, '大廳');
const goto = (id: string, target: string, scene: string): Rule =>
  ({ id, when: { event: 'object.clicked', target }, then: [{ action: 'scene.goto', scene }] });
const navRules: Rule[] = [];
const indexObjects: ObjectDef[] = [
  // 目錄的牆是淺色的，金色的字看不清楚，用墨水色
  wallText(`${INDEX}_title`, '目錄：按按鈕直接到那個房間', 0, 2.76, 0.2, 'ink'),
];
INDEX_ROWS.forEach((ids, row) => {
  // 按鈕的底板高 0.28 公尺；一排佔 0.46 公尺，按鈕下面才放得下夠大的名稱（以前 0.38，名稱只能 0.1，畫面上糊成一團）。
  // 最下面一排會低於牆裙的高度（0.9 公尺），所以目錄不放牆裙（見下面）
  const y = +(2.4 - row * 0.46).toFixed(2);
  const chapters = ids.map(id => CHAPTERS.find(c => c.id === id)!);
  const gap = chapters.reduce((n, c) => n + c.rooms.length, 0) > 9 ? 0.58 : 0.63;
  // 大關名稱寫在左邊，後面接著它的按鈕；同一排的第二個大關，名稱和前一個按鈕之間空大一點
  let labelX = -3.4;
  for (const c of chapters) {
    indexObjects.push(wallText(`${INDEX}_${c.id.replace('sc_', '')}`, c.name, labelX, y, 0.15));
    c.rooms.forEach((id, k) => {
      const name = scenes.find(s => s.id === id)!.name;
      const x = +(labelX + 0.65 + k * gap).toFixed(2);
      const btn = `${INDEX}_go_${id}`;
      indexObjects.push(
        { id: btn, kind: 'button', name: `前往「${name}」`, position: [x, y, -2.996], props: { color: INDEX_COLORS[c.id] } },
        wallText(`${btn}_label`, shortName(id, name), x, +(y - 0.215).toFixed(3), 0.15),
      );
      navRules.push(goto(`${btn}_rule`, btn, id));
    });
    labelX = +(labelX + 0.65 + (c.rooms.length - 1) * gap + 0.75).toFixed(2);
  }
});
/** 「回目錄」放不下左上角預設位置的房間：保險箱與門的後牆排滿了門，預設位置會蓋到第一扇門和它的名稱；
 *  左上角再往上又會被畫面左上的房間名稱框蓋到，所以改放右上角（最右邊那扇門的外側、門框上面） */
const HOME_AT: Record<string, [number, number]> = { sc_gal_safe: [3.62, 2.72] };
for (const s of scenes) {
  const btn = `${s.id}_home`;
  const [hx, hy] = HOME_AT[s.id] ?? [-3.3, 2.45];
  s.objects.push(
    { id: btn, kind: 'button', name: '回目錄', position: [hx, hy, -2.996], props: { color: 'white' } },
    wallText(`${btn}_label`, '回目錄', hx, +(hy - 0.27).toFixed(3), 0.15, inkOn(s.room.wall)),
  );
  navRules.push(goto(`${btn}_rule`, btn, INDEX));
}
// 目錄不放牆裙（只剩踢腳板），整面淺色牆都可以排按鈕，最下面一排也看得清楚
scenes.unshift(room(INDEX, '目錄', { wall: [236, 230, 214], wainscot: null, floor: 'lightwood' }, indexObjects));
CHAPTERS.unshift({ id: 'sc_ch0', name: '目錄', rooms: [INDEX] });

for (const c of CHAPTERS) for (const id of c.rooms) scenes.find(s => s.id === id)!.chapter = c.id;

// 左右轉向繞一圈：往右是下一間，往左是上一間
scenes.forEach((s, i) => {
  s.exits = { right: scenes[(i + 1) % scenes.length].id, left: scenes[(i - 1 + scenes.length) % scenes.length].id };
});

/** 「規則・計數」「規則・燭台」的進階規則：每個暗格 / 燭台讓變數 +1，數到了就把寶箱 / 櫃子打開 */
const plusOne = (id: string, target: string, state: string, name: string): Rule =>
  ({ id, when: { event: 'object.state', target, state }, then: [{ action: 'variable.add', name, value: 1 }] });
const rules: Rule[] = [
  plusOne('sc_rule_hs1', 'sc_count_hs1', 'open', '暗格'),
  plusOne('sc_rule_hs2', 'sc_count_hs2', 'open', '暗格'),
  plusOne('sc_rule_hs3', 'sc_count_hs3', 'open', '暗格'),
  {
    id: 'sc_rule_chest', when: { event: 'variable.changed', name: '暗格' }, if: [{ type: 'variable', name: '暗格', op: '>=', value: 3 }],
    then: [{ action: 'object.setState', target: 'sc_count_chest', state: 'open' }, { action: 'ui.message', text: '3 個暗格都打開了，寶箱自己打開了！' }],
  },
  plusOne('sc_rule_c1', 'sc_rulecandle_c1', 'open', '燭光'),
  plusOne('sc_rule_c2', 'sc_rulecandle_c2', 'open', '燭光'),
  {
    id: 'sc_rule_cabinet', when: { event: 'variable.changed', name: '燭光' }, if: [{ type: 'variable', name: '燭光', op: '>=', value: 2 }],
    then: [{ action: 'object.setState', target: 'sc_rulecandle_cabinet', state: 'open' }, { action: 'ui.message', text: '兩個燭台都亮了，櫃子打開了！' }],
  },
  // 和謎題流程圖拉線做出來的規則一樣：左邊的木箱打開 → 右邊的木箱跟著打開
  {
    id: 'sc_rule_link', when: { event: 'object.state', target: 'sc_link_chest', state: 'open' },
    then: [{ action: 'object.setState', target: 'sc_link_chest2', state: 'open' }, { action: 'ui.message', text: '「右邊的木箱」打開了！' }],
  },
  ...galleryRules,
  ...navRules,
];

export const showcaseTemplate: Project = {
  meta: { title: '機關展示館', startScene: INDEX, version: 4 },
  items: [
    { id: 'sc_item_key', name: '銅鑰匙', description: '一把黃銅鑰匙。', icon: 'key' },
    { id: 'sc_item_deskkey', name: '抽屜裡的鑰匙', description: '從書桌抽屜裡找到的鑰匙。', icon: 'key' },
    { id: 'sc_item_flash', name: '手電筒', description: '打開後可以照出隱藏的字。', icon: 'flashlight' },
    { id: 'sc_item_magnifier', name: '放大鏡', description: '拿來看很小的字。', icon: 'magnifier' },
    { id: 'sc_item_lighter', name: '打火機', description: '可以點亮燭台。', icon: 'lighter' },
    { id: 'sc_item_galkey', name: '展示用鑰匙', description: '「展示・保險箱與門」房間的門用這把打開。', icon: 'key' },
    { id: 'sc_item_hskey', name: '暗格鑰匙', description: '從暗格裡找到的鑰匙，可以打開大廳的通關箱。', icon: 'key' },
    { id: 'sc_item_head', name: '鑰匙柄', description: '斷掉的鑰匙，只剩下握的地方。', icon: 'part' },
    { id: 'sc_item_blade', name: '鑰匙齒', description: '斷掉的鑰匙，只剩下前面有齒的部分。', icon: 'part' },
    { id: 'sc_item_combokey', name: '拼好的鑰匙', description: '鑰匙柄和鑰匙齒拼起來的鑰匙。', icon: 'key' },
    ...BAG_STUFF.map(([key, kind, name]): ItemDef => ({ id: `sc_item_bag_${key}`, name, description: '「包包」房間撿到的東西。', icon: BAG_ICON[kind] })),
    { id: 'sc_item_bag_chestkey', name: '寶箱鑰匙', description: '鑰匙柄和鑰匙齒拼起來的鑰匙，可以打開「包包」房間的寶箱。', icon: 'key' },
    { id: 'sc_item_bag_torch', name: '小手電筒', description: '燈泡裝上電池做成的手電筒。', icon: 'flashlight' },
    { id: 'sc_item_open_crate', name: '木條箱的鑰匙', description: '從皮箱裡找到的鑰匙。', icon: 'key' },
    { id: 'sc_item_open_medkit', name: '醫藥箱的鑰匙', description: '從酒桶裡找到的鑰匙。', icon: 'key' },
  ],
  combos: [
    { id: 'sc_combo', a: 'sc_item_head', b: 'sc_item_blade', result: 'sc_item_combokey', message: '✓ 兩半拼在一起，變成一把完整的鑰匙！' },
    { id: 'sc_bag_combo1', a: 'sc_item_bag_head', b: 'sc_item_bag_blade', result: 'sc_item_bag_chestkey', message: '✓ 拼成寶箱鑰匙了！' },
    { id: 'sc_bag_combo2', a: 'sc_item_bag_bulb', b: 'sc_item_bag_battery', result: 'sc_item_bag_torch', message: '✓ 燈泡裝上電池，做成小手電筒了！' },
  ],
  scenes,
  rules,
  variables: [{ name: '暗格', initial: 0 }, { name: '燭光', initial: 0 }],
  chapters: CHAPTERS.map(({ id, name }) => ({ id, name })),
};
