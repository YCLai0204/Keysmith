/**
 * 謎題流程圖、房間地圖共用的「圖」操作：滾輪放大縮小、按住空白處拖曳移動畫面、格子可以拖曳換位置、
 * 縮放到剛好看得到整張圖。畫什麼（格子、線）由各自的檔案負責，這裡只管移動和縮放。
 */

export const SVG_NS = 'http://www.w3.org/2000/svg';

/** 畫面的縮放與位置（改完重畫時維持原本看的地方） */
export interface GraphCamera { k: number; x: number; y: number }

export type Point = { x: number; y: number };

/** 建立 SVG 元素的小工具 */
export function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, text?: string): SVGElementTagNameMap[K] {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  if (text) n.textContent = text;
  return n;
}

export interface GraphCanvasOptions {
  svg: SVGSVGElement;
  /** 整張圖；放大縮小、移動畫面都只改它的 transform */
  world: SVGGElement;
  /** 每一格目前的位置（左上角），拖曳時直接改這裡 */
  pos: Map<string, Point>;
  nodeW: number;
  nodeH: number;
  /** 格子的 CSS class（用來從點到的元素找出是哪一格，要有 data-id） */
  nodeClass: string;
  /** 拖曳格子時：格子換位置、連到它的線重畫 */
  onNodeMoved(id: string): void;
  /** 按下時先問一下：回傳 true 表示這次由呼叫的人自己處理（例如從圓點拉線、點線） */
  intercept?(e: PointerEvent): boolean;
  camera?: GraphCamera;
  /** 看全部時，下面多留一點空間（往回的線會從格子下面繞） */
  bottomRoom?: number;
}

export interface GraphCanvas {
  readonly view: GraphCamera;
  /** 剛剛是不是拖曳（拖完放開時瀏覽器還是會送出 click，這時不要當成點擊） */
  readonly dragged: boolean;
  /** 拉線之類自己處理的拖曳結束時呼叫：接下來的 click 不算點擊 */
  markDragged(): void;
  /** 螢幕座標 → 圖上的座標 */
  toWorld(clientX: number, clientY: number): Point;
  /** 縮放到剛好看得到整張圖（要等放進畫面後才量得到大小） */
  fit(): void;
}

const MIN_K = 0.2, MAX_K = 2.5, PAD = 24;

export function attachGraphCanvas(o: GraphCanvasOptions): GraphCanvas {
  const { svg, world, pos } = o;
  const view: GraphCamera = o.camera ? { ...o.camera } : { k: 1, x: 0, y: 0 };
  let dragged = false;
  const apply = () => world.setAttribute('transform', `translate(${view.x},${view.y}) scale(${view.k})`);

  svg.addEventListener('wheel', e => {
    e.preventDefault();
    const r = svg.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;   // 有些滑鼠回報的是「幾行」不是像素
    const k = Math.min(MAX_K, Math.max(MIN_K, view.k * Math.exp(-dy * 0.0015)));
    // 以滑鼠所在的位置為中心縮放
    view.x = mx - (mx - view.x) * (k / view.k);
    view.y = my - (my - view.y) * (k / view.k);
    view.k = k;
    apply();
  }, { passive: false });

  svg.addEventListener('pointerdown', e => {
    if (e.button !== 0 || o.intercept?.(e)) return;
    const id = (e.target as Element).closest(`.${o.nodeClass}`)?.getAttribute('data-id');
    const sx = e.clientX, sy = e.clientY;
    const start = id ? { ...pos.get(id)! } : { x: view.x, y: view.y };
    dragged = false;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!dragged && Math.hypot(dx, dy) < 4) return;   // 手抖一下不算拖曳
      dragged = true;
      svg.classList.add('dragging');
      if (id) {
        pos.set(id, { x: start.x + dx / view.k, y: start.y + dy / view.k });
        o.onNodeMoved(id);
      } else {
        view.x = start.x + dx;
        view.y = start.y + dy;
        apply();
      }
    };
    const up = () => {
      svg.classList.remove('dragging');
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  });

  const fit = () => {
    // 用版面上的大小（視窗打開時有縮放動畫，getBoundingClientRect 會量到動畫中的大小）
    const r = { width: svg.clientWidth, height: svg.clientHeight };
    const ps = [...pos.values()];
    if (!r.width || !r.height || !ps.length) return;
    const minX = Math.min(...ps.map(p => p.x)), minY = Math.min(...ps.map(p => p.y));
    const maxX = Math.max(...ps.map(p => p.x + o.nodeW)), maxY = Math.max(...ps.map(p => p.y + o.nodeH)) + (o.bottomRoom ?? 0);
    const k = Math.min(1, Math.max(MIN_K, Math.min((r.width - PAD * 2) / (maxX - minX), (r.height - PAD * 2) / (maxY - minY))));
    view.k = k;
    view.x = (r.width - (maxX - minX) * k) / 2 - minX * k;
    view.y = (r.height - (maxY - minY) * k) / 2 - minY * k;
    apply();
  };

  apply();
  return {
    view,
    get dragged() { return dragged; },
    markDragged() { dragged = true; setTimeout(() => { dragged = false; }); },
    toWorld(cx, cy) {
      const r = svg.getBoundingClientRect();
      return { x: (cx - r.left - view.x) / view.k, y: (cy - r.top - view.y) / view.k };
    },
    fit,
  };
}
