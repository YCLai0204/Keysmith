import { sceneLabel } from '../core/chapters';
import type { Project } from '../core/types';

/** 房間地圖上的一條連線：門 / 樓梯（實線）或左右轉向（虛線） */
interface Link { from: string; to: string; kind: 'door' | 'stairs' | 'turn'; label: string }

const NODE_W = 150, NODE_H = 54, GAP_X = 150, GAP_Y = 100, PAD = 36;
/** 來回兩條線各往自己的右手邊偏多少 */
const SPLIT = 12;
const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * 畫出所有房間和它們怎麼連在一起：從起始房間開始，越遠的房間排越右邊。
 * 走不到的房間排在最右邊並標成紅色。onOpen(id) 在點房間時呼叫。
 */
export function renderRoomMap(project: Project, current: string, onOpen: (id: string) => void): SVGSVGElement {
  const links: Link[] = [];
  for (const s of project.scenes) {
    for (const o of s.objects) {
      if (o.goto && (o.kind === 'door' || o.kind === 'stairs')) links.push({ from: s.id, to: o.goto, kind: o.kind, label: o.name });
    }
    if (s.exits?.left) links.push({ from: s.id, to: s.exits.left, kind: 'turn', label: '往左轉' });
    if (s.exits?.right) links.push({ from: s.id, to: s.exits.right, kind: 'turn', label: '往右轉' });
  }

  // 依「從起始房間走幾步會到」分欄
  const depth = new Map<string, number>([[project.meta.startScene, 0]]);
  const queue = [project.meta.startScene];
  while (queue.length) {
    const id = queue.shift()!;
    for (const l of links) if (l.from === id && !depth.has(l.to)) { depth.set(l.to, depth.get(id)! + 1); queue.push(l.to); }
  }
  const maxDepth = Math.max(0, ...depth.values());
  const columns = new Map<number, string[]>();
  for (const s of project.scenes) {
    const d = depth.get(s.id) ?? maxDepth + 1;
    columns.set(d, [...(columns.get(d) ?? []), s.id]);
  }
  const pos = new Map<string, { x: number; y: number }>();
  for (const [d, ids] of columns) ids.forEach((id, i) => pos.set(id, { x: PAD + d * (NODE_W + GAP_X), y: PAD + i * (NODE_H + GAP_Y) }));
  const width = PAD * 2 + (Math.max(...columns.keys()) + 1) * (NODE_W + GAP_X) - GAP_X;
  const height = PAD * 2 + Math.max(...[...columns.values()].map(c => c.length)) * (NODE_H + GAP_Y) - GAP_Y;

  const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, text?: string) => {
    const n = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    if (text) n.textContent = text;
    return n;
  };
  const svg = el('svg', { viewBox: `0 0 ${width} ${height}`, width, height, class: 'ed-map' });
  const defs = el('defs', {});
  const marker = el('marker', { id: 'ed-map-arrow', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' });
  marker.append(el('path', { d: 'M0,0 L10,5 L0,10 z', class: 'ed-map-head' }));
  defs.append(marker);
  svg.append(defs);

  // 同一對房間的來回連線：門 / 樓梯各往自己的右手邊偏一點，名稱寫在外側；互相左右轉的合併成一條雙向虛線
  const labels: SVGElement[] = [];
  for (const [i, l] of links.entries()) {
    const a = pos.get(l.from), b = pos.get(l.to);
    if (!a || !b) continue;
    const back = links.findIndex(x => x.from === l.to && x.to === l.from && (x.kind === 'turn') === (l.kind === 'turn'));
    const merged = l.kind === 'turn' && back >= 0;
    if (merged && back < i) continue;
    const ax = a.x + NODE_W / 2, ay = a.y + NODE_H / 2, bx = b.x + NODE_W / 2, by = b.y + NODE_H / 2;
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
    // 右手邊的方向（垂直於連線）
    const nx = -dy / len, ny = dx / len;
    const off = back >= 0 && !merged ? SPLIT : 0;
    // 線從方框邊緣出發，到方框邊緣停
    const t = Math.min(NODE_W / 2 / Math.max(Math.abs(dx) / len, 0.01), NODE_H / 2 / Math.max(Math.abs(dy) / len, 0.01)) / len;
    const x1 = ax + dx * t + nx * off, y1 = ay + dy * t + ny * off;
    const x2 = bx - dx * t + nx * off, y2 = by - dy * t + ny * off;
    const line = el('line', { x1, y1, x2, y2, class: `ed-map-link ${l.kind}`, 'marker-end': 'url(#ed-map-arrow)' });
    if (merged) line.setAttribute('marker-start', 'url(#ed-map-arrow)');
    svg.append(line);
    const icon = l.kind === 'door' ? '🚪' : l.kind === 'stairs' ? '🪜' : '↔';
    const text = merged ? '↔ 左右轉向' : l.kind === 'turn' ? `${l.label === '往左轉' ? '‹' : '›'} ${l.label}` : `${icon} ${l.label}`;
    // 名稱放在線的外側（有來回兩條線時不會壓到另一條）
    const side = off ? off + 12 : -12;
    labels.push(el('text', { x: (x1 + x2) / 2 + nx * side, y: (y1 + y2) / 2 + ny * side, class: 'ed-map-label' }, text));
  }
  // 文字最後才畫，才會蓋在所有線上面
  svg.append(...labels);

  for (const s of project.scenes) {
    const p = pos.get(s.id)!;
    const reachable = depth.has(s.id);
    const g = el('g', { class: `ed-map-node${s.id === current ? ' on' : ''}${reachable ? '' : ' lost'}`, transform: `translate(${p.x},${p.y})` });
    g.append(el('rect', { width: NODE_W, height: NODE_H, rx: 10 }));
    g.append(el('text', { x: NODE_W / 2, y: 24, class: 'ed-map-name' }, `${s.id === project.meta.startScene ? '★ ' : ''}${sceneLabel(project, s)}`));
    g.append(el('text', { x: NODE_W / 2, y: 42, class: 'ed-map-sub' }, reachable ? `${s.objects.length} 個物件` : '⚠ 玩家到不了'));
    g.addEventListener('click', () => onOpen(s.id));
    svg.append(g);
  }
  return svg;
}
