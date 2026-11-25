import { sound } from './sound';

const SVG_NS = 'http://www.w3.org/2000/svg';
const R = 100;          // 鐘面半徑（SVG 單位）
/** 分針一格幾分鐘（拖曳放開後、按鈕、鍵盤都是這個單位） */
export const CLOCK_STEP = 1;
const DAY = 12 * 60;    // 鐘面一圈 12 小時

const svgEl = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>) => {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  return n;
};

/** 「3:05」這種寫法（1 ~ 12 點） */
export function clockText(minutes: number): string {
  const m = ((Math.round(minutes) % DAY) + DAY) % DAY;
  const h = Math.floor(m / 60);
  return `${h === 0 ? 12 : h}:${String(m % 60).padStart(2, '0')}`;
}

/**
 * 轉時鐘（房間裡的掛鐘、座鐘，也可以當密碼鎖）：拖曳指針轉到正確的時間（像真的時鐘：轉分針時時針跟著慢慢走，轉時針時分針跟著快轉）。
 * 放開後吸附到 1 分鐘一格；也可以用按鈕（時 −／＋、分 −／＋）或鍵盤（← → 分鐘、↑ ↓ 小時）。
 * value() 回傳例如 "7:45"。
 */
export class ClockPad {
  readonly el = document.createElement('div');
  private readonly svg = svgEl('svg', { viewBox: `-${R + 10} -${R + 10} ${(R + 10) * 2} ${(R + 10) * 2}` });
  private readonly hourHand = svgEl('g', { class: 'clock-hand hour' });
  private readonly minuteHand = svgEl('g', { class: 'clock-hand minute' });
  private readonly readout = document.createElement('div');
  /** 從 12:00 開始過了幾分鐘（拖曳時是小數，放開後吸附到整格） */
  private minutes = 0;
  locked = false;

  /** onTurn：指針轉動時通知（視窗用來清掉上一次的提示）；onSettle：指針停好（放開、按按鈕、按鍵盤）時通知 */
  constructor(private readonly onTurn: () => void = () => {}, private readonly onSettle: () => void = () => {}) {
    this.el.className = 'lock-clock';
    this.readout.className = 'clock-readout';
    this.svg.append(svgEl('circle', { r: R + 4, class: 'clock-rim' }), svgEl('circle', { r: R - 4, class: 'clock-face' }));
    for (let k = 0; k < 60; k++) {
      const a = (k * 6 - 90) * Math.PI / 180, long = k % 5 === 0, r1 = R - (long ? 16 : 10);
      this.svg.append(svgEl('line', { x1: Math.cos(a) * r1, y1: Math.sin(a) * r1, x2: Math.cos(a) * (R - 6), y2: Math.sin(a) * (R - 6), class: long ? 'clock-tick long' : 'clock-tick' }));
      if (long) {
        const t = svgEl('text', { x: Math.cos(a) * (R - 30), y: Math.sin(a) * (R - 30), class: 'clock-num' });
        t.textContent = String(k / 5 || 12);
        this.svg.append(t);
      }
    }
    // 指針畫成朝上（12 點），用 rotate 轉到該指的方向；粗的是時針、細長的是分針
    this.hourHand.append(svgEl('path', { d: 'M -6 12 L -4 -50 L 0 -56 L 4 -50 L 6 12 Z' }));
    this.minuteHand.append(svgEl('path', { d: 'M -4 16 L -2.5 -80 L 0 -86 L 2.5 -80 L 4 16 Z' }));
    this.svg.append(this.hourHand, this.minuteHand, svgEl('circle', { r: 7, class: 'clock-pin' }));
    const button = (text: string, title: string, fn: () => void) => {
      const b = document.createElement('button');
      b.className = 'ghost small';
      b.textContent = text;
      b.title = title;
      b.onclick = fn;
      return b;
    };
    const row = document.createElement('div');
    row.className = 'clock-actions';
    row.append(
      button('時 −', '往回一小時', () => this.step(-60)), button('時 ＋', '往前一小時', () => this.step(60)),
      button('分 −', `往回 ${CLOCK_STEP} 分鐘`, () => this.step(-CLOCK_STEP)), button('分 ＋', `往前 ${CLOCK_STEP} 分鐘`, () => this.step(CLOCK_STEP)));
    this.el.append(this.readout, this.svg, row);
    this.bind();
  }

  /** 每次打開從 start（HH:MM，沒有就是 12:00）開始 */
  reset(start = '12:00') {
    this.locked = false;
    this.el.classList.remove('solved');
    const [h, m] = start.split(':').map(Number);
    this.minutes = Number.isFinite(h) && Number.isFinite(m) ? ((h % 12) * 60 + m) : 0;
    this.render();
  }

  show(ok: boolean) {
    if (ok) { this.locked = true; this.el.classList.add('solved'); }
  }

  value(): string {
    return clockText(this.snapped());
  }

  /** 鍵盤：← → 分鐘、↑ ↓ 小時；回傳是否處理了（Enter 交給視窗送出） */
  onKey(e: KeyboardEvent): boolean {
    if (e.key === 'ArrowRight') this.step(CLOCK_STEP);
    else if (e.key === 'ArrowLeft') this.step(-CLOCK_STEP);
    else if (e.key === 'ArrowUp') this.step(60);
    else if (e.key === 'ArrowDown') this.step(-60);
    else return false;
    return true;
  }

  private snapped(): number {
    return Math.round(this.minutes / CLOCK_STEP) * CLOCK_STEP;
  }

  private step(d: number) {
    if (this.locked) return;
    this.minutes = this.snapped() + d;
    sound.tick();
    this.onTurn();
    this.render();
    this.onSettle();
  }

  private render() {
    const m = this.minutes;
    this.minuteHand.setAttribute('transform', `rotate(${(m / 60) * 360})`);
    this.hourHand.setAttribute('transform', `rotate(${(m / DAY) * 360})`);
    this.readout.textContent = this.value();
  }

  private bind() {
    let last: number | null = null, hand: 'hour' | 'minute' = 'minute', lastTick = 0;
    const local = (e: PointerEvent) => {
      const r = this.svg.getBoundingClientRect();
      const s = (R + 10) * 2 / r.width;
      return { x: (e.clientX - r.left) * s - (R + 10), y: (e.clientY - r.top) * s - (R + 10) };
    };
    /** 從 12 點順時針轉了幾度 */
    const angleOf = (p: { x: number; y: number }) => (Math.atan2(p.x, -p.y) * 180 / Math.PI + 360) % 360;
    const gap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
    this.svg.addEventListener('pointerdown', e => {
      if (this.locked) return;
      const p = local(e), a = angleOf(p);
      // 按的方向比較接近哪根指針就轉哪根；兩根差不多時，靠近中心的算時針（時針比較短）
      const toMin = gap(a, (this.minutes / 60 * 360) % 360), toHour = gap(a, (this.minutes / DAY * 360) % 360);
      hand = toHour + (Math.hypot(p.x, p.y) < 55 ? 15 : 0) < toMin ? 'hour' : 'minute';
      if (Math.abs(toHour - toMin) < 15) hand = Math.hypot(p.x, p.y) < 55 ? 'hour' : 'minute';
      last = a;
      lastTick = Math.round(this.minutes / CLOCK_STEP);
      this.svg.setPointerCapture(e.pointerId);
      this.el.classList.add('dragging');
    });
    this.svg.addEventListener('pointermove', e => {
      if (last === null) return;
      const a = angleOf(local(e));
      let d = a - last;
      if (d > 180) d -= 360;
      if (d < -180) d += 360;
      last = a;
      // 分針轉 360° = 60 分鐘；時針轉 360° = 12 小時
      this.minutes += hand === 'minute' ? d / 6 : d * 2;
      const tick = Math.round(this.minutes / CLOCK_STEP);
      if (tick !== lastTick) { lastTick = tick; sound.tick(); this.onTurn(); }
      this.render();
    });
    const end = () => {
      if (last === null) return;
      last = null;
      this.minutes = this.snapped();
      this.el.classList.remove('dragging');
      this.render();
      this.onSettle();
    };
    this.svg.addEventListener('pointerup', end);
    this.svg.addEventListener('pointercancel', end);
  }
}
