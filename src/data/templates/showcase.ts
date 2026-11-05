import type { Color, FloorKind, LockDef, ObjectDef, Project, SceneDef, WallKind } from '../../core/types';

/**
 * 模板「機關展示館」：14 個房間，每間放一種解謎工具，答案直接寫在牆上，方便測試和觀察每種機關。
 * 房間用畫面左右的箭頭繞一圈（不用先解開前一間）；通關信在大廳的「通關箱」裡，
 * 要用最後一間（大廳往左轉）暗格裡的鑰匙打開。
 */

const WALL_Z = -2.998;   // 後牆表面再往前一點點，線索文字才不會和牆面閃爍

/** 貼在後牆上的文字 */
function wallText(id: string, text: string, x: number, y: number, size = 0.22, color = 'ink', hidden = false): ObjectDef {
  return {
    id, kind: 'clue', name: `牆上的字 ${text}`, position: [x, y, WALL_Z], normal: [0, 0, 1], rotationY: 0,
    props: { text, color, size: String(size), ...(hidden ? { hidden: 'light' } : {}) },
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

interface RoomStyleArgs { wall?: Color; wallKind?: WallKind; floor?: FloorKind; floorColor?: Color }

function room(id: string, name: string, style: RoomStyleArgs, objects: ObjectDef[], extra: Partial<SceneDef> = {}): SceneDef {
  return { id, name, time: 'day', room: { ...style }, objects, ...extra };
}

const scenes: SceneDef[] = [
  room('sc_hall', '① 大廳・數字鎖', { wall: [218, 208, 190] }, [
    title('sc_hall', '數字鎖'),
    answer('sc_hall', '2580'),
    {
      id: 'sc_hall_intro', kind: 'note', name: '說明紙條', position: [-2.2, 1.55, -2.996], props: { mount: 'wall' },
      message: '這是機關展示館：每個房間一種機關，答案都寫在牆上。用畫面左右的箭頭（或鍵盤 ← →）換房間。通關箱要用「⑭ 暗格」房間裡找到的鑰匙打開。',
    },
    lockedChest('sc_hall', { type: 'number', digits: 4, answer: '2580', wrongMessage: '密碼不對…' }, { position: [-0.9, 0, -1.3] }),
    {
      id: 'sc_hall_final', kind: 'chest', name: '通關箱', position: [1.3, 0, -1.4], rotationY: -0.3, inspectable: true,
      requires: 'sc_item_hskey', openMessage: '通關箱打開了！',
    },
    { id: 'sc_hall_letter', kind: 'letter', name: '通關信', parent: 'sc_hall_final', position: [0, 0.36, 0], ending: true, message: '恭喜！你把機關展示館逛完了。' },
    wallText('sc_hall_hint', '通關箱：用 ⑭ 暗格裡的鑰匙', 1.4, 1.3, 0.18),
  ]),
  room('sc_date', '② 日期鎖', { wall: [150, 165, 185] }, [
    title('sc_date', '日期鎖'),
    answer('sc_date', '12月25日（1225）'),
    lockedChest('sc_date', { type: 'date', format: 'md', answer: '1225', wrongMessage: '日期不對…' }),
  ]),
  room('sc_letters', '③ 字母轉盤', { wall: [220, 200, 150] }, [
    title('sc_letters', '字母轉盤'),
    answer('sc_letters', 'OPEN'),
    lockedChest('sc_letters', { type: 'letters', length: 4, answer: 'OPEN', wrongMessage: '字母不對…' }),
  ]),
  room('sc_text', '④ 文字密碼', { wall: [150, 168, 148] }, [
    title('sc_text', '文字密碼'),
    answer('sc_text', '芝麻開門'),
    lockedChest('sc_text', { type: 'text', answer: '芝麻開門', placeholder: '輸入通關密語', wrongMessage: '答案不對…' }),
  ]),
  room('sc_colors', '⑤ 顏色轉盤', { wallKind: 'wallpaper', wall: [235, 225, 210] }, [
    title('sc_colors', '顏色轉盤'),
    answer('sc_colors', '紅 綠 藍 黃'),
    lockedChest('sc_colors', { type: 'colors', length: 4, answer: 'RGBY', wrongMessage: '顏色不對…' }),
  ]),
  room('sc_symbols', '⑥ 符號轉盤', { wallKind: 'stone', wall: [170, 160, 145] }, [
    title('sc_symbols', '符號轉盤'),
    answer('sc_symbols', '★ ♥ ▲', 0, 1.75, 'chalk'),
    lockedChest('sc_symbols', { type: 'symbols', length: 3, answer: '★♥▲', wrongMessage: '符號不對…' }),
  ]),
  room('sc_dirs', '⑦ 方向鎖', { wall: [170, 110, 90] }, [
    title('sc_dirs', '方向鎖'),
    answer('sc_dirs', '↑ ↓ ← →', 0, 1.75),
    lockedChest('sc_dirs', { type: 'directions', length: 4, answer: 'UDLR', wrongMessage: '方向不對…' }),
  ]),
  room('sc_pattern', '⑧ 九宮格手勢', { wall: [105, 105, 110] }, [
    wallText('sc_pattern_title', '九宮格手勢', 0, 2.45, 0.3, 'gold'),
    wallText('sc_pattern_answer', '答案：1→4→7→8→9', 0, 1.8, 0.24, 'chalk'),
    wallText('sc_pattern_tip', '（1 是左上角，橫著數到 9）', 0, 1.4, 0.18, 'chalk'),
    lockedChest('sc_pattern', { type: 'pattern', answer: '14789', wrongMessage: '圖案不對…' }),
  ]),
  room('sc_dial', '⑨ 刻度轉盤', { wallKind: 'metal', wall: [150, 155, 160], floor: 'metal' }, [
    title('sc_dial', '刻度轉盤'),
    answer('sc_dial', '30 → 12 → 5'),
    wallText('sc_dial_tip', '右轉到 30 → 左轉到 12 → 右轉到 5', 0, 1.35, 0.18),
    {
      id: 'sc_dial_safe', kind: 'safe', name: '保險箱', position: [0, 0, -1.6], inspectable: true,
      lock: { type: 'dial', ticks: 40, count: 3, answer: '30-12-5', wrongMessage: '轉盤沒有反應…' }, openMessage: '✓ 解開了！',
    },
  ]),
  room('sc_buttons', '⑩ 按鈕順序', { wall: [218, 208, 190], floor: 'checker' }, [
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
  room('sc_key', '⑪ 鑰匙', { wall: [150, 165, 185], floor: 'lightwood' }, [
    title('sc_key', '鑰匙'),
    wallText('sc_key_answer', '撿鑰匙 → 背包選取 → 點櫃子', 0, 1.75, 0.22),
    { id: 'sc_key_key', kind: 'key', name: '銅鑰匙', position: [-1.2, 0.01, -0.6], rotationY: 0.5, gives: 'sc_item_key' },
    {
      id: 'sc_key_cabinet', kind: 'cabinet', name: '櫃子', position: [0.8, 0, -2.2], inspectable: true,
      requires: 'sc_item_key', openMessage: '✓ 用鑰匙打開了！',
    },
  ]),
  room('sc_flash', '⑫ 手電筒', { wallKind: 'stone', wall: [140, 130, 115], floor: 'stone' }, [
    title('sc_flash', '手電筒'),
    wallText('sc_flash_tip', '打開手電筒照牆的右邊', -0.6, 1.95, 0.2, 'chalk'),
    wallText('sc_flash_next', '下一間停電：用手電筒找地上的打火機', 0, 1.25, 0.17, 'chalk'),
    wallText('sc_flash_hidden', '答案：0429', 1.8, 1.45, 0.26, 'ink', true),
    { id: 'sc_flash_light', kind: 'flashlight', name: '手電筒', position: [-1.4, 0, -0.5], rotationY: 0.4, gives: 'sc_item_flash' },
    lockedChest('sc_flash', { type: 'number', digits: 4, answer: '0429', wrongMessage: '密碼不對…' }, { position: [-0.4, 0, -1.4] }),
  ]),
  room('sc_dark', '⑬ 停電・打火機', { wallKind: 'stone', wall: [150, 135, 115], floor: 'stone' }, [
    title('sc_dark', '停電・打火機'),
    answer('sc_dark', '7391', 0, 1.75, 'chalk'),
    wallText('sc_dark_tip', '打火機 → 背包選取 → 點燭台', 0, 1.35, 0.18, 'chalk'),
    { id: 'sc_dark_lighter', kind: 'lighter', name: '打火機', position: [0.5, 0, -0.5], rotationY: -0.3, gives: 'sc_item_lighter' },
    { id: 'sc_dark_candle1', kind: 'candle', name: '燭台（左）', position: [-1.6, 0, -2.4], props: { arms: '3', lit: '0' }, requires: '*lighter' },
    { id: 'sc_dark_candle2', kind: 'candle', name: '燭台（右）', position: [1.6, 0, -2.4], props: { arms: '3', lit: '0' }, requires: '*lighter' },
    lockedChest('sc_dark', { type: 'number', digits: 4, answer: '7391', wrongMessage: '密碼不對…' }, { position: [-0.6, 0, -1.2] }),
  ], { time: 'night', dark: true }),
  room('sc_hotspot', '⑭ 暗格', { wall: [218, 208, 190], floor: 'wood' }, [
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

// 左右轉向繞一圈：往右是下一間，往左是上一間
scenes.forEach((s, i) => {
  s.exits = { right: scenes[(i + 1) % scenes.length].id, left: scenes[(i - 1 + scenes.length) % scenes.length].id };
});

export const showcaseTemplate: Project = {
  meta: { title: '機關展示館', startScene: 'sc_hall', version: 2 },
  items: [
    { id: 'sc_item_key', name: '銅鑰匙', description: '一把黃銅鑰匙。', icon: 'key' },
    { id: 'sc_item_flash', name: '手電筒', description: '打開後可以照出隱藏的字。', icon: 'flashlight' },
    { id: 'sc_item_lighter', name: '打火機', description: '可以點亮燭台。', icon: 'lighter' },
    { id: 'sc_item_hskey', name: '暗格鑰匙', description: '從暗格裡找到的鑰匙，可以打開大廳的通關箱。', icon: 'key' },
  ],
  scenes,
  rules: [],
};
