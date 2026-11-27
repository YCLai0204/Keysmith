import type { ObjectDef, Project, RoomStyle, Rule } from '../../core/types';

/**
 * 模板「老鐘錶店」：五個畫面（店面和工作室各有兩面牆，左右轉換）＋停電的閣樓，約 20～40 分鐘。
 * 參考密室逃脫的設計原則：好幾條支線可以同時進行、每道題至少兩層（換算、排序、組合）、不放誤導用的假線索，
 * 最後的總結題要把前面拿到的東西合起來。紙條只寫故事裡會說的話，怎麼解寫在每個畫面的提示裡。
 *
 * 店面・櫃台：皮箱（沒上鎖）→ 放大鏡、紙條；招牌下面的小字「早上九點三十五分開門」→ 櫃台的座鐘轉到 9:35
 *            → 木條箱 → 鑰匙柄、修理單 No.2。
 * 店面・陳列牆：四個不同外框的鐘＋打亂順序的價目表＋「由左到右，從便宜排到貴」→ 銅 7、金 4、黑 2、銀 9
 *            → 陳列櫃 7429 → 鑰匙齒、修理單 No.1；書櫃側面的暗格 → 打火機。
 *            鑰匙柄＋鑰匙齒＝工作室的鑰匙 → 櫃台那面牆的門。
 * 工作室・鐘牆：三個不準的鐘，下面的小字寫著快 / 慢幾分鐘 → 7:10 → 落地鐘 → 酒桶 → 小鑰匙。
 * 工作室・工作檯：小鑰匙 → 醫藥箱 → 電池、蓋子裡面的小字「1968.04.12」→ 保險箱日期鎖 0412
 *            → 沒有電池的手電筒、修理單 No.3；手電筒＋電池；樓梯 → 閣樓。
 * 閣樓（停電）：手電筒照出「四張修理單，四個鐘。」；打火機點亮兩座燭台 → 舊皮箱打開（進階規則）→ 修理單 No.4。
 * 總結：修理單 No.1～4 寫著金框掛鐘、落地鐘、修到一半的座鐘、櫃台的座鐘，照順序讀它們「現在」的時針：
 *       4（4:00）、7（玩家轉到 7:10）、3（3:40）、9（玩家轉到 9:35）→ 保管箱 4739 → 師傅的信（通關）。
 * 彩蛋（不影響破關）：工作室照片下面的小字「十三號在時間的背後」→ 落地鐘拿起來轉到背面的暗格 → 刻著 13 的小鑰匙
 *       → 閣樓的小保險箱 → 第十三號懷錶和師傅的悄悄話。沒找到的人點小保險箱會看到「需要刻著 13 的小鑰匙」。
 * 使用者要改：店名、開門時間、價錢、鐘的時間、開店日期、修理單、師傅的信。
 */
const WALL_Z = -2.998;   // 後牆表面再往前一點點，文字才不會和牆面閃爍

/** 貼在後牆上的字；hidden: tiny = 很小，要用放大鏡才看得清楚，light = 手電筒照到才看得到 */
function wallText(id: string, name: string, text: string, x: number, y: number, size: number, color: string, hidden?: 'tiny' | 'light'): ObjectDef {
  return {
    id, kind: 'clue', name, position: [x, y, WALL_Z], normal: [0, 0, 1], rotationY: 0,
    props: { text, color, size: String(size), ...(hidden ? { hidden } : {}) },
  };
}

/** 修理單：放在箱子、櫃子裡的手寫紙條（總結題要用的四張） */
const ticket = (id: string, no: number, clock: string, state: string, parent: string, position: [number, number, number], rotationY = 0): ObjectDef => ({
  id, kind: 'note', name: `修理單 No.${no}`, parent, position, rotationY,
  message: `林記鐘錶　修理單\nNo.${no}\n品名：${clock}\n狀況：${state}`,
});

/** 陳列牆上的鐘：[代號, 外框, x, y, 時間]；照價錢從便宜到貴（銅 → 金 → 黑 → 銀）讀時針 = 陳列櫃的密碼 7429 */
const SHOP_CLOCKS: [string, string, number, number, string][] = [
  ['gold', 'gold', -2.55, 2.3, '04:00'],
  ['chrome', 'chrome', -1.75, 2.15, '09:00'],
  ['black', 'black', -0.95, 2.35, '02:00'],
  ['copper', 'copper', -0.15, 2.2, '07:00'],
];
const FRAME_NAME: Record<string, string> = { gold: '金框', chrome: '銀框', black: '黑框', copper: '銅框' };

/** 工作室後牆上三個不準的鐘：[代號, x, 鐘上的時間, 鐘下面的小字]；正確的時間都是 7:10 */
const WRONG_CLOCKS: [string, number, string, string][] = [
  ['a', -0.55, '07:20', '快 10 分鐘'],
  ['b', 0.45, '06:55', '慢 15 分鐘'],
  ['c', 1.45, '07:05', '慢 5 分鐘'],
];

/** 閣樓的燭台點亮一座，「燭光」就加 1；兩座都亮了舊皮箱打開 */
const candleRule = (id: string, target: string): Rule =>
  ({ id, when: { event: 'object.state', target, state: 'open' }, then: [{ action: 'variable.add', name: '燭光', value: 1 }] });

/** 同一個房間的兩面牆用一樣的樣子（每次給一份新的，編輯器改其中一面不會連動到另一面） */
const shopRoom = (): RoomStyle => ({ wallKind: 'wallpaper', wall: [224, 204, 172], wainscot: [110, 72, 44], floor: 'parquet', ceiling: 'wood', lamp: 'pendant' });
const workshopRoom = (): RoomStyle => ({ wall: [206, 196, 170], wainscot: [84, 58, 40], floor: 'wood', ceiling: 'beams', lamp: 'bulbs' });

export const clockShopTemplate: Project = {
  meta: { title: '老鐘錶店', startScene: 'ck_shop', version: 4 },
  items: [
    { id: 'ck_item_magnifier', name: '放大鏡', description: '師傅修錶用的放大鏡，可以看清楚很小的字。', icon: 'magnifier' },
    { id: 'ck_item_head', name: '鑰匙柄', description: '斷掉的鑰匙，握的地方刻著一個小小的鐘。', icon: 'part' },
    { id: 'ck_item_blade', name: '鑰匙齒', description: '斷掉的鑰匙，只剩下前面有齒的部分。', icon: 'part' },
    { id: 'ck_item_key', name: '工作室的鑰匙', description: '兩半拼起來的鑰匙。', icon: 'key' },
    { id: 'ck_item_lighter', name: '打火機', description: '師傅的老打火機，還點得著。', icon: 'lighter' },
    { id: 'ck_item_medkey', name: '小鑰匙', description: '從酒桶裡找到的小鑰匙，上面有一個紅色的十字。', icon: 'key' },
    { id: 'ck_item_battery', name: '電池', description: '一顆還有電的電池。', icon: 'battery' },
    { id: 'ck_item_torchbody', name: '沒有電池的手電筒', description: '按了沒有反應，電池盒是空的。', icon: 'part' },
    { id: 'ck_item_torch', name: '手電筒', description: '裝好電池的手電筒，可以照亮暗的地方。', icon: 'flashlight' },
    { id: 'ck_item_key13', name: '刻著 13 的小鑰匙', description: '藏在落地鐘背後的小鑰匙，上面刻著「13」。', icon: 'key' },
    { id: 'ck_item_watch13', name: '第十三號懷錶', description: '師傅做的最後一支錶，背面刻著「13」。打開蓋子，裡面沒有指針。', icon: 'watch' },
  ],
  combos: [
    { id: 'ck_combo_key', a: 'ck_item_head', b: 'ck_item_blade', result: 'ck_item_key', message: '兩半的鑰匙剛好拼在一起，變成一把完整的鑰匙！' },
    { id: 'ck_combo_torch', a: 'ck_item_torchbody', b: 'ck_item_battery', result: 'ck_item_torch', message: '裝上電池，手電筒亮了！' },
  ],
  variables: [{ name: '燭光', initial: 0 }],
  scenes: [
    // ───────── 店面・櫃台（一開始的地方） ─────────
    {
      id: 'ck_shop',
      name: '店面・櫃台',
      time: 'dusk',
      ambience: 'clock',
      exits: { right: 'ck_display', left: 'ck_display' },
      room: shopRoom(),
      hints: [
        '師傅的皮箱好像沒有上鎖。',
        '招牌下面有一行看不清楚的字。把放大鏡拿出來，對著它看看。',
        '紙條說「櫃台的鐘要先醒來」，招牌下面寫著開門的時間。',
        '點櫃台上的座鐘，把它轉到 9:35。',
        '右邊的門要兩半拼起來的鑰匙：另一半在陳列牆那邊（畫面旁邊的箭頭可以轉過去）。',
      ],
      objects: [
        wallText('ck_sign', '招牌', '林記鐘錶', 0, 2.42, 0.32, 'red'),
        wallText('ck_sign_tiny', '招牌下面的小字', '早上九點三十五分開門', 0, 2.15, 0.055, 'ink', 'tiny'),
        { id: 'ck_window', kind: 'window', name: '窗戶', position: [-1.75, 1.6, -3] },
        { id: 'ck_painting', kind: 'painting', name: '老街的畫', position: [1.1, 1.7, -2.996] },
        { id: 'ck_rug', kind: 'rug', name: '地毯', position: [0.1, 0.004, -0.8], props: { skin: 'red' } },
        { id: 'ck_plant', kind: 'plant', name: '盆栽', position: [3.3, 0, -2.5] },
        {
          id: 'ck_suitcase', kind: 'suitcase', name: '師傅的皮箱', position: [-2.55, 0, -1.45], rotationY: 0.35, inspectable: true,
          openMessage: '皮箱打開了。',
        },
        { id: 'ck_magnifier', kind: 'magnifier', name: '放大鏡', parent: 'ck_suitcase', position: [-0.15, 0.029, 0], gives: 'ck_item_magnifier' },
        {
          id: 'ck_note', kind: 'note', name: '師傅的紙條', parent: 'ck_suitcase', position: [0.15, 0.029, 0],
          message: '學徒：\n我出遠門了，店就交給你。\n店裡的鐘全都停了。\n開店之前，櫃台的鐘要先醒來。\n—— 師傅',
        },
        { id: 'ck_counter', kind: 'teatable', name: '櫃台', position: [0.3, 0, -2.25] },
        {
          id: 'ck_mantel', kind: 'mantelclock', name: '櫃台的座鐘', parent: 'ck_counter', position: [0, 0.499, 0],
          props: { time: '12:00' }, lock: { type: 'clock', answer: '9:35' }, opens: 'ck_crate',
        },
        { id: 'ck_lantern', kind: 'lantern', name: '提燈', parent: 'ck_counter', position: [0.28, 0.499, 0.2] },
        {
          id: 'ck_crate', kind: 'crate', name: '木條箱', position: [-0.95, 0, -1.45], rotationY: 0.15, initialState: 'locked', inspectable: true,
          openMessage: '座鐘噹噹響了兩聲，木條箱的蓋子鬆開了！',
        },
        { id: 'ck_head', kind: 'part', name: '鑰匙柄', parent: 'ck_crate', position: [0.1, 0.28, 0], gives: 'ck_item_head' },
        ticket('ck_ticket2', 2, '落地鐘', '走得不準', 'ck_crate', [-0.048, 0.28, 0]),
        {
          id: 'ck_door', kind: 'door', name: '通往工作室的門', position: [2.45, 0, -2.9], requires: 'ck_item_key', goto: 'ck_workshop',
          openMessage: '鑰匙轉了一圈，工作室的門打開了。',
        },
      ],
    },
    // ───────── 店面・陳列牆（左右轉過來） ─────────
    {
      id: 'ck_display',
      name: '店面・陳列牆',
      time: 'dusk',
      ambience: 'clock',
      exits: { left: 'ck_shop', right: 'ck_shop' },
      room: shopRoom(),
      hints: [
        '陳列櫃旁邊的牌子說，櫃子裡的東西由左到右、從便宜排到貴。價目表在牆上。',
        '照價目表從便宜到貴排：銅框 300、金框 500、黑框 800、銀框 1200。',
        '照這個順序讀每個鐘的時針：銅 7、金 4、黑 2、銀 9 → 陳列櫃的密碼是 7429。',
        '書櫃的側面好像有一塊木板的縫不太一樣。',
        '在背包先點鑰匙柄、再點鑰匙齒，拼成一把完整的鑰匙，再回櫃台那面牆開門。',
      ],
      objects: [
        ...SHOP_CLOCKS.map(([key, skin, x, y, time]): ObjectDef => ({
          id: `ck_clock_${key}`, kind: 'clock', name: `${FRAME_NAME[skin]}掛鐘`, position: [x, y, -2.996],
          props: { time, ...(skin === 'chrome' ? {} : { skin }) },
        })),
        {
          id: 'ck_prices', kind: 'note', name: '價目表', position: [2.55, 1.6, -2.996], props: { mount: 'wall' },
          message: '價目表\n金框掛鐘　500 元\n銀框掛鐘　1200 元\n黑框掛鐘　800 元\n銅框掛鐘　300 元',
        },
        wallText('ck_rule', '陳列櫃上面的牌子', '由左到右，從便宜排到貴', 1.2, 1.45, 0.1, 'ink'),
        {
          id: 'ck_cabinet', kind: 'cabinet', name: '陳列櫃', position: [1.2, 0, -2.72], inspectable: true,
          lock: { type: 'number', digits: 4, answer: '7429', wrongMessage: '櫃門動也不動。' },
          openMessage: '喀噠一聲，陳列櫃打開了。',
        },
        { id: 'ck_blade', kind: 'part', name: '鑰匙齒', parent: 'ck_cabinet', position: [-0.15, 0.566, 0], rotationY: -0.4, gives: 'ck_item_blade' },
        ticket('ck_ticket1', 1, '金框掛鐘', '停了，不用修', 'ck_cabinet', [0.15, 0.566, 0], 0.2),
        { id: 'ck_shelf', kind: 'bookshelf', name: '書櫃', position: [-3.2, 0, -2.6] },
        {
          id: 'ck_hidden', kind: 'hotspot', name: '書櫃側面的暗格', parent: 'ck_shelf', position: [0.502, 0.55, 0], normal: [1, 0, 0], rotationY: 0,
          gives: 'ck_item_lighter', message: '書櫃側面藏著一個打火機！', props: { look: 'panel' },
        },
        { id: 'ck_armchair', kind: 'armchair', name: '扶手椅', position: [-1.3, 0, -1.4], rotationY: 0.4 },
        { id: 'ck_rug2', kind: 'rug', name: '地毯', position: [0.4, 0.004, -0.6], props: { skin: 'beige' } },
        { id: 'ck_plant2', kind: 'plant', name: '盆栽', position: [3.3, 0, -2.5], props: { skin: 'white' } },
      ],
    },
    // ───────── 工作室・鐘牆 ─────────
    {
      id: 'ck_workshop',
      name: '工作室・鐘牆',
      time: 'night',
      ambience: 'clock',
      exits: { right: 'ck_bench', left: 'ck_bench' },
      room: workshopRoom(),
      hints: [
        '牆上的三個鐘都不準。它們下面好像寫著什麼，用放大鏡看看。',
        '快的要往回扣，慢的要往後加：三個鐘會算出同一個時間。',
        '7:20 快 10 分鐘、6:55 慢 15 分鐘、7:05 慢 5 分鐘，正確的時間是 7:10：點落地鐘拿起來，再點鐘面把它轉到 7:10。',
        '酒桶裡的小鑰匙，在工作檯那面牆用得到。',
        '（不影響破關）開店那天的照片下面，好像也有一行很小的字……',
      ],
      objects: [
        ...WRONG_CLOCKS.flatMap(([key, x, time, diff]): ObjectDef[] => [
          { id: `ck2_clock_${key}`, kind: 'clock', name: `不準的鐘（${time.replace(/^0/, '')}）`, position: [x, 2.0, -2.996], props: { time } },
          wallText(`ck2_clock_${key}_tiny`, `鐘下面的小字（${diff}）`, diff, x, 1.62, 0.055, 'ink', 'tiny'),
        ]),
        {
          id: 'ck2_note', kind: 'note', name: '牆上的紙條', position: [0.45, 1.3, -2.996], props: { mount: 'wall' },
          message: '這面牆上的鐘，\n沒有一個說實話。',
        },
        { id: 'ck2_photo', kind: 'painting', name: '開店那天的照片', position: [-1.75, 1.95, -2.996], props: { skin: 'gold' } },
        { id: 'ck2_rug', kind: 'rug', name: '地毯', position: [0, 0.004, -0.7], props: { skin: 'green' } },
        {
          id: 'ck2_grandclock', kind: 'grandclock', name: '落地鐘', position: [2.75, 0, -2.7], inspectable: true,
          props: { time: '12:00' }, lock: { type: 'clock', answer: '7:10' }, opens: 'ck2_barrel',
        },
        // 彩蛋：照片下面的小字 → 落地鐘的背面（拿起來 360° 轉過去才看得到）藏著刻著 13 的小鑰匙 → 閣樓的小保險箱
        wallText('ck2_photo_tiny', '照片下面的小字', '十三號在時間的背後', -1.75, 1.45, 0.05, 'ink', 'tiny'),
        {
          id: 'ck2_clock_back', kind: 'hotspot', name: '落地鐘背後的暗格', parent: 'ck2_grandclock', position: [0, 1.0, -0.1873], normal: [0, 0, -1], rotationY: 0,
          gives: 'ck_item_key13', message: '落地鐘的背後藏著一把刻著「13」的小鑰匙！', props: { look: 'panel' },
        },
        {
          id: 'ck2_barrel', kind: 'barrel', name: '酒桶', position: [1.75, 0, -1.55], initialState: 'locked', inspectable: true,
          openMessage: '落地鐘敲了七下，酒桶的蓋子彈開了！',
        },
        { id: 'ck2_medkey', kind: 'key', name: '小鑰匙', parent: 'ck2_barrel', position: [0, 0.838, 0], rotationY: Math.PI / 2, gives: 'ck_item_medkey' },
        { id: 'ck2_stool', kind: 'stool', name: '吧台椅', position: [-0.9, 0, -1.6] },
        { id: 'ck2_back', kind: 'door', name: '回到店面', position: [-3.15, 0, -2.9], goto: 'ck_shop' },
      ],
    },
    // ───────── 工作室・工作檯（左右轉過來） ─────────
    {
      id: 'ck_bench',
      name: '工作室・工作檯',
      time: 'night',
      ambience: 'clock',
      exits: { left: 'ck_workshop', right: 'ck_workshop' },
      room: workshopRoom(),
      hints: [
        '醫藥箱要用酒桶裡的小鑰匙打開。',
        '醫藥箱的蓋子裡面有很小的字，打開後用放大鏡看。',
        '保險箱是日期鎖：蓋子裡面寫著 1968.04.12 → 月、日是 0412。',
        '在背包把「沒有電池的手電筒」和「電池」組合起來。樓梯通往閣樓。',
      ],
      objects: [
        { id: 'ck3_bench', kind: 'table', name: '工作燈', position: [-0.75, 0, -2.62] },
        { id: 'ck3_mantel', kind: 'mantelclock', name: '修到一半的座鐘', parent: 'ck3_bench', position: [0, 0.72, 0.17], props: { time: '03:40' } },
        // 讓玩家知道這台座鐘是「修到一半的」（修理單 No.3 說的就是它）
        {
          id: 'ck3_bench_note', kind: 'note', name: '工作檯上的紙條', parent: 'ck3_bench', position: [0.24, 0.72, -0.1], rotationY: -0.2,
          message: '別碰！\n這台座鐘我修到一半，\n齒輪還沒裝回去，\n指針就一直停在那裡。\n—— 師傅',
        },
        { id: 'ck3_table', kind: 'teatable', name: '小茶几', position: [0.25, 0, -1.5] },
        {
          id: 'ck3_medkit', kind: 'medkit', name: '醫藥箱', parent: 'ck3_table', position: [0, 0.499, 0], rotationY: -0.15, inspectable: true,
          requires: 'ck_item_medkey', openMessage: '醫藥箱打開了。',
        },
        { id: 'ck3_battery', kind: 'trinket', name: '電池', parent: 'ck3_medkit', position: [0, 0.045, 0], rotationY: 0.3, props: { look: 'battery' }, gives: 'ck_item_battery' },
        // 醫藥箱蓋子內側的小字：貼在會動的蓋子（modelLid）上，打開後蓋子立起來才看得到
        {
          id: 'ck3_lid_tiny', kind: 'clue', name: '蓋子裡面的小字', parent: 'ck3_medkit', part: 'modelLid',
          position: [0, 0.0225, 0.17], normal: [0, -1, 0], rotationY: Math.PI,
          props: { text: '林記 1968.04.12', color: 'chalk', size: '0.045', hidden: 'tiny' },
        },
        {
          id: 'ck3_safe', kind: 'safe', name: '師傅的保險箱', position: [-2.35, 0, -0.95], rotationY: 0.5, inspectable: true,
          lock: { type: 'date', format: 'md', answer: '0412', wrongMessage: '不是這一天。' },
          openMessage: '保險箱打開了。',
        },
        { id: 'ck3_torchbody', kind: 'part', name: '沒有電池的手電筒', parent: 'ck3_safe', position: [-0.11, 0.046, 0], gives: 'ck_item_torchbody' },
        ticket('ck3_ticket3', 3, '修到一半的座鐘', '還沒修好', 'ck3_safe', [0.065, 0.046, 0], 0.1),
        { id: 'ck3_stairs', kind: 'stairs', name: '通往閣樓的樓梯', position: [2.3, 0, -2.3], goto: 'ck_attic' },
        { id: 'ck3_window', kind: 'window', name: '窗戶', position: [0.6, 1.7, -3] },
      ],
    },
    // ───────── 閣樓（停電） ─────────
    {
      id: 'ck_attic',
      name: '閣樓',
      time: 'night',
      dark: true,
      ambience: 'wind',
      room: { wallKind: 'planks', wall: [120, 92, 66], wainscot: null, floor: 'wood', ceiling: 'beams', lamp: 'bulbs' },
      hints: [
        '太暗了。在背包把手電筒組好，打開照照看牆上。',
        '兩座燭台都沒點著。打火機在店面陳列牆的書櫃側面。',
        '兩座燭台都點亮後，舊皮箱會打開，裡面是最後一張修理單。',
        '牆上寫著「四張修理單，四個鐘」：照 No.1～4 的順序，看修理單上寫的那個鐘「現在」時針指著幾點。',
        '金框掛鐘 4 點、落地鐘 7 點（你轉的 7:10）、修到一半的座鐘 3 點、櫃台的座鐘 9 點（你轉的 9:35）→ 保管箱的密碼是 4739。',
      ],
      objects: [
        wallText('ck5_hidden', '手電筒照出來的字', '四張修理單，四個鐘。', 0.9, 1.8, 0.2, 'chalk', 'light'),
        { id: 'ck5_candle1', kind: 'candle', name: '燭台（左）', position: [-1.7, 0, -2.45], props: { arms: '3', lit: '0' }, requires: '*lighter' },
        { id: 'ck5_candle2', kind: 'candle', name: '燭台（右）', position: [1.7, 0, -2.45], props: { arms: '3', lit: '0' }, requires: '*lighter' },
        {
          id: 'ck5_chest', kind: 'chest', name: '師傅的保管箱', position: [0.1, 0, -1.5], rotationY: -0.15, inspectable: true,
          lock: { type: 'number', digits: 4, answer: '4739', wrongMessage: '保管箱動也不動。' },
          openMessage: '保管箱打開了，裡面有一封信。',
        },
        {
          id: 'ck5_letter', kind: 'letter', name: '師傅的信', parent: 'ck5_chest', position: [0, 0.36, 0], ending: true,
          message: '學徒：\n你把店裡的鐘都叫醒了，\n也找齊了我留下的四張修理單。\n修鐘最要緊的，就是耐心和細心，\n你兩樣都有了。\n從今天起，林記就交給你了。\n—— 師傅',
        },
        {
          id: 'ck5_suitcase', kind: 'suitcase', name: '舊皮箱', position: [2.75, 0, -1.6], rotationY: -0.35, initialState: 'locked', inspectable: true,
        },
        ticket('ck5_ticket4', 4, '櫃台的座鐘', '每天開店前要對時', 'ck5_suitcase', [0, 0.029, 0]),
        { id: 'ck5_crate', kind: 'crate', name: '舊木條箱', position: [-2.7, 0, -2.6], rotationY: 0.2 },
        { id: 'ck5_basket', kind: 'basket', name: '藤籃', parent: 'ck5_crate', onTop: true, position: [0, 0.35, 0] },
        { id: 'ck5_back', kind: 'door', name: '下樓', position: [-0.7, 0, -2.9], goto: 'ck_bench' },
        // 彩蛋：要用落地鐘背後的「刻著 13 的小鑰匙」打開，不影響破關
        {
          id: 'ck5_safe', kind: 'safe', name: '師傅的小保險箱', position: [-2.75, 0, -1.2], rotationY: 0.55, inspectable: true,
          requires: 'ck_item_key13', openMessage: '小鑰匙轉了一圈，保險箱打開了。裡面有一支懷錶和一張紙條。', props: { skin: 'black' },
        },
        {
          id: 'ck5_secret', kind: 'note', name: '師傅的悄悄話', parent: 'ck5_safe', position: [0.06, 0.046, 0],
          message: '給最細心的學徒：\n第十三號懷錶，是我做的最後一支錶。\n它沒有指針，\n因為我還沒想好要讓它指著什麼時間。\n等你哪天想好了，就替我裝上吧。\n—— 師傅',
        },
        // 彩蛋的寶物：師傅的最後一支懷錶（拿到了只是紀念，不用拿去開什麼）
        {
          id: 'ck5_watch', kind: 'trinket', name: '第十三號懷錶', parent: 'ck5_safe', position: [-0.14, 0.046, 0.06], rotationY: 0.5,
          props: { look: 'watch' }, gives: 'ck_item_watch13',
        },
      ],
    },
  ],
  rules: [
    candleRule('ck_rule_candle1', 'ck5_candle1'),
    candleRule('ck_rule_candle2', 'ck5_candle2'),
    {
      id: 'ck_rule_suitcase', when: { event: 'variable.changed', name: '燭光' }, if: [{ type: 'variable', name: '燭光', op: '>=', value: 2 }],
      then: [{ action: 'object.setState', target: 'ck5_suitcase', state: 'open' }, { action: 'ui.message', text: '燭光照亮了閣樓，舊皮箱的扣環「啪」一聲彈開了。' }],
    },
  ],
};
