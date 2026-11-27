import type { ItemDef } from '../core/types';
import { $ } from './dom';
import { itemIcon } from './itemIcons';

/** 道具欄有幾格；放滿後新拿到的東西放進包包 */
export const SLOTS = 6;

/** 道具怎麼放：6 格各放哪個道具（空格 = null），其他的在包包裡（照放進去的順序） */
export interface InventoryLayout {
  slots: (string | null)[];
  bag: string[];
}

/** 拖曳的來源 / 放下的地方：第幾格，或包包 */
type Spot = number | 'bag';

/** 包包的圖示：皮革背包、黃銅扣環 */
const BAG_ICON = `<svg viewBox="0 0 64 64" aria-hidden="true">
  <path d="M23 21 C23 9 41 9 41 21" fill="none" stroke="#3a2412" stroke-width="4" stroke-linecap="round"/>
  <rect x="10" y="20" width="44" height="34" rx="8" fill="#8a5a2b" stroke="#3a2412" stroke-width="2"/>
  <path d="M14 47 H50" stroke="#b07c46" stroke-width="1.5" stroke-dasharray="3 3"/>
  <path d="M10 29 Q32 41 54 29 V25 Q54 20 49 20 H15 Q10 20 10 25 Z" fill="#6e4520" stroke="#3a2412" stroke-width="2" stroke-linejoin="round"/>
  <rect x="28" y="30" width="8" height="9" rx="1.5" fill="#d4a857" stroke="#7a5418" stroke-width="1.5"/>
</svg>`;

/**
 * 畫面底部的道具欄：6 格 + 包包。點一下選取道具，再點物件即可使用；選了一個再點另一個 = 組合。
 * 6 格放滿後新拿到的東西放進包包（包包跳一下）；包包打開後裡面的東西一樣可以點選、組合，
 * 也可以拖到 6 格裡（格子裡原本的東西換進包包）；格子之間可以拖曳換位置，也可以拖回包包。
 * 東西放在哪一格只是畫面上的排列，遊戲進度（背包裡有什麼）在規則引擎裡。
 */
export class InventoryBar {
  private readonly el = $('inventory');
  private layout: InventoryLayout = { slots: Array<string | null>(SLOTS).fill(null), bag: [] };
  private items = new Map<string, ItemDef>();
  private selected: string | null = null;
  private readonly slotEls: HTMLButtonElement[] = [];
  private readonly bagBtn: HTMLButtonElement;
  private readonly bagCount: HTMLElement;
  private readonly bagPanel: HTMLElement;
  private readonly bagTitle: HTMLElement;
  private readonly bagGrid: HTMLElement;
  /** 包包右邊的「紙條」按鈕和抽屜（第一次讀紙條後才出現） */
  private notesBtn?: HTMLElement;
  private notesPanel?: HTMLElement;
  /** 剛拖曳完：這次放開不算「點一下」 */
  private dragged = false;
  /** 上次「可以組合的道具跳一下」是為了選哪個道具跳的（換選別的才再跳，重畫時不會一直跳） */
  private hoppedFor: string | null = null;

  /**
   * onSelect：點了某個道具；emblemOf：零件組合後會變成什麼（畫在拼圖中間的圓窗裡，見 core/items.ts 的 partEmblem）；
   * onLayout：玩家拖曳換了位置（存進度用）；canCombine：這兩個道具現在組合得起來嗎（選了道具時，組得起來的跳一下、亮起來）；
   * world：把道具拖出道具欄、放在房間裡的東西上 = 用在那個東西上（over：拖到那裡時有沒有東西可以用，拖曳的圖示會亮起來；
   * use：放下了，回傳 false 表示那裡沒有東西）；onCombine：拖到組得起來的道具上放下 = 組合
   */
  constructor(
    private readonly onSelect: (itemId: string) => void,
    private readonly emblemOf: (itemId: string) => ItemDef['icon'] | undefined = () => undefined,
    private readonly onLayout: () => void = () => {},
    private readonly canCombine: (a: string, b: string) => boolean = () => false,
    private readonly world: { over: (x: number, y: number) => boolean; use: (itemId: string, x: number, y: number) => boolean } = { over: () => false, use: () => false },
    private readonly onCombine: (a: string, b: string) => void = () => {},
  ) {
    for (let i = 0; i < SLOTS; i++) {
      const slot = document.createElement('button');
      slot.className = 'slot';
      slot.dataset.slot = String(i);
      slot.onclick = () => {
        const id = this.layout.slots[i];
        if (id && !this.dragged) this.onSelect(id);
      };
      this.bindDrag(slot, () => {
        const id = this.layout.slots[i];
        return id ? { id, from: i } : null;
      });
      // 格子一直是同一個元素：「剛拿到亮一下」「可以組合跳一下」播完要拿掉，下次才會再播
      slot.addEventListener('animationend', () => slot.classList.remove('got', 'hop'));
      this.slotEls.push(slot);
    }

    this.bagBtn = document.createElement('button');
    this.bagBtn.className = 'bag-btn';
    this.bagBtn.title = '包包：道具欄放滿後，新拿到的東西會放在這裡';
    this.bagBtn.innerHTML = BAG_ICON;
    this.bagCount = document.createElement('span');
    this.bagCount.className = 'bag-count';
    this.bagBtn.append(this.bagCount);
    this.bagBtn.onclick = () => { if (!this.dragged) this.toggleBag(); };
    this.bagBtn.addEventListener('animationend', () => this.bagBtn.classList.remove('bump'));

    this.bagPanel = document.createElement('div');
    this.bagPanel.className = 'bag-panel';
    this.bagTitle = document.createElement('h4');
    const close = document.createElement('button');
    close.className = 'bag-close';
    close.textContent = '✕';
    close.title = '關上包包';
    close.onclick = () => this.toggleBag(false);
    const tip = document.createElement('small');
    tip.textContent = '點選・組合・拖到道具欄';
    const head = document.createElement('div');
    head.className = 'bag-head';
    head.append(this.bagTitle, tip, close);
    this.bagGrid = document.createElement('div');
    this.bagGrid.className = 'bag-grid';
    this.bagPanel.append(head, this.bagGrid);

    this.el.replaceChildren(...this.slotEls, this.bagBtn, this.bagPanel);
    this.draw();
  }

  /** 打開 / 關上包包（不給就是切換） */
  toggleBag(open = !this.bagPanel.classList.contains('open')) {
    if (open) this.toggleNotes(false);
    this.bagPanel.classList.toggle('open', open);
    this.bagBtn.classList.toggle('open', open);
    this.draw();      // 包包按鈕「裡面有組得起來的東西」的光只在關著時亮；draw 最後也會調整提示文字的位置
  }

  /** 包包右邊的「紙條」按鈕和它打開的抽屜（見 noteBook.ts）；抽屜和包包一次只開一個 */
  attachNotes(button: HTMLElement, panel: HTMLElement) {
    this.notesBtn = button;
    this.notesPanel = panel;
    button.onclick = () => this.toggleNotes();
    this.el.append(button, panel);
    this.liftOthers();
  }

  /** 打開 / 關上紙條的抽屜（不給就是切換） */
  toggleNotes(open = !this.notesPanel?.classList.contains('open')) {
    if (!this.notesPanel || !this.notesBtn) return;
    if (open && this.bagPanel.classList.contains('open')) this.toggleBag(false);
    this.notesPanel.classList.toggle('open', open);
    this.notesBtn.classList.toggle('open', open);
    this.liftOthers();
  }

  relayout() {
    this.liftOthers();
  }

  /** 包包打開時，底部的提示文字往上移到包包上面（不然會被蓋住），移多少照包包的高度 */
  private liftOthers() {
    // 包包或紙條的抽屜開著時都要往上移
    const panel = [this.bagPanel, this.notesPanel].find(p => p?.classList.contains('open'));
    document.body.classList.toggle('bag-open', !!panel);
    document.documentElement.style.setProperty('--bag-lift', `${panel ? panel.offsetHeight + 8 : 0}px`);
  }

  /** 現在的排列（存進度用） */
  getLayout(): InventoryLayout {
    return { slots: [...this.layout.slots], bag: [...this.layout.bag] };
  }

  /** 接著上次的進度玩：照存的排列放（之後 render 時，已經不在背包裡的會清掉、多出來的照常放） */
  setLayout(layout: InventoryLayout | undefined) {
    if (!layout || !Array.isArray(layout.slots) || !Array.isArray(layout.bag)) return;
    const slots = Array.from({ length: SLOTS }, (_, i) => (typeof layout.slots[i] === 'string' ? layout.slots[i] : null));
    this.layout = { slots, bag: layout.bag.filter(id => typeof id === 'string' && !slots.includes(id)) };
  }

  /**
   * 照背包裡的道具更新畫面：用掉的拿掉（格子空出來），新拿到的放進第一個空格，沒有空格就放進包包。
   * from = 新拿到的東西從畫面哪裡飛過來（點的地方）；null = 不播動畫（例如接著上次的進度玩）
   */
  render(items: ItemDef[], selected: string | null, from: { x: number; y: number } | null = null) {
    this.items = new Map(items.map(i => [i.id, i]));
    this.selected = selected;
    const L = this.layout;
    L.slots = L.slots.map(id => (id && this.items.has(id) ? id : null));
    L.bag = L.bag.filter(id => this.items.has(id));
    const landed: { id: string; at: Spot }[] = [];
    for (const { id } of items) {
      if (L.slots.includes(id) || L.bag.includes(id)) continue;
      const free = L.slots.indexOf(null);
      if (free >= 0) L.slots[free] = id;
      else L.bag.push(id);
      landed.push({ id, at: free >= 0 ? free : 'bag' });
    }
    this.draw();
    if (!from) return;
    for (const { id, at } of landed) this.flyIn(id, at, from);
  }

  private icon(id: string): string {
    const item = this.items.get(id);
    return item ? itemIcon(item.icon, item.icon === 'part' ? this.emblemOf(id) : undefined) : '';
  }

  /** 選了道具時，可以和它組合的道具（沒選就是空的） */
  combinable(): Set<string> {
    const sel = this.selected;
    return new Set(sel ? [...this.items.keys()].filter(id => this.canCombine(sel, id)) : []);
  }

  private draw() {
    const L = this.layout;
    const combo = this.combinable();
    // 剛換選了一個道具：組得起來的跳一下（之後只亮著，不一直跳）
    const hop = this.selected !== this.hoppedFor && combo.size > 0;
    this.hoppedFor = this.selected;
    const mark = (el: HTMLElement, id: string | null | undefined) => {
      const can = !!id && combo.has(id);
      el.classList.toggle('combinable', can);
      if (can && hop) {
        el.classList.remove('hop');
        void el.offsetWidth;      // 重新開始動畫
        el.classList.add('hop');
      }
    };
    this.slotEls.forEach((slot, i) => {
      const id = L.slots[i];
      const item = id ? this.items.get(id) : undefined;
      slot.innerHTML = item ? this.icon(item.id) : '';
      slot.title = item ? `${item.name}：${item.description}` : '';
      slot.disabled = !item;
      slot.classList.toggle('selected', !!item && item.id === this.selected);
      mark(slot, item?.id);
    });
    this.bagCount.textContent = L.bag.length ? String(L.bag.length) : '';
    // 選了包包裡的東西、包包又關著：包包亮著，看得出選了什麼
    this.bagBtn.classList.toggle('selected', !!this.selected && L.bag.includes(this.selected));
    // 包包關著、裡面有組得起來的東西：包包亮起來（剛選時跳一下），提醒玩家打開來找
    const inBag = !this.bagPanel.classList.contains('open') && L.bag.some(id => combo.has(id));
    this.bagBtn.classList.toggle('combinable', inBag);
    if (inBag && hop) this.bump();
    this.bagTitle.textContent = `包包（${L.bag.length}）`;
    const cells = L.bag.map(id => {
      const item = this.items.get(id)!;
      const cell = document.createElement('button');
      cell.className = 'bag-slot';
      cell.dataset.item = id;
      cell.innerHTML = this.icon(id);
      cell.title = `${item.name}：${item.description}`;
      cell.classList.toggle('selected', id === this.selected);
      mark(cell, id);
      cell.onclick = () => { if (!this.dragged) this.onSelect(id); };
      this.bindDrag(cell, () => ({ id, from: 'bag' }));
      return cell;
    });
    if (!cells.length) {
      const empty = document.createElement('p');
      empty.className = 'bag-empty';
      empty.textContent = '包包是空的。道具欄 6 格放滿後，新拿到的東西會放進來；也可以把格子裡的東西拖進來。';
      cells.push(empty as unknown as HTMLButtonElement);
    }
    this.bagGrid.replaceChildren(...cells);
    this.liftOthers();      // 東西多了一排、少了一排，包包的高度會變
  }

  /** 包包跳一下（有東西放進去時） */
  private bump() {
    this.bagBtn.classList.remove('bump');
    void this.bagBtn.offsetWidth;      // 重新開始動畫
    this.bagBtn.classList.add('bump');
  }

  // ---------- 拖曳 ----------

  /** 按住拖曳：移動超過一點點才算拖曳（不然就是點一下）；放開時看放在哪一格或包包上 */
  private bindDrag(el: HTMLElement, source: () => { id: string; from: Spot } | null) {
    el.addEventListener('pointerdown', down => {
      if (down.button !== 0) return;
      const src = source();
      if (!src) return;
      let ghost: HTMLElement | null = null;
      let over: HTMLElement | null = null;
      const highlight = (target: HTMLElement | null) => {
        if (target === over) return;
        over?.classList.remove('drop-over');
        over = target;
        over?.classList.add('drop-over');
      };
      const move = (e: PointerEvent) => {
        if (!ghost) {
          if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 6) return;
          ghost = document.createElement('div');
          ghost.className = 'inv-drag';
          ghost.innerHTML = this.icon(src.id);
          document.body.append(ghost);
          el.classList.add('drag-source');
        }
        ghost.style.left = `${e.clientX}px`;
        ghost.style.top = `${e.clientY}px`;
        const target = this.dropElement(e.clientX, e.clientY);
        highlight(target);
        // 拖到組得起來的道具上、或房間裡可以用的東西上：拖曳的圖示亮起青綠色的光
        const other = target && this.itemAt(target);
        ghost.classList.toggle('can-use', target ? !!other && other !== src.id && this.canCombine(src.id, other) : this.world.over(e.clientX, e.clientY));
      };
      const end = (e: PointerEvent) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', end);
        window.removeEventListener('pointercancel', end);
        if (!ghost) return;
        ghost.remove();
        highlight(null);
        el.classList.remove('drag-source');
        this.dragged = true;
        setTimeout(() => { this.dragged = false; });
        if (e.type !== 'pointerup') return;
        const target = this.dropElement(e.clientX, e.clientY);
        const other = target && this.itemAt(target);
        if (other && other !== src.id && this.canCombine(src.id, other)) this.onCombine(src.id, other);
        else if (!target && this.overInventory(e.clientX, e.clientY)) return;
        else if (!target) this.world.use(src.id, e.clientX, e.clientY);
        else this.drop(src, this.dropSpot(e.clientX, e.clientY));
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', end);
    });
  }

  /** 滑鼠下面可以放東西的地方：某一格、包包裡的某個道具、包包按鈕或打開的包包 */
  private dropElement(x: number, y: number): HTMLElement | null {
    const at = document.elementFromPoint(x, y);
    return (at?.closest('#inventory .slot, #inventory .bag-slot, #inventory .bag-btn, #inventory .bag-panel.open:not(.notes-panel)') as HTMLElement | null) ?? null;
  }

  /** 這個地方放著哪個道具（格子、包包裡的道具）；包包按鈕、空格子是 null */
  private itemAt(el: HTMLElement): string | null {
    if (el.dataset.item) return el.dataset.item;
    return el.dataset.slot !== undefined ? this.layout.slots[Number(el.dataset.slot)] ?? null : null;
  }

  /** 放在道具欄、紙條按鈕這些介面上（不是房間）：放下了也不算用在房間裡的東西 */
  private overInventory(x: number, y: number): boolean {
    return !!document.elementFromPoint(x, y)?.closest('#inventory, .bag-panel, button');
  }

  private dropSpot(x: number, y: number): Spot | null {
    const el = this.dropElement(x, y);
    if (!el) return null;
    return el.dataset.slot !== undefined ? Number(el.dataset.slot) : 'bag';     // 包包裡的道具上 = 放回包包
  }

  /** 放下：放進某一格（原本在那裡的東西換到拖過來的地方），或放回包包 */
  private drop(src: { id: string; from: Spot }, to: Spot | null) {
    const L = this.layout;
    if (to === null || to === src.from) return;
    if (to === 'bag') {
      L.slots[src.from as number] = null;
      L.bag.push(src.id);
      this.bump();
    } else {
      const there = L.slots[to];
      L.slots[to] = src.id;
      if (src.from === 'bag') {
        const i = L.bag.indexOf(src.id);
        if (there) L.bag.splice(i, 1, there);
        else L.bag.splice(i, 1);
      } else {
        L.slots[src.from] = there;
      }
    }
    this.draw();
    this.onLayout();
  }

  // ---------- 動畫 ----------

  /** 新拿到的道具：圖示從 from（點的地方）劃一道弧線飛進那一格（或包包），到了之後亮一下（包包跳一下） */
  private flyIn(id: string, at: Spot, from: { x: number; y: number }) {
    const target = at === 'bag' ? this.bagBtn : this.slotEls[at];
    const r = target.getBoundingClientRect();
    const ghost = document.createElement('div');
    ghost.className = 'inv-fly';
    ghost.innerHTML = this.icon(id);
    Object.assign(ghost.style, { left: `${from.x - r.width / 2}px`, top: `${from.y - r.height / 2}px`, width: `${r.width}px`, height: `${r.height}px`, padding: getComputedStyle(target).padding });
    document.body.append(ghost);
    if (at !== 'bag') target.classList.add('incoming');
    const dx = r.left - (from.x - r.width / 2), dy = r.top - (from.y - r.height / 2);
    const land = () => {
      ghost.remove();
      if (at === 'bag') { this.bump(); return; }
      target.classList.remove('incoming');
      target.classList.add('got');
    };
    const anim = ghost.animate([
      { transform: 'translate(0, 0) scale(1.4)', opacity: 0 },
      { transform: `translate(${dx * 0.35}px, ${dy * 0.35 - 90}px) scale(1.25)`, opacity: 1, offset: 0.35 },
      { transform: `translate(${dx}px, ${dy}px) scale(${at === 'bag' ? 0.5 : 1})`, opacity: 1 },
    ], { duration: 650, easing: 'ease-in-out' });
    anim.onfinish = land;
    anim.oncancel = land;
  }
}
