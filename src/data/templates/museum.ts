import paintDawn from '../../assets/paintings/mountain-dawn.webp?inline';
import paintDusk from '../../assets/paintings/mountain-dusk.webp?inline';
import paintNoon from '../../assets/paintings/mountain-noon.webp?inline';
import paintRain from '../../assets/paintings/mountain-rain.webp?inline';
import type { ComboDef, ItemDef, ObjectDef, Project, RoomStyle } from '../../core/types';

/**
 * 模板「深夜博物館」：六個畫面（大廳兩面牆、展廳兩面牆、警衛室、停電的天象廳），約 25～35 分鐘。
 * 和老鐘錶店一樣照密室逃脫的設計原則：好幾條支線可以同時進行、每道題至少兩層、不放誤導用的假線索，
 * 最後要把各條支線拿到的東西合起來。紙條只寫故事裡會說的話，怎麼解寫在每個畫面的提示裡。
 *
 * 大廳・服務台：失物招領的皮箱（沒上鎖）→ 放大鏡；今日售票紀錄（正字記號）× 牆上的票價 → 收銀抽屜 1300
 *              → 紀念幣、小齒輪。
 * 大廳・展示台：紀念幣 → 投幣寄物櫃 → 門禁卡（打開警衛室和展廳的門；展廳也要門禁卡，三條支線才一起開始，
 *              不然一開始就有太多條路可以走，可通關檢查要試的進度會超過上限）。
 * 警衛室：館內平面圖 ＋ 巡邏路線 → 從大廳走到天象廳的方向 ↑←↑→ → 警衛的保險箱 → 手電筒。
 * 展廳・古文物：四件文物的年代（有一件是西元前）從最古老排到最新，讀年代旁邊的符號 → 修復箱 ●■▲★ → 大齒輪。
 * 展廳・畫廊：放大鏡看畫框角落的簽名，照畫的編號讀第一個字母 → 展示櫃 STAR → 天象廳的鑰匙。
 * 天象廳（停電）：手電筒照出星星旁邊的順序 → 九宮格手勢 7-4-5-2-3 → 天象儀的控制台 → 中齒輪。
 * 總結：三個齒輪在背包裡組成一組 → 大廳的天文鐘機芯櫃 → 夜之星 → 放回夜之星的展示櫃 → 館長的信（通關）。
 * 彩蛋（不影響破關）：天象廳手電筒照出「大廳的地毯下，還藏著一顆星。」→ 服務台前地毯上看不出來的暗格 → 流星紀念幣。
 * 使用者要改：館名、票價和售票紀錄、平面圖和巡邏路線、文物年代、畫（可以上傳自己的）和畫家名字、星座、館長的信。
 */
const WALL_Z = -2.998;   // 後牆表面再往前一點點，文字才不會和牆面閃爍

/** 貼在後牆上的字；hidden: tiny = 很小，要用放大鏡才看得清楚，light = 手電筒照到才看得到 */
function wallText(id: string, name: string, text: string, x: number, y: number, size: number, color: string, hidden?: 'tiny' | 'light'): ObjectDef {
  return {
    id, kind: 'clue', name, position: [x, y, WALL_Z], normal: [0, 0, 1], rotationY: 0,
    props: { text, color, size: String(size), ...(hidden ? { hidden } : {}) },
  };
}

/** 古文物廳的四件文物：[代號, 種類, 外觀, 名稱, x, 年代, 符號]；從最古老排到最新讀符號 = 修復箱的密碼 ●■▲★ */
const ARTIFACTS: [string, 'bust' | 'vase', string, string, number, string, string][] = [
  ['a', 'bust', 'marble', '石雕胸像', -1.9, '西元 1500 年', '▲'],
  ['b', 'vase', 'blue', '藍釉花瓶', -0.7, '西元 1700 年', '★'],
  ['c', 'bust', 'bronze', '青銅頭像', 0.5, '西元前 300 年', '●'],
  ['d', 'vase', 'green', '青瓷花瓶', 1.7, '西元 1100 年', '■'],
];

/**
 * 畫廊的四幅畫：[代號, 畫框, x, 編號, 畫名, 畫家, 畫]；照編號讀畫家名字的第一個字母 = S T A R。
 * 展覽是「四位畫家，同一座山」：同一座山的清晨、正午、黃昏、雨後，程式畫的（.tmp/e2e/genpaint.mjs），
 * 用 ?inline 變成圖片網址放進專案資料，和使用者上傳的圖片一樣存在專案裡、匯出的遊戲檔也帶得走
 */
const PAINTINGS: [string, string, number, number, string, string, string][] = [
  ['a', 'gold', -2.5, 3, '山・黃昏', 'Aria', paintDusk],
  ['b', 'black', -1.2, 1, '山・清晨', 'Sola', paintDawn],
  ['c', 'silver', 0.1, 4, '山・雨後', 'Rune', paintRain],
  ['d', 'wood', 1.4, 2, '山・正午', 'Theo', paintNoon],
];

/** 警衛室牆上的館內平面圖（3 × 3）：從「大廳」照巡邏路線走到「天象廳」是 ↑ ← ↑ → */
const FLOOR_PLAN: string[][] = [
  ['書畫廳', '天象廳', '典藏庫'],
  ['青銅廳', '中庭', '埃及廳'],
  ['售票處', '大廳', '紀念品店'],
];

/** 天象廳的九顆星：九宮格 1～9（左上往右數）；手電筒照出 1～5 的順序在 7、4、5、2、3 旁邊 */
const STAR_ORDER = [7, 4, 5, 2, 3];

/** 三個齒輪兩兩組合，再和第三個組合成一組（不管先組哪兩個都可以） */
const GEARS = { s: 'ms_item_gear_s', m: 'ms_item_gear_m', l: 'ms_item_gear_l' } as const;
const PAIRS: [keyof typeof GEARS, keyof typeof GEARS, string, string][] = [
  ['s', 'm', 'ms_item_gears_sm', '小齒輪和中齒輪'],
  ['s', 'l', 'ms_item_gears_sl', '小齒輪和大齒輪'],
  ['m', 'l', 'ms_item_gears_ml', '中齒輪和大齒輪'],
];
const THIRD: Record<string, keyof typeof GEARS> = { ms_item_gears_sm: 'l', ms_item_gears_sl: 'm', ms_item_gears_ml: 's' };

const pairItems: ItemDef[] = PAIRS.map(([, , id, name]) => ({ id, name: `${name}（咬在一起）`, description: '兩個齒輪咬在一起了，還差一個。', icon: 'gear' }));
const gearCombos: ComboDef[] = [
  ...PAIRS.map(([a, b, id]): ComboDef => ({ id: `${id}_combo`, a: GEARS[a], b: GEARS[b], result: id, message: '兩個齒輪咬在一起了，還差一個。' })),
  ...PAIRS.map(([, , id]): ComboDef => ({ id: `${id}_combo3`, a: id, b: GEARS[THIRD[id]], result: 'ms_item_gearset', message: '三個齒輪咬在一起，變成一組可以轉動的齒輪！' })),
];

const lobbyRoom = (): RoomStyle => ({ wallKind: 'plaster', wall: [228, 222, 210], wainscot: [92, 70, 52], floor: 'terrazzo', ceiling: 'plaster', lamp: 'chandelier' });
const hallRoom = (): RoomStyle => ({ wallKind: 'plaster', wall: [112, 40, 44], wainscot: [42, 30, 28], floor: 'parquet', ceiling: 'plaster', lamp: 'strip' });
const galleryRoom = (): RoomStyle => ({ wallKind: 'plaster', wall: [48, 68, 60], wainscot: [32, 30, 28], floor: 'parquet', ceiling: 'plaster', lamp: 'strip' });

export const museumTemplate: Project = {
  meta: { title: '深夜博物館', startScene: 'ms_lobby', version: 5 },
  items: [
    { id: 'ms_item_magnifier', name: '放大鏡', description: '失物招領箱裡的放大鏡，可以看清楚很小的字。', icon: 'magnifier' },
    { id: 'ms_item_coin', name: '紀念幣', description: '服務台抽屜裡的紀念幣，上面印著博物館的大門。', icon: 'coin' },
    { id: GEARS.s, name: '小齒輪', description: '一個小小的黃銅齒輪。', icon: 'gear' },
    { id: GEARS.m, name: '中齒輪', description: '一個中等大小的黃銅齒輪。', icon: 'gear' },
    { id: GEARS.l, name: '大齒輪', description: '一個大大的黃銅齒輪。', icon: 'gear' },
    ...pairItems,
    { id: 'ms_item_gearset', name: '一組齒輪', description: '三個齒輪咬在一起，可以裝進什麼機器裡。', icon: 'gear' },
    { id: 'ms_item_card', name: '門禁卡', description: '警衛室的門禁卡。', icon: 'card' },
    { id: 'ms_item_torch', name: '手電筒', description: '警衛巡邏用的手電筒，可以照亮暗的地方。', icon: 'flashlight' },
    { id: 'ms_item_planetkey', name: '天象廳的鑰匙', description: '鑰匙圈上掛著一個小小的星星。', icon: 'key' },
    { id: 'ms_item_star', name: '夜之星', description: '博物館的鎮館之寶，一顆會在黑暗裡發光的紅寶石。', icon: 'gem' },
    { id: 'ms_item_eggcoin', name: '流星紀念幣', description: '藏在地毯下的紀念幣，背面刻著一顆流星。', icon: 'coin' },
  ],
  combos: gearCombos,
  scenes: [
    // ───────── 大廳・服務台（一開始的地方） ─────────
    {
      id: 'ms_lobby',
      name: '大廳・服務台',
      time: 'night',
      exits: { left: 'ms_display', right: 'ms_display' },
      room: lobbyRoom(),
      hints: [
        '失物招領箱好像沒有上鎖。',
        '服務台的抽屜是收銀的抽屜。今天賣了多少錢呢？',
        '售票紀錄上的「正」字是在數數：一個「正」是 5，「下」是 3，「丅」是 2。',
        '全票 6 張 × 150 ＋ 學生票 3 張 × 100 ＋ 兒童票 2 張 × 50 ＝ 1300：收銀抽屜的密碼是 1300。',
        '右邊的警衛室要刷門禁卡。展示台那面牆有投幣的寄物櫃（畫面旁邊的箭頭可以轉過去）。',
      ],
      objects: [
        wallText('ms_title', '館名', '星河博物館', 0, 1.95, 0.28, 'ink'),
        {
          id: 'ms_prices', kind: 'note', name: '票價表', position: [-2.4, 1.6, -2.996], props: { mount: 'wall' },
          message: '票價\n全票　　150 元\n學生票　100 元\n兒童票　 50 元',
        },
        {
          id: 'ms_desk', kind: 'desk', name: '服務台', position: [0.2, 0, -2.45], inspectable: true,
          lock: { type: 'number', digits: 4, answer: '1300', wrongMessage: '收銀抽屜「嗶」了一聲，沒有打開。' },
          openMessage: '收銀抽屜「叮」一聲彈了出來。',
        },
        {
          id: 'ms_sales', kind: 'note', name: '今日售票紀錄', parent: 'ms_desk', onTop: true, position: [-0.3, 0.762, 0.05], rotationY: 0.1,
          message: '今日售票\n全票　　正一\n學生票　下\n兒童票　丅',
        },
        {
          id: 'ms_curator', kind: 'note', name: '館長的紙條', parent: 'ms_desk', onTop: true, position: [0.3, 0.762, -0.02], rotationY: -0.15,
          message: '實習生：\n今晚有人在打夜之星的主意，\n我先把它藏起來了。\n等天文鐘再次轉動，它就會回來。\n天亮以前，讓它回到展示櫃裡。\n—— 館長',
        },
        { id: 'ms_coin', kind: 'trinket', name: '紀念幣', parent: 'ms_desk', position: [-0.08, 0.681, 0], props: { look: 'coin' }, gives: 'ms_item_coin' },
        { id: 'ms_gear_s', kind: 'trinket', name: '小齒輪', parent: 'ms_desk', position: [0.08, 0.681, 0], rotationY: 0.3, props: { look: 'gear' }, gives: GEARS.s },
        {
          id: 'ms_lost', kind: 'suitcase', name: '失物招領箱', position: [-2.5, 0, -1.4], rotationY: 0.35, inspectable: true,
          openMessage: '失物招領箱打開了。', props: { skin: 'brown' },
        },
        { id: 'ms_magnifier', kind: 'magnifier', name: '放大鏡', parent: 'ms_lost', position: [0, 0.022, 0], rotationY: 0.4, gives: 'ms_item_magnifier' },
        {
          id: 'ms_guard_door', kind: 'door', name: '警衛室', position: [2.5, 0, -2.9], requires: 'ms_item_card', goto: 'ms_guard',
          openMessage: '門禁卡「嗶」一聲，警衛室的門開了。', props: { skin: 'blue' },
        },
        { id: 'ms_rug', kind: 'rug', name: '地毯', position: [0.1, 0.004, -0.9], props: { skin: 'blue' } },
        // 彩蛋：天象廳手電筒照出「大廳的地毯下，還藏著一顆星。」
        {
          id: 'ms_egg', kind: 'hotspot', name: '地毯下的暗格', position: [-0.9, 0.011, -0.6], normal: [0, 1, 0], rotationY: 0,
          gives: 'ms_item_eggcoin', message: '地毯下藏著一枚紀念幣，背面刻著：「給找到最後一顆星的你。—— 館長」', props: { look: 'hidden' },
        },
        { id: 'ms_plant', kind: 'plant', name: '盆栽', position: [-3.3, 0, -2.5] },
        { id: 'ms_plant2', kind: 'plant', name: '盆栽', position: [3.3, 0, -2.5], props: { skin: 'white' } },
      ],
    },
    // ───────── 大廳・展示台（左右轉過來） ─────────
    {
      id: 'ms_display',
      name: '大廳・展示台',
      time: 'night',
      exits: { left: 'ms_lobby', right: 'ms_lobby' },
      room: lobbyRoom(),
      hints: [
        '寄物櫃要投一枚硬幣才打得開。服務台的抽屜裡有一枚紀念幣。',
        '寄物櫃裡的門禁卡可以打開警衛室和左邊往展廳的門。',
        '天文鐘停了，它的機芯櫃少了齒輪：三個齒輪分別在服務台、古文物廳和天象廳。',
        '在背包先點一個齒輪、再點另一個，兩個咬在一起後再加上第三個，就是一組齒輪。',
        '拿一組齒輪點機芯櫃，天文鐘會轉起來；把裡面的夜之星放回旁邊的展示櫃。',
      ],
      objects: [
        wallText('ms_star_sign', '展示櫃上面的牌子', '鎮館之寶　夜之星', 0.4, 1.3, 0.13, 'ink'),
        { id: 'ms_bigclock', kind: 'grandclock', name: '停擺的天文鐘', position: [-1.6, 0, -2.7], props: { time: '12:00' } },
        {
          id: 'ms_clockcab', kind: 'cabinet', name: '天文鐘的機芯櫃', position: [-0.6, 0, -2.675], inspectable: true, requires: 'ms_item_gearset',
          openMessage: '齒輪裝上了，天文鐘「噹——噹——」轉了起來，機芯櫃的門慢慢打開。',
        },
        { id: 'ms_star', kind: 'trinket', name: '夜之星', parent: 'ms_clockcab', position: [0, 0.567, 0], props: { look: 'gem' }, gives: 'ms_item_star' },
        {
          id: 'ms_case', kind: 'safe', name: '夜之星的展示櫃', position: [0.4, 0, -2.575], inspectable: true, requires: 'ms_item_star',
          openMessage: '夜之星放回展示座，展示櫃的門「喀」一聲打開了，裡面有一封信。', props: { skin: 'gold' },
        },
        {
          id: 'ms_letter', kind: 'letter', name: '館長的信', parent: 'ms_case', position: [0, 0.042, 0], ending: true,
          message: '實習生：\n你找回了夜之星，也走遍了館裡每一個角落。\n其實今晚沒有小偷，\n這是我替每一位新同事準備的夜間導覽。\n天亮了，歡迎加入星河博物館。\n—— 館長',
        },
        {
          id: 'ms_locker', kind: 'cabinet', name: '投幣寄物櫃', position: [2.2, 0, -2.675], inspectable: true, requires: 'ms_item_coin',
          openMessage: '紀念幣「噹啷」掉進投幣孔，寄物櫃的門打開了。', props: { skin: 'white' },
        },
        { id: 'ms_card', kind: 'trinket', name: '門禁卡', parent: 'ms_locker', position: [0, 0.567, 0], rotationY: -0.2, props: { look: 'card' }, gives: 'ms_item_card' },
        {
          id: 'ms_hall_door', kind: 'door', name: '往展廳', position: [-3.0, 0, -2.9], requires: 'ms_item_card', goto: 'ms_hall',
          openMessage: '門禁卡「嗶」一聲，展廳的門開了。',
        },
        { id: 'ms_rug2', kind: 'rug', name: '地毯', position: [0.3, 0.004, -0.7], props: { skin: 'red' } },
      ],
    },
    // ───────── 警衛室 ─────────
    {
      id: 'ms_guard',
      name: '警衛室',
      time: 'night',
      room: { wallKind: 'concrete', wall: [150, 156, 150], wainscot: null, floor: 'tile', floorColor: [120, 122, 116], ceiling: 'grid', lamp: 'tubes' },
      hints: [
        '警衛的保險箱是方向鎖。牆上有館內平面圖，旁邊是今晚的巡邏路線。',
        '在平面圖上照巡邏路線，從「大廳」一間一間走，記下每一步往哪個方向。',
        '大廳 → 中庭是往上，中庭 → 青銅廳是往左，青銅廳 → 書畫廳是往上，書畫廳 → 天象廳是往右：↑ ← ↑ →。',
      ],
      objects: [
        wallText('ms_plan_title', '平面圖的標題', '館內平面圖', -2.0, 2.62, 0.14, 'ink'),
        ...FLOOR_PLAN.flatMap((row, r) => row.map((name, c) => wallText(`ms_plan_${r}${c}`, `平面圖：${name}`, name, -3.0 + c * 1.0, 2.25 - r * 0.36, 0.14, 'ink'))),
        {
          id: 'ms_patrol', kind: 'note', name: '巡邏紀錄', position: [0.4, 1.75, -2.996], props: { mount: 'wall' },
          message: '今晚的巡邏路線\n大廳 → 中庭 → 青銅廳\n→ 書畫廳 → 天象廳\n（每天換一條，別走錯了）',
        },
        { id: 'ms_guard_desk', kind: 'desk', name: '警衛的桌子', position: [-1.9, 0, -2.5] },
        { id: 'ms_monitor', kind: 'tv', name: '監視器', parent: 'ms_guard_desk', onTop: true, position: [-0.2, 0.76, 0] },
        { id: 'ms_photo', kind: 'photoframe', name: '相框', parent: 'ms_guard_desk', onTop: true, position: [0.35, 0.76, 0.05], rotationY: -0.3 },
        {
          id: 'ms_guard_safe', kind: 'safe', name: '警衛的保險箱', position: [1.0, 0, -1.5], rotationY: -0.3, inspectable: true,
          lock: { type: 'directions', length: 4, answer: 'ULUR', wrongMessage: '保險箱「嗶嗶」兩聲，沒有打開。' },
          openMessage: '保險箱打開了。', props: { skin: 'gray' },
        },
        { id: 'ms_torch', kind: 'flashlight', name: '手電筒', parent: 'ms_guard_safe', position: [0, 0.04, 0], gives: 'ms_item_torch' },
        { id: 'ms_guard_back', kind: 'door', name: '回到大廳', position: [2.6, 0, -2.9], goto: 'ms_lobby' },
      ],
    },
    // ───────── 展廳・古文物 ─────────
    {
      id: 'ms_hall',
      name: '展廳・古文物',
      time: 'night',
      exits: { left: 'ms_gallery', right: 'ms_gallery' },
      room: hallRoom(),
      hints: [
        '牆上寫著「時光長廊」：文物要從最古老的看起。每件文物上面的牌子寫著年代，旁邊有一個符號。',
        '西元前 300 年比西元 1100 年還要久遠。',
        '從最古老排到最新：青銅頭像 ●、青瓷花瓶 ■、石雕胸像 ▲、藍釉花瓶 ★ → 修復箱的密碼是 ●■▲★。',
        '轉到另一面牆是畫廊。',
      ],
      objects: [
        wallText('ms_banner', '時光長廊的牌子', '時光長廊：從最遠的過去，走到現在', 0, 2.55, 0.14, 'gold'),
        ...ARTIFACTS.flatMap(([key, kind, skin, name, x, year, symbol]): ObjectDef[] => [
          { id: `ms_stand_${key}`, kind: 'nightstand', name: `${name}的展示台`, position: [x, 0, -2.72] },
          { id: `ms_art_${key}`, kind, name, parent: `ms_stand_${key}`, position: [0, 0.7, 0], props: { skin } },
          wallText(`ms_plaque_${key}`, `${name}的牌子`, `${year}　${symbol}`, x, 1.65, 0.11, 'gold'),
        ]),
        {
          id: 'ms_restore', kind: 'chest', name: '文物修復箱', position: [-2.85, 0, -1.3], rotationY: 0.35, inspectable: true,
          lock: { type: 'symbols', length: 4, answer: '●■▲★', wrongMessage: '修復箱的鎖動也不動。' },
          openMessage: '修復箱打開了。',
        },
        { id: 'ms_gear_l', kind: 'trinket', name: '大齒輪', parent: 'ms_restore', position: [0, 0.351, 0], props: { look: 'gear' }, gives: GEARS.l },
        { id: 'ms_hall_back', kind: 'door', name: '回到大廳', position: [2.85, 0, -2.9], goto: 'ms_display' },
      ],
    },
    // ───────── 展廳・畫廊（左右轉過來） ─────────
    {
      id: 'ms_gallery',
      name: '展廳・畫廊',
      time: 'night',
      exits: { left: 'ms_hall', right: 'ms_hall' },
      room: galleryRoom(),
      hints: [
        '櫃子上的便條說畫家都很害羞。用放大鏡看看每幅畫的右下角。',
        '每幅畫下面的牌子有編號。照 No.1、No.2、No.3、No.4 的順序讀畫家的名字。',
        'No.1 Sola、No.2 Theo、No.3 Aria、No.4 Rune：第一個字母連起來是 STAR。',
        '展示櫃裡的鑰匙打開右邊天象廳的門。天象廳停電了，要先有手電筒（在警衛室）。',
      ],
      objects: [
        wallText('ms_gallery_title', '展覽的標題', '四位畫家，同一座山', -0.55, 2.62, 0.14, 'gold'),
        ...PAINTINGS.flatMap(([key, frame, x, no, title, artist, image]): ObjectDef[] => [
          { id: `ms_paint_${key}`, kind: 'painting', name: `〈${title}〉`, position: [x, 1.9, -2.996], props: { skin: frame, image } },
          wallText(`ms_paint_${key}_plaque`, `〈${title}〉的牌子`, `No.${no}〈${title}〉`, x, 1.27, 0.12, 'chalk'),
          wallText(`ms_paint_${key}_sign`, `〈${title}〉的簽名`, artist, x + 0.36, 1.45, 0.045, 'chalk', 'tiny'),
        ]),
        {
          id: 'ms_gallery_cab', kind: 'cabinet', name: '畫廊的展示櫃', position: [-2.9, 0, -1.25], rotationY: 0.45, inspectable: true,
          lock: { type: 'letters', length: 4, answer: 'STAR', wrongMessage: '展示櫃的鎖沒有反應。' },
          openMessage: '展示櫃打開了。', props: { skin: 'walnut' },
        },
        { id: 'ms_planetkey', kind: 'key', name: '天象廳的鑰匙', parent: 'ms_gallery_cab', position: [0, 0.566, 0], gives: 'ms_item_planetkey' },
        {
          id: 'ms_guide_note', kind: 'note', name: '櫃子上的便條', parent: 'ms_gallery_cab', onTop: true, position: [0, 1.202, 0],
          message: '這裡的畫家都很害羞，\n名字總是寫得好小好小。\n—— 導覽員',
        },
        {
          id: 'ms_planet_door', kind: 'door', name: '天象廳', position: [2.85, 0, -2.9], requires: 'ms_item_planetkey', goto: 'ms_planet',
          openMessage: '天象廳的門打開了，裡面一片漆黑。', props: { skin: 'black' },
        },
        { id: 'ms_rug3', kind: 'rug', name: '地毯', position: [0, 0.004, -0.8], props: { skin: 'gray' } },
      ],
    },
    // ───────── 天象廳（停電） ─────────
    {
      id: 'ms_planet',
      name: '天象廳',
      time: 'night',
      dark: true,
      room: { wallKind: 'plaster', wall: [24, 28, 46], wainscot: null, floor: 'carpet', floorColor: [34, 34, 52], ceiling: 'plaster', lamp: 'round' },   // 貼著天花板的燈，不會擋到牆上的星星
      hints: [
        '太暗了。用警衛室的手電筒照照看牆上。',
        '牆上的星星旁邊，有些只有手電筒照到才看得到的數字。',
        '控制台是九宮格手勢鎖：照 1、2、3、4、5 的順序連起星星（九顆星和九宮格的位置一樣）。',
        '從左下角往上、往右、往上、往右：7 → 4 → 5 → 2 → 3。',
      ],
      objects: [
        wallText('ms_constellation', '星座的標題', '夜之星的星座', 0, 2.4, 0.16, 'chalk'),
        ...[1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((n): ObjectDef[] => {
          const x = -0.7 + ((n - 1) % 3) * 0.7, y = 1.95 - Math.floor((n - 1) / 3) * 0.45, order = STAR_ORDER.indexOf(n);
          return [
            wallText(`ms_star_${n}`, `第 ${n} 顆星`, '★', x, y, 0.2, 'gold'),
            ...(order >= 0 ? [wallText(`ms_star_${n}_no`, `第 ${n} 顆星旁邊的數字`, String(order + 1), x + 0.2, y + 0.12, 0.12, 'chalk', 'light')] : []),
          ];
        }),
        {
          id: 'ms_console', kind: 'safe', name: '天象儀的控制台', position: [2.2, 0, -1.6], rotationY: -0.4, inspectable: true,
          lock: { type: 'pattern', answer: '74523', wrongMessage: '控制台閃了一下紅燈。' },
          openMessage: '控制台打開了。', props: { skin: 'black' },
        },
        { id: 'ms_gear_m', kind: 'trinket', name: '中齒輪', parent: 'ms_console', position: [0, 0.041, 0], props: { look: 'gear' }, gives: GEARS.m },
        // 彩蛋：手電筒照到才看得到的一行字 → 大廳地毯下的暗格
        wallText('ms_egg_hint', '手電筒照出來的一行字', '大廳的地毯下，還藏著一顆星。', 1.7, 1.25, 0.09, 'chalk', 'light'),
        { id: 'ms_planet_back', kind: 'door', name: '回到畫廊', position: [-2.7, 0, -2.9], goto: 'ms_gallery' },
      ],
    },
  ],
  rules: [],
};
