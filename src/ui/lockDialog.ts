import { COLORS, DIRECTIONS, drumLayout } from '../core/locks';
import type { LockDef } from '../core/types';
import { ClockPad } from './clockPad';
import { DialPad } from './dialPad';
import { $ } from './dom';
import { PatternPad } from './patternPad';
import { sound } from './sound';

const FACE = 44;                                    // 每個字面的高度（px），需與 CSS .face 一致

const TIPS: Record<LockDef['type'], string> = {
  number: '上下拖曳或滾動轉盤，也可以直接用鍵盤輸入數字',
  date: '轉到正確的日期，也可以直接用鍵盤輸入數字',
  letters: '上下拖曳或滾動轉盤，也可以直接用鍵盤輸入字母',
  text: '輸入答案後按確定（不分大小寫）',
  colors: '上下拖曳或滾動轉盤，轉到正確的顏色',
  symbols: '上下拖曳或滾動轉盤，轉到正確的符號',
  directions: '依序按方向鍵（也可以用鍵盤的 ↑ ↓ ← →），按錯可以按 ⌫ 退一格',
  pattern: '按住一個點，拖過其他點連成圖案，放開就會檢查',
  sequence: '',   // 按鈕順序鎖不開視窗，玩家直接按房間裡的按鈕
  dial: '像真的保險箱：轉到第一個數字後倒轉方向，數字就會記下來；依序轉完，最後一個數字對準後按確定',
  clock: '拖曳指針轉到正確的時間（轉分針時時針也會跟著走），也可以按下面的按鈕或鍵盤 ← → ↑ ↓，對好後按確定',
};

const DIR_KEYS: Record<string, string> = { ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R' };

/** 一個轉盤：可以轉到的字、目前轉了幾格（可以超過一圈，讓動畫永遠往同方向轉） */
interface Drum {
  faces: string[];
  steps: number;
  el: HTMLElement;
  slot: HTMLElement;
  radius: number;
  stepDeg: number;
}

/**
 * 密碼鎖視窗：數字、日期、字母、顏色、符號都是可以轉動的 3D 圓柱轉盤（拖曳、滾輪、▲▼、鍵盤），
 * 文字密碼是輸入框，方向鎖是上下左右四個按鈕。submit 回傳 true 表示答對。
 */
export class LockDialog {
  private readonly el = $('lockDialog');
  private readonly drumsEl = this.el.querySelector<HTMLElement>('.drums')!;
  private readonly titleEl = this.el.querySelector<HTMLElement>('.lock-title')!;
  private readonly msgEl = this.el.querySelector<HTMLElement>('.msg')!;
  private readonly tipEl = this.el.querySelector<HTMLElement>('.tip')!;
  private readonly textInput: HTMLInputElement;
  /** 方向鎖：已經按了哪些方向、要按幾下 */
  private readonly seqEl: HTMLElement;
  private readonly seqSlots: HTMLElement;
  private seq: string[] = [];
  private seqLength = 0;
  private readonly pattern = new PatternPad(() => this.confirm());
  private readonly dial = new DialPad(() => { if (!this.solving) this.msgEl.textContent = ''; });
  private readonly clock = new ClockPad(() => { if (!this.solving) this.msgEl.textContent = ''; }, () => { if (this.adjusting) this.confirm(); });
  /** 正在轉房間裡的時鐘：指針停好就檢查，轉錯不說錯、不用按確定 */
  private adjusting = false;
  private lock: LockDef | null = null;
  private submit: ((input: string) => boolean) | null = null;
  private drums: Drum[] = [];
  private cursor = 0;
  private solving = false;

  constructor() {
    this.textInput = document.createElement('input');
    this.textInput.className = 'lock-text';
    this.textInput.type = 'text';
    this.textInput.autocomplete = 'off';
    this.textInput.spellcheck = false;
    this.drumsEl.after(this.textInput);

    this.seqEl = document.createElement('div');
    this.seqEl.className = 'lock-seq';
    this.seqSlots = document.createElement('div');
    this.seqSlots.className = 'seq-slots';
    const pad = document.createElement('div');
    pad.className = 'seq-pad';
    for (const [code, cls] of [['U', 'up'], ['L', 'left'], ['R', 'right'], ['D', 'down'], ['', 'back']] as const) {
      const b = document.createElement('button');
      b.className = `seq-btn ${cls}`;
      b.textContent = code ? DIRECTIONS[code] : '⌫';
      b.onclick = () => (code ? this.pushDir(code) : this.popDir());
      pad.append(b);
    }
    this.seqEl.append(this.seqSlots, pad);
    this.textInput.after(this.seqEl);
    this.seqEl.after(this.pattern.el, this.dial.el, this.clock.el);

    this.el.querySelector<HTMLButtonElement>('.ok')!.onclick = () => this.confirm();
    this.el.querySelector<HTMLButtonElement>('.cancel')!.onclick = () => this.close();
    this.el.addEventListener('pointerdown', e => { if (e.target === this.el) this.close(); });
    this.el.addEventListener('animationend', () => this.el.classList.remove('shake'));
    addEventListener('keydown', e => this.onKey(e));
  }

  get isOpen(): boolean {
    return this.lock !== null;
  }

  open(lock: LockDef, title: string, submit: (input: string) => boolean) {
    this.lock = lock;
    this.submit = submit;
    this.cursor = 0;
    this.solving = false;
    this.titleEl.textContent = title;
    this.adjusting = false;
    this.el.classList.remove('adjust-mode', 'view-mode');
    this.el.querySelector<HTMLButtonElement>('.cancel')!.textContent = '取消';
    this.msgEl.textContent = '';
    this.tipEl.textContent = TIPS[lock.type];
    this.el.classList.remove('unlocked', 'shake');
    const layout = drumLayout(lock);
    this.el.classList.toggle('text-mode', lock.type === 'text');
    this.el.classList.toggle('seq-mode', lock.type === 'directions');
    this.el.classList.toggle('color-mode', lock.type === 'colors');
    this.el.classList.toggle('pattern-mode', lock.type === 'pattern');
    this.el.classList.toggle('dial-mode', lock.type === 'dial');
    this.el.classList.toggle('clock-mode', lock.type === 'clock');
    if (lock.type === 'pattern' || lock.type === 'dial' || lock.type === 'clock') {
      this.drums = [];
      this.drumsEl.replaceChildren();
      if (lock.type === 'pattern') this.pattern.reset();
      else if (lock.type === 'clock') this.clock.reset();
      else this.dial.setup(lock.ticks, lock.count);
    } else if (layout) this.build(layout);
    else if (lock.type === 'directions') {
      this.drums = [];
      this.drumsEl.replaceChildren();
      this.seqLength = lock.length;
      this.seq = [];
      this.renderSeq();
    } else {
      this.drums = [];
      this.drumsEl.replaceChildren();
      this.textInput.value = '';
      this.textInput.placeholder = lock.type === 'text' ? lock.placeholder || '輸入答案' : '';
    }
    this.el.classList.add('show');
    if (lock.type === 'text') setTimeout(() => this.textInput.focus(), 50);
  }

  /**
   * 房間裡的時鐘（不是鎖）：玩家直接轉指針，從 start 開始；每次指針停好就呼叫 onChange（記下時間、更新房間裡的時鐘），
   * 回傳 true（轉到正確時間）就關掉視窗。轉錯不會說錯，也不用按確定。
   */
  openClock(title: string, start: string, onChange: (time: string) => boolean) {
    this.open({ type: 'clock', answer: '' }, title, onChange);
    this.adjusting = true;
    this.el.classList.add('adjust-mode');
    this.el.querySelector<HTMLButtonElement>('.cancel')!.textContent = '關閉';
    this.tipEl.textContent = '拖曳指針調整時間（轉分針時時針也會跟著走），也可以用下面的按鈕或鍵盤 ← → ↑ ↓';
    this.clock.reset(start);
  }

  /** 只能看的時鐘：放大看清楚指針指著幾點，不能轉（沒有按鈕、拖不動，按關閉或 Esc 放回去） */
  viewClock(title: string, time: string) {
    this.openClock(title, time, () => false);
    this.el.classList.add('view-mode');
    this.clock.locked = true;
    this.tipEl.textContent = '這個時鐘只能看，不能轉';
  }

  close() {
    this.lock = null;
    this.submit = null;
    this.textInput.blur();
    this.el.classList.remove('show');
  }

  // ---------- 方向鎖 ----------

  private pushDir(code: string) {
    if (this.solving || this.seq.length >= this.seqLength) return;
    this.seq.push(code);
    this.msgEl.textContent = '';
    sound.tick();
    this.renderSeq();
  }

  private popDir() {
    if (this.solving || !this.seq.length) return;
    this.seq.pop();
    sound.tick();
    this.renderSeq();
  }

  private renderSeq() {
    this.seqSlots.replaceChildren(...Array.from({ length: this.seqLength }, (_, i) => {
      const slot = document.createElement('span');
      slot.className = `seq-slot${i < this.seq.length ? ' filled' : ''}${i === this.seq.length ? ' next' : ''}`;
      slot.textContent = this.seq[i] ? DIRECTIONS[this.seq[i]] : '';
      return slot;
    }));
  }

  // ---------- 轉盤 ----------

  private value(d: Drum): string {
    const n = d.faces.length;
    return d.faces[((d.steps % n) + n) % n];
  }

  private build(layout: NonNullable<ReturnType<typeof drumLayout>>) {
    this.drums = layout.faces.map(faces => this.makeDrum(faces));
    this.drums.forEach((d, i) => this.bindDrum(d, i));
    if (!layout.groups.length) {
      this.drumsEl.replaceChildren(...this.drums.map(d => d.slot));
    } else {
      // 日期：每一段（年 / 月 / 日）放在一起，下面標示
      let i = 0;
      this.drumsEl.replaceChildren(...layout.groups.flatMap((g, k) => {
        const row = document.createElement('div');
        row.className = 'drum-group-row';
        row.append(...this.drums.slice(i, i + g.size).map(d => d.slot));
        i += g.size;
        const label = document.createElement('small');
        label.className = 'drum-group-label';
        label.textContent = g.label;
        const group = document.createElement('div');
        group.className = 'drum-group';
        group.append(row, label);
        if (k === 0) return [group];
        const sep = document.createElement('span');
        sep.className = 'drum-sep';
        sep.textContent = '/';
        return [sep, group];
      }));
    }
    this.drums.forEach(d => this.setRotation(d, d.steps, false));
    this.highlight();
  }

  private makeDrum(faces: string[]): Drum {
    const n = faces.length;
    const radius = FACE / (2 * Math.tan(Math.PI / n));   // n 面圓柱的半徑
    const stepDeg = 360 / n;
    const slot = document.createElement('div');
    slot.className = 'drum-slot';
    const win = document.createElement('div');
    win.className = 'drum-window';
    const el = document.createElement('div');
    el.className = 'drum';
    faces.forEach((f, k) => {
      const face = document.createElement('div');
      face.className = 'face';
      // 顏色轉盤：字面是色塊，不寫字
      const color = this.lock?.type === 'colors' ? COLORS.find(c => c.code === f) : undefined;
      if (color) {
        face.classList.add('swatch');
        face.style.setProperty('--swatch', color.hex);
        face.title = color.name;
      } else face.textContent = f;
      face.style.transform = `rotateX(${k * stepDeg}deg) translateZ(${radius}px)`;
      el.append(face);
    });
    const shade = document.createElement('div');
    shade.className = 'drum-shade';
    win.append(el, shade);
    const up = document.createElement('button');
    up.className = 'nudge';
    up.textContent = '▲';
    const down = document.createElement('button');
    down.className = 'nudge';
    down.textContent = '▼';
    slot.append(up, win, down);
    return { faces, steps: 0, el, slot, radius, stepDeg };
  }

  private bindDrum(d: Drum, i: number) {
    const [up, win, down] = d.slot.children as unknown as [HTMLButtonElement, HTMLElement, HTMLButtonElement];
    up.onclick = () => this.turn(i, -1);
    down.onclick = () => this.turn(i, 1);
    win.addEventListener('wheel', e => { e.preventDefault(); this.turn(i, Math.sign(e.deltaY)); }, { passive: false });
    this.bindDrag(win, i);
  }

  private setRotation(d: Drum, steps: number, animate: boolean) {
    d.el.style.transition = animate ? '' : 'none';
    d.el.style.transform = `translateZ(${-d.radius}px) rotateX(${-steps * d.stepDeg}deg)`;
  }

  private turn(i: number, delta: number) {
    if (this.solving || delta === 0) return;
    const d = this.drums[i];
    d.steps += delta;
    this.cursor = i;
    this.setRotation(d, d.steps, true);
    this.highlight();
    sound.tick();
  }

  /** 上下拖曳轉動，放開後吸附到最近的字 */
  private bindDrag(win: HTMLElement, i: number) {
    let startY = 0, startStep = 0, lastTick = 0, dragging = false;
    const d = () => this.drums[i];
    win.addEventListener('pointerdown', e => {
      if (this.solving) return;
      dragging = true;
      startY = e.clientY;
      startStep = lastTick = d().steps;
      this.cursor = i;
      this.highlight();
      win.setPointerCapture(e.pointerId);
    });
    win.addEventListener('pointermove', e => {
      if (!dragging) return;
      const live = startStep + (e.clientY - startY) / FACE;
      this.setRotation(d(), live, false);
      const nearest = Math.round(live);
      if (nearest !== lastTick) { lastTick = nearest; sound.tick(); }
    });
    const end = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      d().steps = Math.round(startStep + (e.clientY - startY) / FACE);
      this.setRotation(d(), d().steps, true);
    };
    win.addEventListener('pointerup', end);
    win.addEventListener('pointercancel', end);
  }

  private highlight() {
    this.drums.forEach((d, i) => d.slot.classList.toggle('active', i === this.cursor));
  }

  /** 鍵盤輸入一個字：以最短距離把目前這格轉到那個字，然後換下一格 */
  private typeChar(ch: string): boolean {
    const d = this.drums[this.cursor];
    const target = d?.faces.indexOf(ch.toUpperCase()) ?? -1;
    if (target < 0) return false;
    const n = d.faces.length;
    let diff = (target - d.faces.indexOf(this.value(d)) + n) % n;
    if (diff > n / 2) diff -= n;
    const i = this.cursor;
    if (diff) this.turn(i, diff); else sound.tick();
    this.cursor = (i + 1) % this.drums.length;
    return true;
  }

  // ---------- 送出 ----------

  private confirm() {
    if (!this.lock || !this.submit || this.solving) return;
    if (this.lock.type === 'dial' && !this.dial.full) {
      this.msgEl.textContent = '數字還沒轉完：轉到一個數字後要倒轉方向才會記下來';
      return;
    }
    const input = this.lock.type === 'directions' ? this.seq.join('')
      : this.lock.type === 'pattern' ? this.pattern.value
      : this.lock.type === 'dial' ? this.dial.value()
      : this.lock.type === 'clock' ? this.clock.value()
      : this.drums.length ? this.drums.map(d => this.value(d)).join('') : this.textInput.value;
    if (this.submit(input)) {
      this.solving = true;
      this.msgEl.textContent = this.adjusting ? '時間對了！' : '喀噠——解開了！';
      this.el.classList.add('unlocked');
      if (this.lock.type === 'pattern') this.pattern.show(true);
      if (this.lock.type === 'dial') this.dial.show(true);
      if (this.lock.type === 'clock') this.clock.show(true);
      sound.unlock();
      setTimeout(() => this.close(), 1100);
    } else if (!this.adjusting) {
      this.msgEl.textContent = this.lock.wrongMessage ?? '密碼錯誤';
      this.el.classList.remove('shake');
      void this.el.offsetWidth;          // 重新觸發搖晃動畫
      this.el.classList.add('shake');
      sound.wrong();
      // 方向鎖、手勢、轉盤答錯就重來
      if (this.lock.type === 'directions') { this.seq = []; this.renderSeq(); }
      if (this.lock.type === 'pattern') this.pattern.show(false);
      if (this.lock.type === 'dial') this.dial.show(false);
    }
  }

  private onKey(e: KeyboardEvent) {
    if (!this.lock || this.solving) return;
    if (this.lock.type === 'pattern') {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      this.close();
      return;
    }
    if (this.lock.type === 'dial' || this.lock.type === 'clock') {
      if (e.key === 'Enter') this.confirm();
      else if (e.key === 'Escape') this.close();
      else if (!(this.lock.type === 'dial' ? this.dial.onKey(e) : this.clock.onKey(e))) return;
      e.preventDefault();
      return;
    }
    if (this.lock.type === 'directions') {
      if (DIR_KEYS[e.key]) this.pushDir(DIR_KEYS[e.key]);
      else if (e.key === 'Backspace') this.popDir();
      else if (e.key === 'Enter') this.confirm();
      else if (e.key === 'Escape') this.close();
      else return;
      e.preventDefault();
      return;
    }
    if (!this.drums.length) {
      // 文字密碼：輸入框自己處理打字，這裡只管 Enter / Esc
      if (e.key === 'Enter') this.confirm();
      else if (e.key === 'Escape') this.close();
      else return;
      e.preventDefault();
      return;
    }
    const n = this.drums.length;
    if (e.key.length === 1 && this.typeChar(e.key)) { /* 已處理 */ }
    else if (e.key === 'Backspace' || e.key === 'ArrowLeft') this.cursor = (this.cursor - 1 + n) % n;
    else if (e.key === 'ArrowRight') this.cursor = (this.cursor + 1) % n;
    else if (e.key === 'ArrowUp') this.turn(this.cursor, -1);
    else if (e.key === 'ArrowDown') this.turn(this.cursor, 1);
    else if (e.key === 'Enter') this.confirm();
    else if (e.key === 'Escape') this.close();
    else return;
    e.preventDefault();
    this.highlight();
  }
}
