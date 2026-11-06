import type { Color, FloorKind, LockDef, ObjectDef, Project, Rule, SceneDef, WallKind } from '../../core/types';

/**
 * 模板「機關展示館」：前 17 個房間每間放一種解謎工具，答案直接寫在牆上，方便測試和觀察每種機關；
 * 第 4 關「物件展示」把每種物件的每個外觀都擺出來（地上標名稱），方便一次比較。
 * 分成 3 個大關；第 3 關的「規則・計數」「規則・燭台」示範進階規則與變數（打開 3 個暗格 → 寶箱打開；點亮 2 個燭台 → 櫃子打開）。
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
  room('sc_hall', '大廳・數字鎖', { wall: [218, 208, 190] }, [
    title('sc_hall', '數字鎖'),
    answer('sc_hall', '2580'),
    {
      id: 'sc_hall_intro', kind: 'note', name: '說明紙條', position: [-2.2, 1.55, -2.996], props: { mount: 'wall' },
      message: '這是機關展示館：每個房間一種機關，答案都寫在牆上。用畫面左右的箭頭（或鍵盤 ← →）換房間。「規則・計數」「規則・燭台」兩間示範進階規則（在編輯器左邊「⚙ 進階規則」可以看設定）。通關箱要用「暗格」房間裡找到的鑰匙打開（大廳往左轉）。',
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
  room('sc_dark', '停電・打火機', { wallKind: 'stone', wall: [150, 135, 115], floor: 'stone' }, [
    title('sc_dark', '停電・打火機'),
    answer('sc_dark', '7391', 0, 1.75, 'chalk'),
    wallText('sc_dark_tip', '打火機 → 背包選取 → 點燭台', 0, 1.35, 0.18, 'chalk'),
    { id: 'sc_dark_lighter', kind: 'lighter', name: '打火機', position: [0.5, 0, -0.5], rotationY: -0.3, gives: 'sc_item_lighter' },
    { id: 'sc_dark_candle1', kind: 'candle', name: '燭台（左）', position: [-1.6, 0, -2.4], props: { arms: '3', lit: '0' }, requires: '*lighter' },
    { id: 'sc_dark_candle2', kind: 'candle', name: '燭台（右）', position: [1.6, 0, -2.4], props: { arms: '3', lit: '0' }, requires: '*lighter' },
    lockedChest('sc_dark', { type: 'number', digits: 4, answer: '7391', wrongMessage: '密碼不對…' }, { position: [-0.6, 0, -1.2] }),
  ], { time: 'night', dark: true }),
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

// 插在「暗格」房間前面：暗格要留在大廳的左邊（大廳的說明寫「大廳往左轉」）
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
);

// 分成 4 個大關（只是整理用）
const CHAPTERS: { id: string; name: string; rooms: string[] }[] = [
  { id: 'sc_ch1', name: '密碼鎖', rooms: ['sc_hall', 'sc_date', 'sc_letters', 'sc_text', 'sc_colors', 'sc_symbols', 'sc_dirs', 'sc_pattern', 'sc_dial'] },
  { id: 'sc_ch2', name: '道具與機關', rooms: ['sc_buttons', 'sc_key', 'sc_desk', 'sc_flash', 'sc_dark'] },
  { id: 'sc_ch3', name: '暗格與規則', rooms: ['sc_count', 'sc_rulecandle', 'sc_hotspot'] },
  { id: 'sc_ch4', name: '物件展示', rooms: ['sc_gal_chest', 'sc_gal_cabinet', 'sc_gal_desk', 'sc_gal_desk2', 'sc_gal_safe', 'sc_gal_shelf', 'sc_gal_shelf2', 'sc_gal_table', 'sc_gal_decor'] },
];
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
  ...galleryRules,
];

export const showcaseTemplate: Project = {
  meta: { title: '機關展示館', startScene: 'sc_hall', version: 2 },
  items: [
    { id: 'sc_item_key', name: '銅鑰匙', description: '一把黃銅鑰匙。', icon: 'key' },
    { id: 'sc_item_deskkey', name: '抽屜裡的鑰匙', description: '從書桌抽屜裡找到的鑰匙。', icon: 'key' },
    { id: 'sc_item_flash', name: '手電筒', description: '打開後可以照出隱藏的字。', icon: 'flashlight' },
    { id: 'sc_item_lighter', name: '打火機', description: '可以點亮燭台。', icon: 'lighter' },
    { id: 'sc_item_galkey', name: '展示用鑰匙', description: '「展示・保險箱與門」房間的門用這把打開。', icon: 'key' },
    { id: 'sc_item_hskey', name: '暗格鑰匙', description: '從暗格裡找到的鑰匙，可以打開大廳的通關箱。', icon: 'key' },
  ],
  scenes,
  rules,
  variables: [{ name: '暗格', initial: 0 }, { name: '燭光', initial: 0 }],
  chapters: CHAPTERS.map(({ id, name }) => ({ id, name })),
};
