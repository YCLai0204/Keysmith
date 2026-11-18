import type { Project } from '../../core/types';

/**
 * 模板「告白密室」：兩個房間，最後讀到告白信。
 * 回憶的房間：照片下面的日期 → 木箱的日期鎖 12/24 → 拿到鑰匙柄；書櫃側面的暗格 → 鑰匙齒；
 *            在背包把兩半拼成「愛心鑰匙」→ 打開門。
 * 告白的房間：牆上的紙條說答案是一個名字 → 櫃子的文字鎖 → 告白信（通關）。
 * 使用者要改：畫框換成兩個人的合照、日期、名字、信的內容。
 */
const WALL_Z = -2.998;

export const confessionTemplate: Project = {
  meta: { title: '告白密室', startScene: 'cf_room1', version: 3 },
  items: [
    { id: 'cf_item_head', name: '鑰匙柄', description: '斷掉的鑰匙，握的地方刻著一顆小愛心。', icon: 'part' },
    { id: 'cf_item_blade', name: '鑰匙齒', description: '斷掉的鑰匙，只剩下前面有齒的部分。', icon: 'part' },
    { id: 'cf_item_key', name: '愛心鑰匙', description: '兩半拼起來的鑰匙，握的地方有一顆小愛心。', icon: 'key' },
  ],
  combos: [{
    id: 'cf_combo', a: 'cf_item_head', b: 'cf_item_blade', result: 'cf_item_key',
    message: '兩半的鑰匙剛好拼在一起，變成一把完整的愛心鑰匙！',
  }],
  scenes: [
    {
      id: 'cf_room1',
      name: '回憶的房間',
      time: 'dusk',
      room: { wallKind: 'wallpaper', wall: [236, 214, 200], wainscot: [215, 210, 200], floor: 'lightwood' },
      hints: [
        '牆上的照片下面，好像寫著一個日期。',
        '木箱的密碼是月份和日期：12 月 24 日 → 1224。',
        '另外半把鑰匙藏在書櫃的側面，仔細看看那塊小木板。',
        '在背包先點一半的鑰匙，再點另一半，就能拼成一把完整的鑰匙。',
      ],
      objects: [
        { id: 'cf_window', kind: 'window', name: '窗戶', position: [-1.3, 1.6, -3] },
        { id: 'cf_table', kind: 'table', name: '邊桌檯燈', position: [2.9, 0, -2.3] },
        { id: 'cf_rug', kind: 'rug', name: '地毯', position: [0.2, 0.004, -0.7], props: { skin: 'red' } },
        { id: 'cf_photo', kind: 'painting', name: '我們的合照', position: [0.2, 1.8, -2.996] },
        { id: 'cf_date', kind: 'clue', name: '照片下面的日期', position: [0.2, 1.22, WALL_Z], normal: [0, 0, 1], props: { text: '12.24', color: 'red', size: '0.16' } },
        {
          id: 'cf_note', kind: 'note', name: '牆上的紙條', position: [2.15, 1.55, -2.996], props: { mount: 'wall' },
          message: '還記得我們第一次約會的那一天嗎？\n我把那天的照片掛在牆上了。',
        },
        {
          id: 'cf_chest', kind: 'chest', name: '回憶木箱', position: [-0.9, 0, -1.1], rotationY: 0.3, inspectable: true,
          lock: { type: 'date', format: 'md', answer: '1224', wrongMessage: '不是這一天喔……再想想？' },
          openMessage: '箱子打開了！裡面只有半把鑰匙。',
        },
        { id: 'cf_head', kind: 'part', name: '鑰匙柄', parent: 'cf_chest', position: [-0.05, 0.36, 0.02], rotationY: 0.4, gives: 'cf_item_head' },
        { id: 'cf_shelf', kind: 'bookshelf', name: '書櫃', position: [-2.75, 0, -2.75] },
        {
          id: 'cf_hidden', kind: 'hotspot', name: '書櫃側面的暗格', parent: 'cf_shelf', position: [0.502, 0.75, 0], normal: [1, 0, 0], rotationY: 0,
          gives: 'cf_item_blade', message: '書櫃側面藏著另外半把鑰匙！', props: { look: 'panel' },
        },
        {
          id: 'cf_door', kind: 'door', name: '通往告白房間的門', position: [1.3, 0, -2.9], requires: 'cf_item_key', goto: 'cf_room2',
          openMessage: '愛心鑰匙轉了一圈，門打開了。',
        },
      ],
    },
    {
      id: 'cf_room2',
      name: '告白的房間',
      time: 'night',
      room: { wallKind: 'wallpaper', wall: [214, 168, 176], wainscot: [70, 45, 30], floor: 'carpet', floorColor: [128, 52, 66] },
      hints: [
        '牆上的紙條說，櫃子的密碼是一個名字。',
        '是你的名字喔！（兩個字）',
      ],
      objects: [
        { id: 'cf2_window', kind: 'window', name: '窗戶', position: [1.6, 1.75, -3] },
        { id: 'cf2_candle1', kind: 'candle', name: '燭台（左）', position: [-1.5, 0, -2.4], props: { arms: '3' } },
        { id: 'cf2_candle2', kind: 'candle', name: '燭台（右）', position: [1.5, 0, -2.4], props: { arms: '3' } },
        { id: 'cf2_plant', kind: 'plant', name: '盆栽', position: [3.0, 0, -2.3] },
        {
          id: 'cf2_note', kind: 'note', name: '牆上的紙條', position: [0, 1.75, -2.996], props: { mount: 'wall' },
          message: '最後一道鎖的密碼，\n是我每天都想著的那個名字。',
        },
        {
          id: 'cf2_cabinet', kind: 'cabinet', name: '告白的櫃子', position: [0, 0, -2.2], inspectable: true,
          lock: { type: 'text', answer: '小美', placeholder: '輸入名字', wrongMessage: '不是這個名字喔……' },
          openMessage: '櫃子打開了，裡面有一封信。',
        },
        {
          id: 'cf2_letter', kind: 'letter', name: '告白信', parent: 'cf2_cabinet', position: [0, 0.566, 0],
          message: '其實，我一直都很喜歡你。\n謝謝你一路解開這些謎題，走到這裡。\n你願意和我在一起嗎？', ending: true,
        },
        { id: 'cf2_back', kind: 'door', name: '回到上一個房間', position: [-2.9, 0, -2.9], goto: 'cf_room1' },
      ],
    },
  ],
  rules: [],
};
