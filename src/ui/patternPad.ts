import { extendPattern } from '../core/locks';
import { sound } from './sound';

const SVG_NS = 'http://www.w3.org/2000/svg';
/** 九個點在 240×240 畫布上的位置；手指離點多近算碰到 */
const SIZE = 240, GAP = 80, HIT = 30;
const center = (n: number) => ({ x: GAP / 2 + ((n - 1) % 3) * GAP, y: GAP / 2 + Math.floor((n - 1) / 3) * GAP });

/**
 * 九宮格手勢：按住一個點後拖過其他點，放開就送出（onDone 拿到例如 "14789"）。
 * 跨過中間的點會自動連上，和手機解鎖一樣。
 */
export class PatternPad {
  readonly el = document.createElement('div');
  private readonly svg = document.createElementNS(SVG_NS, 'svg');
  private readonly path = document.createElementNS(SVG_NS, 'polyline');
  private readonly tail = document.createElementNS(SVG_NS, 'line');
  private readonly dots: SVGCircleElement[] = [];
  private seq: number[] = [];

  /** 目前畫的手勢，例如 "14789" */
  get value(): string {
    return this.seq.join('');
  }
  private drawing = false;
  /** 送出後到下一次可以畫之前（顯示對 / 錯）先不接受輸入 */
  locked = false;

  constructor(private readonly onDone: (value: string) => void) {
    this.el.className = 'lock-pattern';
    this.svg.setAttribute('viewBox', `0 0 ${SIZE} ${SIZE}`);
    this.path.setAttribute('class', 'pat-line');
    this.tail.setAttribute('class', 'pat-line tail');
    this.svg.append(this.path, this.tail);
    for (let n = 1; n <= 9; n++) {
      const { x, y } = center(n);
      const ring = document.createElementNS(SVG_NS, 'circle');
      ring.setAttribute('cx', String(x));
      ring.setAttribute('cy', String(y));
      ring.setAttribute('r', '22');
      ring.setAttribute('class', 'pat-ring');
      const dot = document.createElementNS(SVG_NS, 'circle');
      dot.setAttribute('cx', String(x));
      dot.setAttribute('cy', String(y));
      dot.setAttribute('r', '8');
      dot.setAttribute('class', 'pat-dot');
      this.svg.append(ring, dot);
      this.dots.push(ring);
    }
    this.el.append(this.svg);
    this.bind();
  }

  reset() {
    this.seq = [];
    this.drawing = false;
    this.locked = false;
    this.el.classList.remove('solved', 'wrong');
    this.render();
  }

  /** 顯示結果：對 = 綠色、錯 = 紅色，錯的話過一下清掉重來 */
  show(ok: boolean) {
    this.el.classList.add(ok ? 'solved' : 'wrong');
    if (!ok) setTimeout(() => this.reset(), 700);
  }

  private toLocal(e: PointerEvent) {
    const r = this.svg.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * SIZE, y: (e.clientY - r.top) / r.height * SIZE };
  }

  private dotAt(p: { x: number; y: number }): number | null {
    for (let n = 1; n <= 9; n++) {
      const c = center(n);
      if (Math.hypot(c.x - p.x, c.y - p.y) < HIT) return n;
    }
    return null;
  }

  private add(n: number) {
    const next = extendPattern(this.seq, n);
    if (next.length === this.seq.length) return;
    this.seq = next;
    sound.tick();
  }

  private bind() {
    this.svg.addEventListener('pointerdown', e => {
      if (this.locked) return;
      this.reset();
      const n = this.dotAt(this.toLocal(e));
      if (!n) return;
      this.drawing = true;
      this.svg.setPointerCapture(e.pointerId);
      this.add(n);
      this.render(this.toLocal(e));
    });
    this.svg.addEventListener('pointermove', e => {
      if (!this.drawing) return;
      const p = this.toLocal(e);
      const n = this.dotAt(p);
      if (n) this.add(n);
      this.render(p);
    });
    const end = () => {
      if (!this.drawing) return;
      this.drawing = false;
      this.render();
      if (this.seq.length) { this.locked = true; this.onDone(this.seq.join('')); }
    };
    this.svg.addEventListener('pointerup', end);
    this.svg.addEventListener('pointercancel', end);
  }

  private render(pointer?: { x: number; y: number }) {
    this.path.setAttribute('points', this.seq.map(n => { const c = center(n); return `${c.x},${c.y}`; }).join(' '));
    this.dots.forEach((d, i) => d.classList.toggle('on', this.seq.includes(i + 1)));
    const last = this.seq[this.seq.length - 1];
    if (pointer && last && this.drawing) {
      const c = center(last);
      this.tail.setAttribute('x1', String(c.x));
      this.tail.setAttribute('y1', String(c.y));
      this.tail.setAttribute('x2', String(pointer.x));
      this.tail.setAttribute('y2', String(pointer.y));
      this.tail.style.display = '';
    } else this.tail.style.display = 'none';
  }
}
