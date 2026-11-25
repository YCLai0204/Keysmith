import { sceneLabel } from '../core/chapters';
import { ANY_LIGHTER, isLockable, isOnSurface, isRuleLocked, requiredItems } from '../core/compile';
import { LOCK_LABEL, formatAnswer, normalizeAnswer } from '../core/locks';
import type { SolveResult, SolveStep } from '../core/solver';
import type { LockDef, ObjectDef, Project, Rule } from '../core/types';
import { attachGraphCanvas, svgEl, type GraphCanvas, type GraphCamera } from './graphCanvas';

/**
 * 謎題流程圖：用圖看整個謎題「什麼東西打開什麼」。
 * 從「開始」出發，越往右越晚才會解開：房間 → 房間裡的鎖 / 道具 → 用道具打開的鎖 → 鎖後面的房間……
 * 每個密碼鎖會試著找出線索放在哪裡（線索文字、時鐘、信、手寫紙條的內容和答案相同）。
 */

export interface FlowNode {
  id: string;
  kind: 'start' | 'room' | 'lock' | 'item' | 'door' | 'end';
  title: string;
  sub: string;
  /** 第三行（密碼鎖的線索在哪裡） */
  note?: string;
  /** 有問題時（例如密碼找不到線索）顯示成提醒的樣子 */
  warn?: boolean;
  scene?: string;
  object?: string;
  /** 道具的格子：是哪個道具 */
  item?: string;
}
/**
 * 連線：contains = 打開後裡面有、opens = 用道具打開（或進階規則打開）、goes = 通往房間、turn = 左右轉、combines = 組合成。
 * rules = 這條線是哪些進階規則造成的；combo = 哪個道具組合
 */
export interface FlowEdge { from: string; to: string; kind: 'contains' | 'opens' | 'goes' | 'turn' | 'combines'; rules?: string[]; combo?: string }

const NODE_W = 180, NODE_H = 66, GAP_X = 70, GAP_Y = 18, PAD = 24;
/** 字太長就截斷（滑鼠移上去可以看到完整的字） */
const cut = (s: string, n: number) => ([...s].length > n ? `${[...s].slice(0, n - 1).join('')}…` : s);
const ICON: Record<FlowNode['kind'], string> = { start: '▶', room: '🏠', lock: '🔒', item: '🔑', door: '🚪', end: '🏁' };

/** 只留下文字和數字（去掉空白、斜線、標點），比對用 */
const plain = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * 找出密碼的線索在哪裡。答案可以是一個線索直接寫出來，也可以由好幾個線索拼起來
 * （例如牆上的「7」「4」「2」拼成 742、兩個箱子裡的「19」「85」拼成 1985、「12/06」拆成 12 和 06）。
 * 會看：線索文字、時鐘的時間、信和手寫紙條的內容。找不到回傳空陣列。
 */
function findClues(project: Project, lock: LockDef): ObjectDef[] {
  if (lock.answerHash || lock.type === 'sequence') return [];
  const answer = plain(normalizeAnswer(lock, lock.answer));
  if (!answer) return [];
  const pieces: { text: string; o: ObjectDef }[] = [];
  for (const o of project.scenes.flatMap(s => s.objects)) {
    if (o.kind === 'clock') { pieces.push({ text: (o.props?.time ?? '').replace(':', ''), o }); continue; }
    const text = o.kind === 'clue' ? o.props?.text : o.kind === 'letter' || o.kind === 'note' ? o.message : undefined;
    if (!text) continue;
    // 一段文字裡直接寫著整個答案
    if (plain(text).includes(answer) || plain(text).includes(plain(formatAnswer(lock)))) return [o];
    pieces.push({ text: plain(text), o });
    // 用符號隔開的幾段（12/06 → 12、06）；長的文字只看兩個字以上的段落，避免每個字都算
    for (const part of text.normalize('NFKC').toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
      if (part && part !== plain(text) && (o.kind === 'clue' || part.length >= 2)) pieces.push({ text: part, o });
    }
  }
  // 用最少的段落把答案從頭拼到尾
  const best: (ObjectDef[] | null)[] = [[], ...Array<null>(answer.length).fill(null)];
  for (let i = 0; i < answer.length; i++) {
    const so = best[i];
    if (!so) continue;
    for (const p of pieces) {
      if (!p.text || !answer.startsWith(p.text, i)) continue;
      const j = i + p.text.length, next = [...so, p.o];
      if (!best[j] || best[j]!.length > next.length) best[j] = next;
    }
  }
  return best[answer.length] ?? [];
}

/** 鎖的說明：第一行是怎麼開，第二行是線索在哪裡 */
function lockSub(project: Project, o: ObjectDef): { sub: string; note?: string; warn?: boolean } {
  if (isRuleLocked(o)) {
    const clock = project.scenes.flatMap(s => s.objects).find(x => x.opens === o.id && x.lock);
    return { sub: clock ? `由「${clock.name}」打開` : '由進階規則打開' };
  }
  if (o.requires != null) {
    if (o.requires === ANY_LIGHTER) return { sub: '需要任何一個打火機', warn: !requiredItems(project, o).length };
    const item = project.items.find(i => i.id === o.requires);
    return { sub: item ? `需要「${item.name}」` : '還沒選鑰匙', warn: !item };
  }
  const lock = o.lock!;
  if (lock.type === 'sequence') {
    const names = lock.answer.split(',').filter(Boolean).map(id => project.scenes.flatMap(s => s.objects).find(x => x.id === id)?.name.replace('色按鈕', '') ?? '?');
    return { sub: `依序按 ${names.join('→')}` };
  }
  const clues = findClues(project, lock);
  const label = (c: ObjectDef) => (c.kind === 'clue' ? `「${c.props?.text}」` : c.name);
  return {
    sub: `${LOCK_LABEL[lock.type]} ${formatAnswer(lock)}`,
    note: clues.length ? `線索：${[...new Set(clues.map(label))].join(' ')}` : '⚠ 找不到線索',
    warn: !clues.length,
  };
}

export function buildFlow(project: Project): { nodes: FlowNode[]; edges: FlowEdge[] } {
  const nodes = new Map<string, FlowNode>();
  const edges: FlowEdge[] = [];
  const add = (n: FlowNode) => { if (!nodes.has(n.id)) nodes.set(n.id, n); return n.id; };
  const objects = new Map(project.scenes.flatMap(s => s.objects.map(o => [o.id, o] as const)));
  const sceneOf = new Map(project.scenes.flatMap(s => s.objects.map(o => [o.id, s.id] as const)));
  const roomId = (id: string) => `room:${id}`;

  add({ id: 'start', kind: 'start', title: '開始', sub: '' });
  for (const s of project.scenes) add({ id: roomId(s.id), kind: 'room', title: sceneLabel(project, s), sub: `${s.dark ? '停電｜' : ''}${s.objects.length} 個物件`, scene: s.id });
  edges.push({ from: 'start', to: roomId(project.meta.startScene), kind: 'goes' });

  /** 這個物件在流程圖上是哪一格（沒有就是 null：擺飾、線索這些不畫） */
  const nodeOf = (o: ObjectDef): string | null => {
    const at = { scene: sceneOf.get(o.id), object: o.id };
    if (o.gives) {
      const item = project.items.find(i => i.id === o.gives);
      const sub = o.kind === 'hotspot' ? '藏在暗格' : item?.icon === 'flashlight' ? '手電筒' : item?.icon === 'lighter' ? '打火機' : item?.icon === 'magnifier' ? '放大鏡' : '撿起來';
      return add({ id: `item:${o.gives}`, kind: 'item', title: item?.name ?? o.name, sub, ...at, item: o.gives });
    }
    if (o.ending) return add({ id: `obj:${o.id}`, kind: 'end', title: o.name, sub: '通關', ...at });
    if (isLockable(o)) return add({ id: `obj:${o.id}`, kind: (o.goto ? 'door' : 'lock'), title: o.name, ...lockSub(project, o), ...at });
    if (o.goto) return add({ id: `obj:${o.id}`, kind: 'door', title: o.name, sub: '沒有上鎖', ...at });
    return null;
  };

  for (const s of project.scenes) {
    for (const o of s.objects) {
      const me = nodeOf(o);
      if (!me) continue;
      // 放在有鎖的箱子裡 → 從箱子連過來；否則從房間連過來
      // 暗格貼在箱子外面，不用等箱子打開：從箱子所在的地方開始找
      let holder: string | null = null;
      let first = o.parent && !o.onTop ? objects.get(o.parent) : undefined;
      if (first && isOnSurface(o)) first = first.parent ? objects.get(first.parent) : undefined;
      for (let p = first; p && !holder; p = p.parent ? objects.get(p.parent) : undefined) {
        if (isLockable(p)) holder = nodeOf(p);
      }
      edges.push({ from: holder ?? roomId(s.id), to: me, kind: 'contains' });
      for (const need of requiredItems(project, o)) edges.push({ from: `item:${need}`, to: me, kind: 'opens' });
      if (o.goto && project.scenes.some(x => x.id === o.goto)) edges.push({ from: me, to: roomId(o.goto), kind: 'goes' });
    }
    for (const side of ['left', 'right'] as const) {
      const to = s.exits?.[side];
      if (to && project.scenes.some(x => x.id === to)) edges.push({ from: roomId(s.id), to: roomId(to), kind: 'turn' });
    }
  }
  // 道具組合：兩個材料 → 組合出來的道具（組合出來的道具不在房間裡，自己一格）
  for (const c of project.combos ?? []) {
    const item = project.items.find(i => i.id === c.result);
    if (item) add({ id: `item:${item.id}`, kind: 'item', title: item.name, sub: '組合出來的', item: item.id });
  }
  for (const c of project.combos ?? []) {
    for (const from of [c.a, c.b]) edges.push({ from: `item:${from}`, to: `item:${c.result}`, kind: 'combines', combo: c.id });
  }
  // 進階規則打開的東西：從規則用到的物件連過來（例如兩個燭台 → 門）；
  // 條件是變數的話，往回找是哪些物件會改變這個變數；「組合兩個道具」的規則從那兩個道具連過來
  const objectNode = (id: string) => { const o = objects.get(id); return o ? nodeOf(o) : null; };
  const sourcesOf = (r: Rule): string[] => [
    ...('target' in r.when ? [objectNode(r.when.target)] : []),
    ...(r.when.event === 'items.combined' ? [`item:${r.when.a}`, `item:${r.when.b}`] : []),
    ...(r.if ?? []).map(c => (c.type === 'objectState' ? objectNode(c.target) : null)),
  ].filter((x): x is string => !!x);
  const feeds = (name: string) => project.rules.filter(r => r.then.some(a => (a.action === 'variable.add' || a.action === 'variable.set') && a.name === name));
  for (const r of project.rules) {
    const vars = [...(r.when.event === 'variable.changed' ? [r.when.name] : []), ...(r.if ?? []).flatMap(c => (c.type === 'variable' ? [c.name] : []))];
    const feeders = vars.flatMap(feeds);
    const from = [...sourcesOf(r).map(node => ({ node, rules: [r.id] })),
      ...feeders.flatMap(f => sourcesOf(f).map(node => ({ node, rules: [r.id, f.id] })))];
    for (const a of r.then) {
      if (a.action !== 'object.setState' || a.state !== 'open') continue;
      const to = objectNode(a.target);
      if (!to) continue;
      for (const f of from) if (f.node !== to) edges.push({ from: f.node, to, kind: 'opens', rules: f.rules });
    }
  }
  // 時鐘轉到正確時間 → 打開的東西
  for (const o of objects.values()) {
    const from = o.opens && o.lock ? nodeOf(o) : null, target = o.opens ? objects.get(o.opens) : undefined;
    const to = target ? nodeOf(target) : null;
    if (from && to) edges.push({ from, to, kind: 'opens' });
  }
  // 同一條線只畫一次（一把鑰匙同時在清單裡兩次、兩條規則都從燭台連到門之類）；規則合在一起，刪線時才知道全部是哪些
  const merged = new Map<string, FlowEdge>();
  for (const e of edges) {
    if (!nodes.has(e.from) || !nodes.has(e.to)) continue;
    const key = `${e.from}>${e.to}`, had = merged.get(key);
    if (!had) merged.set(key, { ...e, ...(e.rules ? { rules: [...e.rules] } : {}) });
    else if (e.rules) had.rules = [...new Set([...(had.rules ?? []), ...e.rules])];
  }
  return { nodes: [...nodes.values()], edges: [...merged.values()] };
}

/**
 * 最快的破關路線會經過哪些格子、哪些線（用可通關檢查器找到的最短步驟）。
 * order = 第幾個碰到這一格，畫在格子右上角。
 */
function fastestPath(project: Project, nodes: FlowNode[], edges: FlowEdge[], steps: SolveStep[]) {
  const has = new Set(nodes.map(n => n.id));
  const objects = new Map(project.scenes.flatMap(s => s.objects.map(o => [o.id, o] as const)));
  const sceneOf = new Map(project.scenes.flatMap(s => s.objects.map(o => [o.id, s.id] as const)));
  const order = new Map<string, number>();
  const visit = (id: string) => { if (has.has(id) && !order.has(id)) order.set(id, order.size + 1); };
  /** 真的走過的房間切換「A>B」；左右轉另外記，才分得出是轉過去還是走門過去 */
  const moves = new Set<string>(), turns = new Set<string>();
  visit('start');
  let here = project.meta.startScene;
  visit(`room:${here}`);
  for (const st of steps) {
    if (st.scene !== here) { moves.add(`${here}>${st.scene}`); here = st.scene; visit(`room:${here}`); }
    if (st.kind === 'turn') {
      turns.add(`${st.scene}>${st.to}`);
      moves.add(`${st.scene}>${st.to}`);
      here = st.to;
      visit(`room:${here}`);
      continue;
    }
    if (st.kind === 'combine') {
      const made = project.combos?.find(c => (c.a === st.a && c.b === st.b) || (c.a === st.b && c.b === st.a));
      if (made) visit(`item:${made.result}`);
      continue;
    }
    const o = objects.get(st.object);
    if (o) visit(o.gives ? `item:${o.gives}` : `obj:${o.id}`);
  }
  const on = (e: FlowEdge): boolean => {
    if (!order.has(e.from) || !order.has(e.to)) return false;
    const to = e.to.slice('room:'.length);
    if (e.kind === 'turn') return turns.has(`${e.from.slice('room:'.length)}>${to}`);
    if (e.kind === 'goes' && e.from !== 'start') return moves.has(`${sceneOf.get(e.from.slice('obj:'.length))}>${to}`);
    return true;
  };
  return { order, links: new Set(edges.filter(on)) };
}

/** 流程圖上可以做的事（由編輯器處理，改完後重畫整張圖） */
export interface FlowHandlers {
  /** 點一格：跳到那個房間 / 物件 */
  onOpen(scene: string, object?: string): void;
  /** 從 from 格右邊的圓點拉一條線到 to 格 */
  onConnect?(from: FlowNode, to: FlowNode): void;
  /** 這條線可不可以點（點了問要不要拿掉）；不能點的線滑過去沒有反應 */
  canEdit?(edge: FlowEdge): boolean;
  onEdge?(edge: FlowEdge): void;
}

/** 畫面的縮放與位置（改完重畫時維持原本看的地方） */
export type FlowCamera = GraphCamera;

/** 可以從這一格拉線出去：開始、道具、鎖、門（房間和通關不行） */
const CAN_LINK_FROM = new Set<FlowNode['kind']>(['start', 'item', 'lock', 'door']);

export interface FlowView {
  svg: SVGSVGElement;
  /** 目前的縮放與位置 */
  readonly camera: FlowCamera;
  warnings: number;
  /** 最快破關要幾步；走不通或謎題太大時是 null */
  fastest: number | null;
  /** 縮放到剛好看得到整張圖（要等放進畫面後才量得到大小） */
  fit(): void;
  /** 拖過的格子回到自動排好的位置 */
  relayout(): void;
}

/**
 * 畫出流程圖。滾輪放大縮小、按住空白處拖曳移動畫面、格子可以拖曳換位置。
 * moved：拖過的格子位置（由編輯器保管，關掉再打開還在）；onOpen(scene, object) 在點一格時呼叫。
 */
export function renderFlowMap(project: Project, solved: SolveResult | null, moved: Map<string, { x: number; y: number }>,
  handlers: FlowHandlers, camera?: FlowCamera): FlowView {
  const { onOpen } = handlers;
  const { nodes, edges } = buildFlow(project);
  // 先找出玩家到得了哪些格子（從「開始」一步一步走）
  const reach = new Map<string, number>([['start', 0]]);
  const queue = ['start'];
  while (queue.length) {
    const id = queue.shift()!;
    for (const e of edges) if (e.from === id && !reach.has(e.to)) { reach.set(e.to, reach.get(id)! + 1); queue.push(e.to); }
  }
  // 第幾欄：一定排在它需要的所有東西右邊（例如門排在鑰匙右邊）。
  // 走回已經去過的房間的線不算（不然會繞圈圈）；最多重算格子數那麼多次，鑰匙鎖在自己箱子裡這種繞圈也會停下來
  const forward = edges.filter(e => !(e.to.startsWith('room:') && (reach.get(e.to) ?? Infinity) <= (reach.get(e.from) ?? Infinity)));
  const depth = new Map<string, number>([['start', 0]]);
  for (let round = 0, changed = true; changed && round < nodes.length; round++) {
    changed = false;
    for (const e of forward) {
      const from = depth.get(e.from);
      if (from === undefined || !reach.has(e.to)) continue;
      if ((depth.get(e.to) ?? -1) < from + 1) { depth.set(e.to, from + 1); changed = true; }
    }
  }
  const maxDepth = Math.max(0, ...depth.values());
  const columns = new Map<number, FlowNode[]>();
  for (const n of nodes) {
    const d = depth.get(n.id) ?? maxDepth + 1;
    columns.set(d, [...(columns.get(d) ?? []), n]);
  }
  const auto = new Map<string, { x: number; y: number }>();
  const tallest = Math.max(...[...columns.values()].map(c => c.length));
  const height = PAD * 2 + tallest * (NODE_H + GAP_Y) - GAP_Y;
  for (const [d, col] of columns) {
    const top = (height - (col.length * (NODE_H + GAP_Y) - GAP_Y)) / 2;   // 每一欄垂直置中
    col.forEach((n, i) => auto.set(n.id, { x: PAD + d * (NODE_W + GAP_X), y: top + i * (NODE_H + GAP_Y) }));
  }
  const pos = new Map([...auto].map(([id, p]) => [id, { ...(moved.get(id) ?? p) }]));

  const fast = solved?.status === 'solvable' ? fastestPath(project, nodes, edges, solved.steps) : null;

  const el = svgEl;
  const svg = el('svg', { class: `ed-flow${fast ? ' has-fast' : ''}` });
  const defs = el('defs', {});
  for (const [id, cls] of [['ed-flow-arrow', 'ed-flow-head'], ['ed-flow-arrow-fast', 'ed-flow-head fast']]) {
    const marker = el('marker', { id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto' });
    marker.append(el('path', { d: 'M0,0 L10,5 L0,10 z', class: cls }));
    defs.append(marker);
  }
  // world = 整張圖；放大縮小、移動畫面都只改它的 transform
  const world = el('g', {});
  svg.append(defs, world);

  // 最快路線的線畫在最上面，才不會被其他線蓋住
  // 可以點的線：上面再疊一條看不見的粗線，比較好點（滑過去時原本的線變粗）
  // 移動、縮放畫面（下面建好格子後才接上）；拖曳過就不算點擊
  let canvas: GraphCanvas | undefined;
  const dragged = () => !!canvas?.dragged;
  const links = [...edges].sort((a, b) => Number(fast?.links.has(a) ?? false) - Number(fast?.links.has(b) ?? false))
    .map(e => {
      const isFast = !!fast?.links.has(e);
      const path = el('path', { 'marker-end': `url(#${isFast ? 'ed-flow-arrow-fast' : 'ed-flow-arrow'})` });
      world.append(path);
      let hit: SVGPathElement | undefined;
      if (handlers.onEdge && handlers.canEdit?.(e)) {
        hit = el('path', { class: 'ed-flow-hit', 'data-from': e.from, 'data-to': e.to });
        const tip = el('title', {});
        tip.textContent = '點一下可以拿掉這條線';
        hit.append(tip);
        hit.addEventListener('pointerenter', () => path.classList.add('hover'));
        hit.addEventListener('pointerleave', () => path.classList.remove('hover'));
        hit.addEventListener('click', () => { if (!dragged()) handlers.onEdge!(e); });
        world.append(hit);
      }
      return { e, path, hit, isFast };
    });
  const drawLink = ({ e, path, hit, isFast }: typeof links[number]) => {
    const a = pos.get(e.from)!, b = pos.get(e.to)!;
    const ahead = b.x > a.x + NODE_W / 2;
    // 往右的線：從右邊出、左邊進；往回的線（回到前面的房間、或格子被拖到左邊）從下面繞
    const x1 = ahead ? a.x + NODE_W : a.x + NODE_W / 2, y1 = ahead ? a.y + NODE_H / 2 : a.y + NODE_H;
    const x2 = ahead ? b.x : b.x + NODE_W / 2, y2 = ahead ? b.y + NODE_H / 2 : b.y + NODE_H;
    const bend = Math.max(GAP_X / 2, (x2 - x1) / 3);
    path.setAttribute('d', ahead
      ? `M${x1},${y1} C${x1 + bend},${y1} ${x2 - bend},${y2} ${x2},${y2}`
      : `M${x1},${y1} C${x1},${y1 + 40} ${x2},${y2 + 40} ${x2},${y2}`);
    path.setAttribute('class', `ed-flow-link ${e.kind}${ahead ? '' : ' back'}${isFast ? ' fast' : ''}${hit ? ' editable' : ''}`);
    hit?.setAttribute('d', path.getAttribute('d')!);
  };
  links.forEach(drawLink);

  let warnings = 0;
  const groups = new Map<string, SVGGElement>();
  for (const n of nodes) {
    const lost = !reach.has(n.id);
    if (n.warn || lost) warnings++;
    const step = fast?.order.get(n.id);
    const g = el('g', { class: `ed-flow-node ${n.kind}${n.warn ? ' warn' : ''}${lost ? ' lost' : ''}${step ? ' fast' : ''}`, 'data-id': n.id });
    g.append(el('rect', { width: NODE_W, height: NODE_H, rx: 10 }));
    const lines = n.note ? [20, 38, 54] : [26, 46];
    g.append(el('text', { x: 12, y: lines[0], class: 'ed-flow-title' }, `${ICON[n.kind]} ${cut(n.title, step ? 10 : 11)}`));
    g.append(el('text', { x: 12, y: lines[1], class: 'ed-flow-sub' }, lost ? '⚠ 玩家到不了這裡' : cut(n.sub, 16)));
    if (n.note && !lost) g.append(el('text', { x: 12, y: lines[2], class: `ed-flow-note${n.warn ? ' warn' : ''}` }, cut(n.note, 16)));
    // 最快路線上的格子：右上角標出第幾個
    if (step) g.append(el('circle', { cx: NODE_W - 4, cy: 4, r: 11, class: 'ed-flow-step' }), el('text', { x: NODE_W - 4, y: 8, class: 'ed-flow-step-num' }, String(step)));
    const tip = el('title', {});
    tip.textContent = [n.title, n.sub, n.note].filter(Boolean).join('\n');
    g.append(tip);
    if (n.scene) g.addEventListener('click', ev => { if (!dragged() && !(ev.target as Element).classList.contains('ed-flow-port')) onOpen(n.scene!, n.object); });
    // 右邊的圓點：按住拉到另一格，設定「什麼打開什麼」
    if (handlers.onConnect && CAN_LINK_FROM.has(n.kind)) {
      const port = el('circle', { cx: NODE_W, cy: NODE_H / 2, r: 7, class: 'ed-flow-port' });
      const portTip = el('title', {});
      portTip.textContent = '按住拉到另一格：設定「這個打開那個」';
      port.append(portTip);
      g.append(port);
    }
    world.append(g);
    groups.set(n.id, g);
  }
  const placeNode = (id: string) => { const p = pos.get(id)!; groups.get(id)!.setAttribute('transform', `translate(${p.x},${p.y})`); };
  nodes.forEach(n => placeNode(n.id));

  // ---------- 放大縮小、移動畫面、拖曳格子（graphCanvas.ts）、拉線 ----------
  const nodeAt = (cx: number, cy: number) => {
    const id = document.elementFromPoint(cx, cy)?.closest('.ed-flow-node')?.getAttribute('data-id');
    return id ? nodes.find(n => n.id === id) : undefined;
  };

  /** 從圓點拉線：跟著滑鼠畫一條虛線，放開在別的格子上就交給編輯器 */
  const startLink = (from: FlowNode, e: PointerEvent) => {
    e.stopPropagation();
    const a = pos.get(from.id)!;
    const line = el('path', { class: 'ed-flow-drag' });
    world.append(line);
    svg.classList.add('linking');
    let over: SVGGElement | undefined;
    const move = (ev: PointerEvent) => {
      const p = canvas!.toWorld(ev.clientX, ev.clientY);
      const x1 = a.x + NODE_W, y1 = a.y + NODE_H / 2;
      line.setAttribute('d', `M${x1},${y1} C${x1 + 40},${y1} ${p.x - 40},${p.y} ${p.x},${p.y}`);
      const target = nodeAt(ev.clientX, ev.clientY);
      const g = target && target.id !== from.id ? groups.get(target.id) : undefined;
      if (g !== over) { over?.classList.remove('link-target'); g?.classList.add('link-target'); over = g; }
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      line.remove();
      over?.classList.remove('link-target');
      svg.classList.remove('linking');
      canvas!.markDragged();     // 放開時的 click 不要當成點格子
      const target = ev.type === 'pointerup' ? nodeAt(ev.clientX, ev.clientY) : undefined;
      if (target && target.id !== from.id) handlers.onConnect!(from, target);
    };
    move(e);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  canvas = attachGraphCanvas({
    svg, world, pos, nodeW: NODE_W, nodeH: NODE_H, nodeClass: 'ed-flow-node', camera, bottomRoom: 40,
    onNodeMoved: id => {
      moved.set(id, pos.get(id)!);
      placeNode(id);
      links.filter(l => l.e.from === id || l.e.to === id).forEach(drawLink);
    },
    intercept: e => {
      const t = e.target as Element;
      if (t.classList.contains('ed-flow-port')) {
        const from = nodes.find(n => n.id === t.closest('.ed-flow-node')?.getAttribute('data-id'));
        if (from) { startLink(from, e); return true; }
      }
      return t.classList.contains('ed-flow-hit');
    },
  });
  const relayout = () => {
    moved.clear();
    for (const [id, p] of auto) pos.set(id, { ...p });
    nodes.forEach(n => placeNode(n.id));
    links.forEach(drawLink);
    canvas!.fit();
  };

  return { svg, get camera() { return { ...canvas!.view }; }, warnings, fastest: fast ? solved!.steps.length : null, fit: canvas.fit, relayout };
}
