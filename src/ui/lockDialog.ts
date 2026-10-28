import { drumLayout } from '../core/locks';
import type { LockDef } from '../core/types';
import { $ } from './dom';
import { sound } from './sound';

const FACE = 44;                                    // 每個字面的高度（px），需與 CSS .face 一致

const TIPS: Record<LockDef['type'], string> = {
  number: '上下拖曳或滾動轉盤，也可以直接用鍵盤輸入數字',
  date: '轉到正確的日期，也可以直接用鍵盤輸入數字',
  letters: '上下拖曳或滾動轉盤，也可以直接用鍵盤輸入字母',
  text: '輸入答案後按確定（不分大小寫）',
};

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
 * 密碼鎖視窗：數字、日期、字母都是可以轉動的 3D 圓柱轉盤（拖曳、滾輪、▲▼、鍵盤），
 * 文字密碼則是輸入框。submit 回傳 true 表示答對。
 */
export class LockDialog {
  private readonly el = $('lockDialog');
  private readonly drumsEl = this.el.querySelector<HTMLElement>('.drums')!;
  private readonly titleEl = this.el.querySelector<HTMLElement>('.lock-title')!;
  private readonly msgEl = this.el.querySelector<HTMLElement>('.msg')!;
  private readonly tipEl = this.el.querySelector<HTMLElement>('.tip')!;
  private readonly textInput: HTMLInputElement;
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
    this.msgEl.textContent = '';
    this.tipEl.textContent = TIPS[lock.type];
    this.el.classList.remove('unlocked', 'shake');
    const layout = drumLayout(lock);
    this.el.classList.toggle('text-mode', !layout);
    if (layout) this.build(layout);
    else {
      this.drums = [];
      this.drumsEl.replaceChildren();
      this.textInput.value = '';
      this.textInput.placeholder = lock.type === 'text' ? lock.placeholder || '輸入答案' : '';
    }
    this.el.classList.add('show');
    if (!layout) setTimeout(() => this.textInput.focus(), 50);
  }

  close() {
    this.lock = null;
    this.submit = null;
    this.textInput.blur();
    this.el.classList.remove('show');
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
      face.textContent = f;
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
    const input = this.drums.length ? this.drums.map(d => this.value(d)).join('') : this.textInput.value;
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
