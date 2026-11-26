import type { Project } from '../core/types';

/**
 * 第一次打開編輯器（瀏覽器裡還沒有存過專案）時載入的小範例，自動測試也從它開始；不在「新專案」的模板選單裡。
 * 流程：
 * 轉動木箱看到箱底密碼 → 解開數字鎖 → 拿到鑰匙 → 用鑰匙開門 → 進入書房讀信 → 通關
 *
 * 互動全部用物件設定（lock / gives / requires / goto / message）描述，箱底數字是一個貼在箱子上的線索物件；
 * 規則由 core/compile.ts 自動產生，所以 rules 是空的。
 */
export const sampleProject: Project = {
  meta: { title: '第一個謎題', startScene: 'scene_living', version: 4 },

  items: [
    { id: 'item_key', name: '小鑰匙', description: '一把黃銅鑰匙，看起來能開某扇門。', icon: 'key' },
  ],

  scenes: [
    {
      id: 'scene_living',
      name: '客廳',
      time: 'dusk',
      room: {},
      objects: [
        { id: 'obj_window', kind: 'window', name: '窗戶', position: [-1.2, 1.6, -3] },
        { id: 'obj_table', kind: 'table', name: '邊桌檯燈', position: [2.9, 0, -2.3] },
        { id: 'obj_rug', kind: 'rug', name: '地毯', position: [0.2, 0.004, -0.7] },
        {
          id: 'obj_chest', kind: 'chest', name: '木箱',
          position: [1, 0, -1.2], rotationY: -0.35,
          inspectable: true,
          lock: { type: 'number', digits: 4, answer: '0315', wrongMessage: '密碼不對…也許線索就藏在箱子上？' },
          openMessage: '喀噠！箱子打開了，裡面好像有東西。',
        },
        {
          // 貼在箱底的密碼線索：玩家要把箱子翻過來才看得到
          id: 'obj_clue', kind: 'clue', name: '箱底的數字', parent: 'obj_chest',
          position: [0, -0.002, 0], normal: [0, -1, 0],
          props: { text: '0315', size: '0.14' },
        },
        {
          id: 'obj_key', kind: 'key', name: '小鑰匙', parent: 'obj_chest',
          position: [-0.05, 0.36, 0.02], rotationY: 0.4,   // 放在箱內托盤上（托盤高 0.35）
          gives: 'item_key',
        },
        {
          id: 'obj_door', kind: 'door', name: '門',
          position: [1.8, 0, -2.9],
          requires: 'item_key', openMessage: '門打開了！', goto: 'scene_study',
        },
      ],
    },
    {
      id: 'scene_study',
      name: '書房',
      time: 'night',
      room: { wall: [150, 168, 148], wainscot: [70, 45, 30] },
      objects: [
        { id: 'obj_window_2', kind: 'window', name: '窗戶', position: [-1.2, 1.6, -3] },
        { id: 'obj_table_2', kind: 'table', name: '邊桌檯燈', position: [2.9, 0, -2.3] },
        { id: 'obj_rug_2', kind: 'rug', name: '地毯', position: [0.2, 0.004, -0.7] },
        {
          id: 'obj_door_back', kind: 'door', name: '門',
          position: [1.8, 0, -2.9],
          goto: 'scene_living',
        },
        {
          id: 'obj_letter', kind: 'letter', name: '信',
          position: [0.2, 0.005, -0.7],
          message: '信裡寫著：「生日快樂！」', ending: true,
        },
      ],
    },
  ],

  rules: [],
};
