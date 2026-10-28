import { sound } from './sound';

const SVG_NS = 'http://www.w3.org/2000/svg';
const R = 100;   // 轉盤半徑（SVG 單位）
/** 往回轉幾格才算「倒轉」：鍵盤一下就算；滑鼠 / 手指拖曳難免抖一下，要往回 2 格 */
const REVERSE = { key: 1, drag: 2 };

const svgEl = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>) => {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  return n;
};

/**
 * 保險箱的刻度轉盤，和真的保險箱一樣：往一個方向轉到第一個數字，再倒轉到第二個數字……
 * 每次倒轉方向，剛才轉到的那個數字就會記下來；最後一個數字轉到後直接按確定（送出例如 "30-12-5"）。
 * 轉動方式：拖曳、滾輪、鍵盤 ← →。
 */
export class DialPad {
  readonly el = document.createElement('div');
  private readonly svg = svgEl('svg', { viewBox: `-${R + 14} -${R + 22} ${(R + 14) * 2} ${(R + 14) * 2 + 8}` });
  private readonly face = svgEl('g', { class: 'dial-face' });
  private readonly readout = document.createElement('div');
  private readonly slots = document.createElement('div');
  private ticks = 40;
  private count = 3;
  /** 轉盤轉了幾度（順時針為正） */
  private angle = 0;
  /** 倒轉時記下的數字（最多 count - 1 個，最後一個是目前指著的數字） */
  private values: number[] = [];
  /** 正在往哪個方向轉（1 = 順時針、-1 = 逆時針、0 = 還沒開始轉），以及這個方向轉到最遠的數字 */
  private dir = 0;
  private extreme = 0;
  /** 往反方向已經轉了幾格（還沒到倒轉的門檻） */
  private back = 0;
  locked = false;

  /** onTurn：轉盤轉動時通知（視窗用來清掉上一次的提示） */
  constructor(private readonly onTurn: () => void = () => {}) {
    this.el.className = 'lock-dial';
    this.readout.className = 'dial-readout';
    this.slots.className = 'dial-slots';
    const ring = svgEl('circle', { r: R + 6, class: 'dial-rim' });
    const pointer = svgEl('path', { d: `M -9 ${-R - 20} L 9 ${-R - 20} L 0 ${-R - 6} Z`, class: 'dial-pointer' });
    this.svg.append(ring, this.face, svgEl('circle', { r: 22, class: 'dial-knob' }), pointer);
    const button = (text: string, title: string, fn: () => void) => {
      const b = document.createElement('button');
      b.className = 'ghost small';
      b.textContent = text;
      b.title = title;
      b.onclick = fn;
      return b;
    };
    const row = document.createElement('div');
    row.className = 'dial-actions';
    row.append(button('⌫', '刪掉最後記下的數字', () => this.pop()), button('↺ 重來', '清掉全部，從頭轉', () => this.clear()));
    this.el.append(this.readout, this.svg, this.slots, row);
    this.bind();
  }

  /** 換一個鎖：刻度數、要轉幾個數字 */
  setup(ticks: number, count: number) {
    this.ticks = ticks;
    this.count = count;
    this.face.replaceChildren();
    const step = 360 / ticks;
    // 數字每隔幾格寫一次：40 格每 5 格、100 格每 10 格
    const labelEvery = ticks > 50 ? 10 : 5;
    for (let k = 0; k < ticks; k++) {
      const a = (k * step - 90) * Math.PI / 180;
      const long = k % labelEvery === 0;
      const r1 = R - (long ? 16 : 9);
      this.face.append(svgEl('line', { x1: Math.cos(a) * r1, y1: Math.sin(a) * r1, x2: Math.cos(a) * R, y2: Math.sin(a) * R, class: long ? 'dial-tick long' : 'dial-tick' }));
      if (long) {
        const rt = R - 30;
        const t = svgEl('text', { x: Math.cos(a) * rt, y: Math.sin(a) * rt, class: 'dial-num', transform: `rotate(${k * step} ${Math.cos(a) * rt} ${Math.sin(a) * rt})` });
        t.textContent = String(k);
        this.face.append(t);
      }
    }
    this.reset();
  }

  reset() {
    this.locked = false;
    this.el.classList.remove('solved');
    this.clear();
  }

  /** 清掉記下的數字，從目前的位置重新開始（轉盤不動） */
  clear() {
    if (this.locked) return;
    this.values = [];
    this.dir = 0;
    this.back = 0;
    this.extreme = this.current();
    this.render();
  }

  /** 錯了就清掉重來 */
  show(ok: boolean) {
    if (ok) { this.locked = true; this.el.classList.add('solved'); }
    else this.clear();
  }

  /** 前面的數字都靠倒轉記下了，可以送出 */
  get full() {
    return this.values.length >= this.count - 1;
  }

  value(): string {
    return [...this.values, this.current()].join('-');
  }

  /** 正上方指著的數字：轉盤順時針轉 angle 度，原本在 -angle 度的數字會轉到正上方 */
  current(): number {
    return this.tickAt(this.angle);
  }

  private tickAt(angle: number): number {
    const step = 360 / this.ticks;
    return ((Math.round(-angle / step) % this.ticks) + this.ticks) % this.ticks;
  }

  pop() {
    if (this.locked || !this.values.length) return;
    this.values.pop();
    sound.tick();
    this.render();
  }

  /**
   * 轉盤經過一格。dir：這一格是往哪邊轉的；倒轉超過門檻時，把倒轉前轉到最遠的數字記下來。
   * 前面的數字都記滿以後就不再記（最後一格跟著轉盤走，可以慢慢對準）。
   */
  private passTick(dir: number, threshold: number) {
    const now = this.current();
    if (this.dir === 0 || dir === this.dir) {
      this.dir = dir;
      this.extreme = now;
      this.back = 0;
    } else if (++this.back >= threshold) {
      if (!this.full) this.values.push(this.extreme);
      this.dir = dir;
      this.extreme = now;
      this.back = 0;
    }
    sound.tick();
    this.onTurn();
  }

  /** 轉 steps 格（正數 = 順時針），會吸附到整格 */
  turn(steps: number, threshold = REVERSE.key) {
    if (this.locked) return;
    const step = 360 / this.ticks;
    this.angle = Math.round(this.angle / step) * step;
    for (let k = 0; k < Math.abs(steps); k++) {
      this.angle += Math.sign(steps) * step;
      this.passTick(Math.sign(steps), threshold);
    }
    this.render();
  }

  /**
   * 鍵盤：→ ↑ 數字變大、← ↓ 數字變小（轉盤往逆時針 / 順時針轉，和真的保險箱一樣）、
   * Backspace 刪掉最後記下的數字；回傳是否處理了（Enter 交給視窗送出）
   */
  onKey(e: KeyboardEvent): boolean {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') this.turn(-1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') this.turn(1);
    else if (e.key === 'Backspace') this.pop();
    else return false;
    return true;
  }

  private bind() {
    let last: number | null = null;
    const angleOf = (e: PointerEvent) => {
      const r = this.svg.getBoundingClientRect();
      return Math.atan2(e.clientY - (r.top + r.height / 2 + 4 * r.height / ((R + 14) * 2 + 8)), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI;
    };
    this.svg.addEventListener('pointerdown', e => {
      if (this.locked) return;
      last = angleOf(e);
      this.svg.setPointerCapture(e.pointerId);
    });
    this.svg.addEventListener('pointermove', e => {
      if (last === null) return;
      const a = angleOf(e);
      let d = a - last;
      if (d > 180) d -= 360;
      if (d < -180) d += 360;
      last = a;
      // 一格一格經過，才能正確判斷在哪裡倒轉
      const step = 360 / this.ticks;
      const before = Math.round(this.angle / step);
      this.angle += d;
      const after = Math.round(this.angle / step);
      const saved = this.angle;
      for (let k = before; k !== after; k += Math.sign(after - before)) {
        this.angle = (k + Math.sign(after - before)) * step;
        this.passTick(Math.sign(after - before), REVERSE.drag);
      }
      this.angle = saved;
      this.render(false);
    });
    const end = () => {
      if (last === null) return;
      last = null;
      const step = 360 / this.ticks;
      this.angle = Math.round(this.angle / step) * step;
      this.render();
    };
    this.svg.addEventListener('pointerup', end);
    this.svg.addEventListener('pointercancel', end);
    this.svg.addEventListener('wheel', e => { e.preventDefault(); this.turn(Math.sign(e.deltaY)); }, { passive: false });
  }

  private render(snap = true) {
    this.face.style.transition = snap ? '' : 'none';
    this.face.style.transform = `rotate(${this.angle}deg)`;
    this.readout.textContent = String(this.current());
    // 正在轉的那一格即時顯示目前指著的數字
    this.slots.replaceChildren(...Array.from({ length: this.count }, (_, i) => {
      const s = document.createElement('span');
      const live = i === this.values.length;
      s.className = `dial-slot${live ? ' next' : ''}`;
      s.textContent = i < this.values.length ? String(this.values[i]) : live && this.dir ? String(this.current()) : '';
      return s;
    }));
  }
}
