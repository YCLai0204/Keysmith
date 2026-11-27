import { showPaper } from './overlays';

/** 存進度用：讀過哪些紙條（照讀的順序）、哪些貼在畫面上的哪裡（px） */
export interface NoteSave {
  read: string[];
  pins: { id: string; x: number; y: number }[];
}

interface Note {
  id: string;
  name: string;
  text: string;
}

/** 新貼上去的紙條一張比一張往左下錯開一點，不會整張蓋住上一張 */
const PIN_GAP = 26;
/** 新貼上去的紙條離右邊多遠：讓開畫面右邊的轉向箭頭 */
const PIN_RIGHT = 64;
/** 按住移動超過幾 px 才算拖曳（不然就是點一下放大看） */
const DRAG_START = 5;

/** 紙條按鈕的圖示：一張折角的黃色便條紙 */
const NOTES_ICON = `<svg viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(-6 32 32)">
  <path d="M14 10 H50 V44 L40 54 H14 Z" fill="#f3dc74" stroke="#7a5a1a" stroke-width="2" stroke-linejoin="round"/>
  <path d="M50 44 H40 V54 Z" fill="#c9a63a" stroke="#7a5a1a" stroke-width="2" stroke-linejoin="round"/>
  <path d="M20 22 H44 M20 30 H44 M20 38 H35" stroke="#6b4c1a" stroke-width="2.5" stroke-linecap="round" opacity=".6"/>
</g></svg>`;

/**
 * 讀過的手寫紙條：自動收進包包旁邊的「紙條」（紙條還留在房間裡，不影響謎題），不用自己記紙條上寫什麼。
 * 「紙條」按鈕在第一次讀紙條之後才出現；打開後點一下就貼到畫面上（小小的、可以拖到旁邊），
 * 點貼著的紙條放大看，✕ 拿下來。全部是網頁上的元素，不用重畫 3D 畫面。
 */
export class NoteBook {
  /** 道具欄最右邊的「紙條」按鈕（還沒讀過紙條時藏起來）和它打開的抽屜（由背包接在包包旁邊） */
  readonly button = document.createElement('button');
  readonly panel = document.createElement('div');
  private readonly countEl = document.createElement('span');
  private readonly title = document.createElement('h4');
  private readonly list = document.createElement('div');
  private notes: Note[] = [];
  private readonly pins = new Map<string, HTMLElement>();

  /** onChange：收進新紙條、貼上 / 拿下 / 移動（存進度、抽屜高度變了）；onClose：按了抽屜的 ✕ */
  constructor(private readonly onChange: () => void, onClose: () => void) {
    this.button.className = 'notes-btn';
    this.button.title = '紙條：讀過的紙條都收在這裡';
    this.button.innerHTML = NOTES_ICON;
    this.countEl.className = 'bag-count';
    this.button.append(this.countEl);
    this.button.addEventListener('animationend', () => this.button.classList.remove('bump'));
    this.panel.className = 'bag-panel notes-panel';
    const head = document.createElement('div');
    head.className = 'bag-head';
    const tip = document.createElement('small');
    tip.textContent = '點一下貼到畫面上，再點一下拿下來';
    const close = document.createElement('button');
    close.className = 'bag-close';
    close.textContent = '✕';
    close.title = '關上';
    close.onclick = onClose;
    head.append(this.title, tip, close);
    this.list.className = 'bag-note-list';
    this.panel.append(head, this.list);
    this.draw();
    // 視窗變小（手機轉向）時，貼著的紙條不要跑到畫面外面
    addEventListener('resize', () => this.pins.forEach(el => {
      el.classList.toggle('more', el.scrollHeight > el.clientHeight + 2);
      this.place(el, el.offsetLeft, el.offsetTop);
    }));
  }

  get count(): number {
    return this.notes.length;
  }

  /** 這張紙條已經收進來了（房間裡的那張就不見了） */
  has(id: string): boolean {
    return this.notes.some(n => n.id === id);
  }

  /** 讀了一張紙條：第一次讀就收進包包（回傳 true） */
  collect(id: string, name: string, text: string): boolean {
    const old = this.notes.find(n => n.id === id);
    if (old) {
      old.text = text;
      return false;
    }
    this.notes.push({ id, name, text });
    this.draw();
    // 收進一張新的紙條：紙條按鈕跳一下（第一張的時候按鈕才出現）
    this.button.classList.remove('bump');
    void this.button.offsetWidth;
    this.button.classList.add('bump');
    this.onChange();
    return true;
  }

  isPinned(id: string): boolean {
    return this.pins.has(id);
  }

  /** 貼到畫面上 / 從畫面上拿下來 */
  toggle(id: string) {
    if (this.pins.has(id)) {
      this.pins.get(id)!.remove();
      this.pins.delete(id);
    } else this.pin(id);
    this.draw();
    this.onChange();
  }

  /** 大大的拿起來看（下面有「貼在畫面上 / 拿下來」的按鈕） */
  read(id: string) {
    const note = this.notes.find(n => n.id === id);
    if (note) showPaper(note.text, { pinned: this.isPinned(id), onToggle: () => this.toggle(id) });
  }

  getSave(): NoteSave {
    return {
      read: this.notes.map(n => n.id),
      pins: [...this.pins].map(([id, el]) => ({ id, x: el.offsetLeft, y: el.offsetTop })),
    };
  }

  /** 接著上次的進度玩：lookup 照紙條的代號找名字和內容（謎題裡已經沒有的就略過） */
  restore(save: NoteSave | undefined, lookup: (id: string) => Omit<Note, 'id'> | undefined) {
    if (!save || !Array.isArray(save.read)) return;
    for (const id of save.read) {
      const note = typeof id === 'string' && !this.notes.some(n => n.id === id) ? lookup(id) : undefined;
      if (note) this.notes.push({ id, ...note });
    }
    for (const p of Array.isArray(save.pins) ? save.pins : []) {
      if (p && this.notes.some(n => n.id === p.id) && !this.pins.has(p.id)) this.pin(p.id, Number(p.x) || 0, Number(p.y) || 0);
    }
    this.draw();
  }

  private draw() {
    this.button.hidden = !this.notes.length;
    this.countEl.textContent = this.notes.length ? String(this.notes.length) : '';
    this.title.textContent = `紙條（${this.notes.length}）`;
    this.list.replaceChildren(...this.notes.map(n => {
      const b = document.createElement('button');
      b.className = 'bag-note';
      b.dataset.note = n.id;
      b.textContent = n.name;
      b.title = this.pins.has(n.id) ? '貼在畫面上了，點一下拿下來' : '點一下貼到畫面上';
      b.classList.toggle('pinned', this.pins.has(n.id));
      b.onclick = () => this.toggle(n.id);
      return b;
    }));
  }

  /** 小小的紙條貼在畫面右上角（沒給位置時一張比一張錯開） */
  private pin(id: string, x?: number, y?: number) {
    const note = this.notes.find(n => n.id === id);
    if (!note) return;
    const el = document.createElement('div');
    el.className = 'note-pin';
    el.dataset.note = id;
    el.title = '拖曳移到旁邊，點一下放大看';
    const close = document.createElement('button');
    close.className = 'note-pin-x';
    close.textContent = '✕';
    close.title = '從畫面上拿下來（還在包包裡）';
    close.onpointerdown = e => e.stopPropagation();
    close.onclick = () => this.toggle(id);
    const name = document.createElement('b');
    name.textContent = note.name;
    const text = document.createElement('p');
    text.textContent = note.text;
    const more = document.createElement('small');
    more.className = 'note-pin-more';
    more.textContent = '⋯ 點一下看全部';
    el.append(close, name, text, more);
    document.body.append(el);
    // 字太多、小紙條放不下：下面淡出，提示點一下可以看全部
    el.classList.toggle('more', el.scrollHeight > el.clientHeight + 2);
    const k = this.pins.size;
    this.pins.set(id, el);
    this.place(el, x ?? innerWidth - el.offsetWidth - PIN_RIGHT - k * PIN_GAP, y ?? 84 + k * PIN_GAP);
    this.bindDrag(el, id);
  }

  /** 放到 (x, y)，但整張都要在畫面裡 */
  private place(el: HTMLElement, x: number, y: number) {
    el.style.left = `${Math.max(4, Math.min(x, innerWidth - el.offsetWidth - 4))}px`;
    el.style.top = `${Math.max(4, Math.min(y, innerHeight - el.offsetHeight - 4))}px`;
  }

  /** 按住拖曳移動；沒拖就是點一下：放大看。按下去的那張移到最上面 */
  private bindDrag(el: HTMLElement, id: string) {
    el.addEventListener('pointerdown', down => {
      if (down.button !== 0) return;
      down.preventDefault();
      document.body.append(el);       // 疊在其他貼著的紙條上面
      const left = el.offsetLeft, top = el.offsetTop;
      let dragging = false;
      const move = (e: PointerEvent) => {
        const dx = e.clientX - down.clientX, dy = e.clientY - down.clientY;
        if (!dragging && Math.hypot(dx, dy) < DRAG_START) return;
        dragging = true;
        el.classList.add('dragging');
        this.place(el, left + dx, top + dy);
      };
      const end = (e: PointerEvent) => {
        removeEventListener('pointermove', move);
        removeEventListener('pointerup', end);
        removeEventListener('pointercancel', end);
        el.classList.remove('dragging');
        if (dragging) this.onChange();
        else if (e.type === 'pointerup') this.read(id);
      };
      addEventListener('pointermove', move);
      addEventListener('pointerup', end);
      addEventListener('pointercancel', end);
    });
  }
}
