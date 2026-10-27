import type { Project } from '../core/types';

/**
 * Phase 0 範例謎題：
 * 轉動木箱看到箱底密碼 → 解開數字鎖 → 拿到鑰匙 → 用鑰匙開門 → 進入書房讀信 → 通關
 */
export const sampleProject: Project = {
  meta: { title: '第一個謎題', startScene: 'scene_living' },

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
        {
          id: 'obj_chest', kind: 'chest', name: '木箱',
          position: [1, 0, -1.2], rotationY: -0.35,
          initialState: 'locked', inspectable: true,
          lock: { type: 'number', digits: 4, answer: '0315', wrongMessage: '密碼不對…也許線索就藏在箱子上？' },
          props: { clue: '0315' },
        },
        {
          id: 'obj_key', kind: 'key', name: '小鑰匙', parent: 'obj_chest',
          position: [-0.05, 0.36, 0.02], rotationY: 0.4,   // 放在箱內托盤上（托盤高 0.35）
          initialState: 'inChest',
        },
        {
          id: 'obj_door', kind: 'door', name: '門',
          position: [1.8, 0, -2.9],
          initialState: 'locked',
        },
      ],
    },
    {
      id: 'scene_study',
      name: '書房',
      time: 'night',
      room: { wall: [150, 168, 148], wainscot: [70, 45, 30] },
      objects: [
        {
          id: 'obj_door_back', kind: 'door', name: '門',
          position: [1.8, 0, -2.9],
          initialState: 'open',
        },
        {
          id: 'obj_letter', kind: 'letter', name: '信',
          position: [0.2, 0.005, -0.7],
          initialState: 'sealed',
        },
      ],
    },
  ],

  rules: [
    {
      id: 'r_chest_open',
      when: { event: 'lock.solved', target: 'obj_chest' },
      then: [
        { action: 'object.setState', target: 'obj_chest', state: 'open' },
        { action: 'ui.message', text: '喀噠！箱子打開了，裡面好像有東西。' },
      ],
    },
    {
      id: 'r_take_key',
      when: { event: 'object.clicked', target: 'obj_key' },
      if: [{ type: 'objectState', target: 'obj_chest', state: 'open' }],
      then: [
        { action: 'inventory.add', item: 'item_key' },
        { action: 'object.setState', target: 'obj_key', state: 'taken' },
        { action: 'ui.message', text: '獲得：小鑰匙' },
      ],
    },
    {
      id: 'r_door_locked',
      when: { event: 'object.clicked', target: 'obj_door' },
      if: [{ type: 'objectState', target: 'obj_door', state: 'locked' }],
      then: [{ action: 'ui.message', text: '門鎖住了，需要一把鑰匙。' }],
    },
    {
      id: 'r_door_unlock',
      when: { event: 'item.used', item: 'item_key', target: 'obj_door' },
      then: [
        { action: 'object.setState', target: 'obj_door', state: 'open' },
        { action: 'inventory.remove', item: 'item_key' },
        { action: 'ui.message', text: '門打開了！' },
      ],
    },
    {
      id: 'r_door_enter',
      when: { event: 'object.clicked', target: 'obj_door' },
      if: [{ type: 'objectState', target: 'obj_door', state: 'open' }],
      then: [{ action: 'scene.goto', scene: 'scene_study' }],
    },
    {
      id: 'r_door_back',
      when: { event: 'object.clicked', target: 'obj_door_back' },
      then: [{ action: 'scene.goto', scene: 'scene_living' }],
    },
    {
      id: 'r_letter',
      when: { event: 'object.clicked', target: 'obj_letter' },
      then: [{ action: 'game.end', text: '恭喜通關！\n信裡寫著：「生日快樂！」' }],
    },
  ],
};
