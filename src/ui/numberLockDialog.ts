import type { NumberLock } from '../core/types';
import { $ } from './dom';
import { sound } from './sound';

const FACE = 44;                                    // 每個數字面的高度（px），需與 CSS .face 一致
const RADIUS = FACE / (2 * Math.tan(Math.PI / 10)); // 10 面圓柱的半徑
const STEP_DEG = 36;

/**
 * 數字密碼鎖：每一位是一個可以轉動的 3D 圓柱轉盤。
 * 可上下拖曳、滾動滑鼠滾輪、點 ▲▼，或直接用鍵盤輸入數字。
 * submit 回傳 true 表示密碼正確。
 */
export class NumberLockDialog {
  private readonly el = $('lockDialog');
  private readonly drumsEl = this.el.querySelector<HTMLElement>('.drums')!;
  private readonly titleEl = this.el.querySelector<HTMLElement>('.lock-title')!;
  private readonly msgEl = this.el.querySelector<HTMLElement>('.msg')!;
  private lock: NumberLock | null = null;
  private submit: ((input: string) => boolean) | null = null;
  /** 每個轉盤轉了幾格（可以超過 9 或小於 0，讓動畫永遠往同方向轉） */
  private steps: number[] = [];
  private drums: HTMLElement[] = [];
  private slots: HTMLElement[] = [];
  private cursor = 0;
  private solving = false;

  constructor() {
    this.el.querySelector<HTMLButtonElement>('.ok')!.onclick = () => this.confirm();
    this.el.querySelector<HTMLButtonElement>('.cancel')!.onclick = () => this.close();
    this.el.addEventListener('pointerdown', e => { if (e.target === this.el) this.close(); });
    this.el.addEventListener('animationend', () => this.el.classList.remove('shake'));
    addEventListener('keydown', e => this.onKey(e));
  }

  get isOpen(): boolean {
    return this.lock !== null;
  }

  open(lock: NumberLock, title: string, submit: (input: string) => boolean) {
    this.lock = lock;
    this.submit = submit;
    this.steps = new Array(lock.digits).fill(0);
    this.cursor = 0;
    this.solving = false;
    this.titleEl.textContent = title;
    this.msgEl.textContent = '';
    this.el.classList.remove('unlocked', 'shake');
    this.build();
    this.el.classList.add('show');
  }

  close() {
    this.lock = null;
    this.submit = null;
    this.el.classList.remove('show');
  }

  // ---------- 轉盤 ----------

  private value(i: number): number {
    return ((this.steps[i] % 10) + 10) % 10;
  }

  private build() {
    this.drums = [];
    this.slots = [];
    this.drumsEl.replaceChildren(...this.steps.map((_, i) => {
      const slot = document.createElement('div');
      slot.className = 'drum-slot';

      const win = document.createElement('div');
      win.className = 'drum-window';
      const drum = document.createElement('div');
      drum.className = 'drum';
      for (let d = 0; d < 10; d++) {
        const face = document.createElement('div');
        face.className = 'face';
        face.textContent = String(d);
        face.style.transform = `rotateX(${d * STEP_DEG}deg) translateZ(${RADIUS}px)`;
        drum.append(face);
      }
      const shade = document.createElement('div');
      shade.className = 'drum-shade';
      win.append(drum, shade);
      this.bindDrag(win, i);
      win.addEventListener('wheel', e => { e.preventDefault(); this.turn(i, Math.sign(e.deltaY)); }, { passive: false });

      const up = document.createElement('button');
      up.className = 'nudge';
      up.textContent = '▲';
      up.onclick = () => this.turn(i, -1);
      const down = document.createElement('button');
      down.className = 'nudge';
      down.textContent = '▼';
      down.onclick = () => this.turn(i, 1);

      slot.append(up, win, down);
      this.drums.push(drum);
      this.slots.push(slot);
      return slot;
    }));
    this.steps.forEach((s, i) => this.setRotation(i, s, false));
    this.highlight();
  }

  private setRotation(i: number, steps: number, animate: boolean) {
    const drum = this.drums[i];
    drum.style.transition = animate ? '' : 'none';
    drum.style.transform = `translateZ(${-RADIUS}px) rotateX(${-steps * STEP_DEG}deg)`;
  }

  private turn(i: number, delta: number) {
    if (this.solving || delta === 0) return;
    this.steps[i] += delta;
    this.cursor = i;
    this.setRotation(i, this.steps[i], true);
    this.highlight();
    sound.tick();
  }

  /** 上下拖曳轉動，放開後吸附到最近的數字 */
  private bindDrag(win: HTMLElement, i: number) {
    let startY = 0, startStep = 0, lastTick = 0, dragging = false;
    win.addEventListener('pointerdown', e => {
      if (this.solving) return;
      dragging = true;
      startY = e.clientY;
      startStep = lastTick = this.steps[i];
      this.cursor = i;
      this.highlight();
      win.setPointerCapture(e.pointerId);
    });
    win.addEventListener('pointermove', e => {
      if (!dragging) return;
      const live = startStep + (e.clientY - startY) / FACE;
      this.setRotation(i, live, false);
      const nearest = Math.round(live);
      if (nearest !== lastTick) { lastTick = nearest; sound.tick(); }
    });
    const end = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      this.steps[i] = Math.round(startStep + (e.clientY - startY) / FACE);
      this.setRotation(i, this.steps[i], true);
    };
    win.addEventListener('pointerup', end);
    win.addEventListener('pointercancel', end);
  }

  private highlight() {
    this.slots.forEach((s, i) => s.classList.toggle('active', i === this.cursor));
  }

  // ---------- 送出 ----------

  private confirm() {
    if (!this.lock || !this.submit || this.solving) return;
    const input = this.steps.map((_, i) => this.value(i)).join('');
    if (this.submit(input)) {
      this.solving = true;
      this.msgEl.textContent = '喀噠——解開了！';
      this.el.classList.add('unlocked');
      sound.unlock();
      setTimeout(() => this.close(), 1100);
    } else {
      this.msgEl.textContent = this.lock.wrongMessage ?? '密碼錯誤';
      this.el.classList.remove('shake');
      void this.el.offsetWidth;          // 重新觸發搖晃動畫
      this.el.classList.add('shake');
      sound.wrong();
    }
  }

  private onKey(e: KeyboardEvent) {
    if (!this.lock || this.solving) return;
    const n = this.steps.length;
    if (/^[0-9]$/.test(e.key)) {
      // 以最短距離轉到目標數字
      let diff = (Number(e.key) - this.value(this.cursor) + 10) % 10;
      if (diff > 5) diff -= 10;
      const i = this.cursor;
      if (diff) this.turn(i, diff); else sound.tick();
      this.cursor = (i + 1) % n;
    } else if (e.key === 'Backspace' || e.key === 'ArrowLeft') this.cursor = (this.cursor - 1 + n) % n;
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
