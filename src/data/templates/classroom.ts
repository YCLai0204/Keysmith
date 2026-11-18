import type { Project } from '../../core/types';

/**
 * 模板「課堂闖關」：三個房間 = 三關，每關一道題目，答案就是鎖的密碼。
 * 第一關（數學）：牆上的算式 → 保險箱的數字鎖 → 鑰匙開門。
 * 第二關（國語）：牆上紙條的問題 → 門的文字鎖。
 * 第三關（自然）：牆上的問題 → 木箱的數字鎖 → 通關的信。
 * 老師只要改牆上的題目和每道鎖的答案（「提示」也記得一起改）。
 */
const WALL_Z = -2.998;
const SCHOOL = { wall: [214, 222, 206], wainscot: [150, 110, 70], floor: 'lightwood' } as const;

export const classroomTemplate: Project = {
  meta: { title: '課堂闖關', startScene: 'cl_math', version: 3 },
  items: [{ id: 'cl_item_key', name: '教室鑰匙', description: '掛著「第二關」名牌的鑰匙。', icon: 'key' }],
  scenes: [
    {
      id: 'cl_math',
      name: '第一關・數學',
      time: 'day',
      room: { ...SCHOOL, wall: [...SCHOOL.wall], wainscot: [...SCHOOL.wainscot] },
      hints: ['12 × 10 = 120，再加上 12 × 2 = 24。', '答案是 144，輸入到保險箱。'],
      objects: [
        { id: 'cl_m_window', kind: 'window', name: '窗戶', position: [-2.2, 1.6, -3] },
        { id: 'cl_m_title', kind: 'clue', name: '關卡名稱', position: [0, 2.55, WALL_Z], normal: [0, 0, 1], props: { text: '第一關・數學', color: 'ink', size: '0.2' } },
        { id: 'cl_m_q', kind: 'clue', name: '題目', position: [0, 2.05, WALL_Z], normal: [0, 0, 1], props: { text: '12 × 12 = ?', color: 'red', size: '0.3' } },
        { id: 'cl_m_tip', kind: 'clue', name: '說明', position: [0, 1.65, WALL_Z], normal: [0, 0, 1], props: { text: '答案是保險箱的密碼', color: 'ink', size: '0.12' } },
        {
          id: 'cl_m_safe', kind: 'safe', name: '保險箱', position: [-0.6, 0, -1.6], rotationY: 0.2, inspectable: true,
          lock: { type: 'number', digits: 3, answer: '144', wrongMessage: '算錯了，再算一次！' },
          openMessage: '答對了！保險箱打開了。',
        },
        { id: 'cl_m_key', kind: 'key', name: '教室鑰匙', parent: 'cl_m_safe', position: [0, 0.056, 0], rotationY: 0.3, gives: 'cl_item_key' },
        {
          id: 'cl_m_door', kind: 'door', name: '通往第二關的門', position: [1.9, 0, -2.9], requires: 'cl_item_key', goto: 'cl_chinese',
          openMessage: '門打開了！往第二關前進。',
        },
      ],
    },
    {
      id: 'cl_chinese',
      name: '第二關・國語',
      time: 'day',
      room: { ...SCHOOL, wall: [210, 214, 226], wainscot: [...SCHOOL.wainscot] },
      hints: ['這句話出自《論語》。', '答案是「孔子」，輸入到門上的鎖。'],
      objects: [
        { id: 'cl_c_window', kind: 'window', name: '窗戶', position: [-2.2, 1.6, -3] },
        { id: 'cl_c_title', kind: 'clue', name: '關卡名稱', position: [-0.1, 2.55, WALL_Z], normal: [0, 0, 1], props: { text: '第二關・國語', color: 'ink', size: '0.2' } },
        {
          id: 'cl_c_q', kind: 'note', name: '題目', position: [-0.1, 1.6, -2.996], props: { mount: 'wall' },
          message: '「三人行，必有我師焉。」\n這句話是誰說的？\n答案就是門的密碼。',
        },
        { id: 'cl_c_plant', kind: 'plant', name: '盆栽', position: [-3.0, 0, -2.3] },
        {
          id: 'cl_c_door', kind: 'door', name: '通往第三關的門', position: [1.9, 0, -2.9], goto: 'cl_science',
          lock: { type: 'text', answer: '孔子', placeholder: '輸入兩個字', wrongMessage: '不是這位喔，再想想！' },
          openMessage: '答對了！門打開了。',
        },
      ],
    },
    {
      id: 'cl_science',
      name: '第三關・自然',
      time: 'day',
      room: { ...SCHOOL, wall: [222, 214, 196], wainscot: [...SCHOOL.wainscot] },
      hints: ['在平地（一大氣壓）燒開水，水會在攝氏幾度沸騰？', '答案是 100，輸入到木箱。'],
      objects: [
        { id: 'cl_s_window', kind: 'window', name: '窗戶', position: [2.0, 1.6, -3] },
        { id: 'cl_s_title', kind: 'clue', name: '關卡名稱', position: [-0.4, 2.55, WALL_Z], normal: [0, 0, 1], props: { text: '第三關・自然', color: 'ink', size: '0.2' } },
        { id: 'cl_s_q', kind: 'clue', name: '題目', position: [-0.4, 2.05, WALL_Z], normal: [0, 0, 1], props: { text: '水在攝氏幾度會沸騰？', color: 'red', size: '0.22' } },
        { id: 'cl_s_tip', kind: 'clue', name: '說明', position: [-0.4, 1.7, WALL_Z], normal: [0, 0, 1], props: { text: '答案是木箱的密碼', color: 'ink', size: '0.12' } },
        {
          id: 'cl_s_chest', kind: 'chest', name: '木箱', position: [0.3, 0, -1.2], rotationY: -0.2, inspectable: true,
          lock: { type: 'number', digits: 3, answer: '100', wrongMessage: '不對喔，想想燒開水的時候！' },
          openMessage: '答對了！箱子打開了。',
        },
        {
          id: 'cl_s_letter', kind: 'letter', name: '過關證書', parent: 'cl_s_chest', position: [0, 0.36, 0],
          message: '數學、國語、自然都難不倒你們，全班過關！', ending: true,
        },
        { id: 'cl_s_back', kind: 'door', name: '回到第二關', position: [-2.6, 0, -2.9], goto: 'cl_chinese' },
      ],
    },
  ],
  rules: [],
};
