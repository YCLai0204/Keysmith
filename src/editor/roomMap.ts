import { sceneLabel } from '../core/chapters';
import type { Project } from '../core/types';
import { attachGraphCanvas, svgEl as el, type Point } from './graphCanvas';

/**
 * 房間地圖：所有房間和它們怎麼連在一起，樣子和操作都和謎題流程圖一樣
 * （滾輪放大縮小、拖曳空白處移動畫面、拖曳格子換位置、點格子切換到那個房間）。
 * 從「開始」出發，越遠的房間排越右邊；走不到的房間排在最右邊並標成紅色。
 */

/** 一條連線：門 / 樓梯（金色實線）或左右轉向（藍色虛線，互相轉的合成一條雙向線） */
interface Link { from: string; to: string; kind: 'door' | 'stairs' | 'turn' | 'start'; label: string; both?: boolean }

const NODE_W = 180, NODE_H = 66, GAP_X = 110, GAP_Y = 26, PAD = 24;
const START = 'start';

export interface RoomMapView {
  svg: SVGSVGElement;
  fit(): void;
  /** 拖過的格子回到自動排好的位置 */
  relayout(): void;
}

export function renderRoomMap(project: Project, current: string, moved: Map<string, Point>, onOpen: (id: string) => void): RoomMapView {
  const all: Link[] = [];
  for (const s of project.scenes) {
    for (const o of s.objects) {
      if (o.goto && (o.kind === 'door' || o.kind === 'stairs')) all.push({ from: s.id, to: o.goto, kind: o.kind, label: o.name });
    }
    if (s.exits?.left) all.push({ from: s.id, to: s.exits.left, kind: 'turn', label: '往左轉' });
    if (s.exits?.right) all.push({ from: s.id, to: s.exits.right, kind: 'turn', label: '往右轉' });
  }
  const ids = new Set(project.scenes.map(s => s.id));
  // 互相左右轉的兩個房間合成一條雙向線
  const links: Link[] = [{ from: START, to: project.meta.startScene, kind: 'start', label: '' }];
  all.forEach((l, i) => {
    if (!ids.has(l.to)) return;
    const back = all.findIndex(x => x.kind === 'turn' && l.kind === 'turn' && x.from === l.to && x.to === l.from);
    if (back >= 0 && back < i) return;
    links.push(back >= 0 ? { ...l, both: true, label: '左右轉向' } : l);
  });

  // 第幾欄：從起始房間走幾步會到
  const depth = new Map<string, number>([[START, 0], [project.meta.startScene, 1]]);
  const queue = [project.meta.startScene];
  while (queue.length) {
    const id = queue.shift()!;
    for (const l of all) if (l.from === id && ids.has(l.to) && !depth.has(l.to)) { depth.set(l.to, depth.get(id)! + 1); queue.push(l.to); }
  }
  const maxDepth = Math.max(0, ...depth.values());
  const columns = new Map<number, string[]>([[0, [START]]]);
  for (const s of project.scenes) {
    const d = depth.get(s.id) ?? maxDepth + 1;
    columns.set(d, [...(columns.get(d) ?? []), s.id]);
  }
  const auto = new Map<string, Point>();
  const tallest = Math.max(...[...columns.values()].map(c => c.length));
  const height = PAD * 2 + tallest * (NODE_H + GAP_Y) - GAP_Y;
  for (const [d, col] of columns) {
    const top = (height - (col.length * (NODE_H + GAP_Y) - GAP_Y)) / 2;   // 每一欄垂直置中
    col.forEach((id, i) => auto.set(id, { x: PAD + d * (NODE_W + GAP_X), y: top + i * (NODE_H + GAP_Y) }));
  }
  const pos = new Map([...auto].map(([id, p]) => [id, { ...(moved.get(id) ?? p) }]));

  const svg = el('svg', { class: 'ed-flow ed-map' });
  const defs = el('defs', {});
  for (const [id, cls] of [['ed-map-arrow-door', 'ed-map-head door'], ['ed-map-arrow-turn', 'ed-map-head turn'], ['ed-map-arrow-start', 'ed-flow-head']]) {
    const marker = el('marker', { id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' });
    marker.append(el('path', { d: 'M0,0 L10,5 L0,10 z', class: cls }));
    defs.append(marker);
  }
  const world = el('g', {});
  svg.append(defs, world);

  // ---------- 連線（名稱寫在線的中間；文字最後才放，蓋在所有線上面） ----------
  const lines = links.map(l => {
    const arrow = l.kind === 'turn' ? 'turn' : l.kind === 'start' ? 'start' : 'door';
    const path = el('path', { 'marker-end': `url(#ed-map-arrow-${arrow})`, ...(l.both ? { 'marker-start': `url(#ed-map-arrow-${arrow})` } : {}) });
    world.append(path);
    return { l, path, text: l.label ? el('text', { class: 'ed-map-label' }) : null };
  });
  for (const { text } of lines) if (text) world.append(text);
  const drawLink = ({ l, path, text }: typeof lines[number]) => {
    const a = pos.get(l.from)!, b = pos.get(l.to)!;
    const ahead = b.x > a.x + NODE_W / 2;
    // 往右的線：從右邊出、左邊進；往回的線（回到前面的房間、或格子被拖到左邊）從下面繞
    const x1 = ahead ? a.x + NODE_W : a.x + NODE_W / 2, y1 = ahead ? a.y + NODE_H / 2 : a.y + NODE_H;
    const x2 = ahead ? b.x : b.x + NODE_W / 2, y2 = ahead ? b.y + NODE_H / 2 : b.y + NODE_H;
    const bend = Math.max(GAP_X / 2, (x2 - x1) / 3);
    const [c1x, c1y, c2x, c2y] = ahead ? [x1 + bend, y1, x2 - bend, y2] : [x1, y1 + 40, x2, y2 + 40];
    path.setAttribute('d', `M${x1},${y1} C${c1x},${c1y} ${c2x},${c2y} ${x2},${y2}`);
    path.setAttribute('class', `ed-flow-link ed-map-link ${l.kind}${ahead ? '' : ' back'}`);
    if (text) {
      // 曲線正中間的點（三次貝茲曲線 t = 0.5）
      text.setAttribute('x', String((x1 + 3 * c1x + 3 * c2x + x2) / 8));
      text.setAttribute('y', String((y1 + 3 * c1y + 3 * c2y + y2) / 8));
      const icon = l.kind === 'door' ? '🚪' : l.kind === 'stairs' ? '🪜' : l.both ? '↔' : l.label === '往左轉' ? '‹' : '›';
      text.textContent = `${icon} ${l.label.length > 10 ? `${l.label.slice(0, 9)}…` : l.label}`;
    }
  };
  lines.forEach(drawLink);

  // ---------- 格子 ----------
  const groups = new Map<string, SVGGElement>();
  const addNode = (id: string, cls: string, title: string, sub: string, tip: string, onClick?: () => void) => {
    const g = el('g', { class: `ed-flow-node ${cls}`, 'data-id': id });
    g.append(el('rect', { width: NODE_W, height: NODE_H, rx: 10 }));
    g.append(el('text', { x: 12, y: 26, class: 'ed-flow-title' }, title));
    g.append(el('text', { x: 12, y: 46, class: 'ed-flow-sub' }, sub));
    const t = el('title', {});
    t.textContent = tip;
    g.append(t);
    if (onClick) g.addEventListener('click', () => { if (!canvas.dragged) onClick(); });
    world.append(g);
    groups.set(id, g);
  };
  addNode(START, 'start', '▶ 開始', '', '玩家從這裡開始');
  for (const s of project.scenes) {
    const reachable = depth.has(s.id);
    const name = sceneLabel(project, s);
    const sub = !reachable ? '⚠ 玩家到不了這裡'
      : `${s.id === project.meta.startScene ? '★ 起始房間｜' : ''}${s.dark ? '停電｜' : ''}${s.objects.length} 個物件`;
    addNode(s.id, `room${s.id === current ? ' on' : ''}${reachable ? '' : ' lost'}`,
      `🏠 ${[...name].length > 11 ? `${[...name].slice(0, 10).join('')}…` : name}`, sub,
      `${name}${s.id === current ? '（現在編輯的房間）' : ''}\n點一下切換到這個房間`, () => onOpen(s.id));
  }
  const placeNode = (id: string) => { const p = pos.get(id)!; groups.get(id)!.setAttribute('transform', `translate(${p.x},${p.y})`); };
  for (const id of pos.keys()) placeNode(id);

  const canvas = attachGraphCanvas({
    svg, world, pos, nodeW: NODE_W, nodeH: NODE_H, nodeClass: 'ed-flow-node', bottomRoom: 40,
    onNodeMoved: id => {
      moved.set(id, pos.get(id)!);
      placeNode(id);
      lines.filter(x => x.l.from === id || x.l.to === id).forEach(drawLink);
    },
  });
  const relayout = () => {
    moved.clear();
    for (const [id, p] of auto) pos.set(id, { ...p });
    for (const id of pos.keys()) placeNode(id);
    lines.forEach(drawLink);
    canvas.fit();
  };
  return { svg, fit: canvas.fit, relayout };
}
