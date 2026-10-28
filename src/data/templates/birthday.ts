import type { Project } from '../../core/types';

/**
 * 模板「生日驚喜盒」：一個房間、三步驟。
 * 牆上的時鐘停在 3:15 → 禮物盒的日期鎖是生日 03/15 → 拿到金鑰匙 → 打開保險箱 → 讀生日卡片（通關）。
 * 使用者只要把日期、時鐘時間和卡片內容改成自己的就能送人。
 */
export const birthdayTemplate: Project = {
  meta: { title: '生日驚喜盒', startScene: 'b_room', version: 2 },
  items: [{ id: 'b_item_key', name: '金鑰匙', description: '綁著緞帶的小金鑰匙。', icon: 'key' }],
  scenes: [{
    id: 'b_room',
    name: '派對房間',
    time: 'dusk',
    room: { wallKind: 'wallpaper', wall: [240, 206, 214], wainscot: [215, 210, 200], floor: 'carpet', floorColor: [150, 92, 110] },
    objects: [
      { id: 'b_window', kind: 'window', name: '窗戶', position: [-1.2, 1.6, -3] },
      { id: 'b_table', kind: 'table', name: '邊桌檯燈', position: [2.9, 0, -2.3] },
      { id: 'b_rug', kind: 'rug', name: '地毯', position: [0.2, 0.004, -0.7] },
      { id: 'b_plant', kind: 'plant', name: '盆栽', position: [-3.2, 0, -2.3] },
      { id: 'b_clock', kind: 'clock', name: '停住的時鐘', position: [1.0, 2.15, -2.996], props: { time: '03:15' } },
      {
        id: 'b_hint', kind: 'note', name: '牆上的紙條', position: [0.1, 1.55, -2.996], props: { mount: 'wall' },
        message: '紙條上寫著：「禮物盒的密碼，是一個對我很重要的日子。時鐘好像停在那個時候……」',
      },
      {
        id: 'b_box', kind: 'chest', name: '禮物盒', position: [-1.0, 0, -1.1], rotationY: 0.3, inspectable: true,
        lock: { type: 'date', format: 'md', answer: '0315', wrongMessage: '不是這一天喔，再想想看？' },
        openMessage: '禮物盒打開了！裡面有一把小鑰匙。',
      },
      { id: 'b_key', kind: 'key', name: '金鑰匙', parent: 'b_box', position: [-0.05, 0.36, 0.02], rotationY: 0.4, gives: 'b_item_key' },
      {
        id: 'b_safe', kind: 'safe', name: '保險箱', position: [1.3, 0, -1.5], rotationY: -0.3, inspectable: true,
        requires: 'b_item_key', openMessage: '保險箱打開了……',
      },
      {
        id: 'b_card', kind: 'letter', name: '生日卡片', parent: 'b_safe', position: [0, 0.046, 0],
        message: '「生日快樂！謝謝你一直陪在我身邊，希望新的一歲每天都很開心。」', ending: true,
      },
    ],
  }],
  rules: [],
};
