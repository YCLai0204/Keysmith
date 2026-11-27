import { sceneLabel } from './chapters';
import { allObjects, gatesContents, isLockable, isOnSurface, isReusable, opensOnClick } from './compile';
import { GameEngine, type EngineSnapshot } from './engine';
import { comboMaking } from './items';
import { LOCK_LABEL, answerProblem, formatAnswer } from './locks';
import type { ObjectDef, Project, Trigger } from './types';

/**
 * 可通關檢查器：電腦自己把謎題「玩一遍」。
 * 從開始的狀態出發，試遍玩家能做的每一件事（點物件、輸入正確密碼、用道具、左右轉），
 * 記下每一種遊戲進度，直到找到通關、或所有走法都試完。
 * 假設玩家知道所有密碼（這裡檢查的是「流程走不走得通」，不是「線索夠不夠清楚」）。
 *
 * 傳送按鈕（點了只會前往另一個房間的東西，例如機關展示館的目錄）會讓每個房間都只差一兩步，
 * 要試的走法暴增；所以先不按傳送按鈕、只走門和左右轉向試一次，找到通關就用這個（走得通就是真的走得通）；
 * 找不到才連傳送按鈕一起試。
 * 不按傳送按鈕試完之後，找「會卡死的走法」時再把傳送按鈕算進去（在每個進度按一下傳送按鈕，看會到哪個進度），
 * 不然按傳送按鈕就能離開的地方會被誤認成卡死。
 */

/** 玩家的一個動作 */
export type SolveStep =
  | { kind: 'click'; scene: string; object: string }
  | { kind: 'lock'; scene: string; object: string }
  | { kind: 'use'; scene: string; object: string; item: string }
  | { kind: 'turn'; scene: string; side: 'left' | 'right'; to: string }
  | { kind: 'combine'; scene: string; a: string; b: string };

export interface SolveResult {
  /** solvable = 找到通關的走法；stuck = 怎麼走都沒辦法通關；tooBig = 謎題太大，沒有檢查完 */
  status: 'solvable' | 'stuck' | 'tooBig';
  /** 最短的破關步驟（solvable 時才有） */
  steps: SolveStep[];
  /** 有些走法會卡住、再也沒辦法通關時，到達卡住狀態的最短步驟 */
  deadEnd?: SolveStep[];
  /** 卡關的原因（stuck 時才有），給製作者看的說明 */
  reasons: { text: string; scene?: string; object?: string }[];
  /** 試過幾種遊戲進度 */
  explored: number;
}

/** 最多試幾種遊戲進度；超過就當作「謎題太大」，避免編輯器卡住 */
const MAX_STATES = 4000;

interface Node {
  snap: EngineSnapshot;
  parent: number;
  step: SolveStep | null;
  /** 從這個進度做一個動作就會通關 */
  wins: boolean;
  next: number[];
}

export function solveProject(project: Project): SolveResult {
  const engine = new GameEngine(project);
  const teleports = teleportObjects(engine);
  if (teleports.size) {
    const fast = search(project, teleports, TELEPORT_FULL_STATES);
    if (fast.status === 'solvable') return fast;
  }
  return search(project, new Set());
}

/**
 * 傳送按鈕：點了只會前往別的房間（每一條「被點時」的規則都沒有條件、只有「前往房間」），
 * 不會改變任何東西
 */
function teleportObjects(engine: GameEngine): Set<string> {
  const byTarget = new Map<string, boolean>();
  for (const r of engine.rules) {
    if (r.when.event !== 'object.clicked') continue;
    const pure = !r.if?.length && r.then.length > 0 && r.then.every(a => a.action === 'scene.goto');
    byTarget.set(r.when.target, (byTarget.get(r.when.target) ?? true) && pure);
  }
  return new Set([...byTarget].filter(([, pure]) => pure).map(([id]) => id));
}

/**
 * 有傳送按鈕的謎題：找到通關後，最多試到這麼多種進度；試得完才找會卡死的走法，
 * 試不完（例如機關展示館，31 個房間）就只回報通關的走法，不然編輯器每改一次規則都要卡一下
 */
const TELEPORT_FULL_STATES = 250;

/**
 * 從開始的狀態一步一步試；skip = 這次不點的物件（傳送按鈕），找卡死的走法時再算進去；
 * fullLimit = 已經找到通關時，最多試到幾種進度（超過就不找會卡死的走法）
 */
function search(project: Project, skip: Set<string>, fullLimit = MAX_STATES): SolveResult {
  const engine = new GameEngine(project);
  let ended = false;
  engine.on(e => { if (e.type === 'end') ended = true; });
  const objects = new Map(allObjects(project).map(o => [o.id, o]));
  const sceneOf = new Map(project.scenes.flatMap(s => s.objects.map(o => [o.id, s.id] as const)));
  const rules = engine.rules;
  // 進階規則有用到的物件（例如「兩個燭台都點著才開門」的燭台），可通關檢查就要試
  const usedByRules = new Set(project.rules.flatMap(r => [
    'target' in r.when ? r.when.target : '',
    ...(r.if ?? []).flatMap(c => (c.type === 'objectState' ? [c.target] : [])),
  ]));

  // 點了會發生事情的物件（有規則等著「被點」）；沙發、畫、牆上的字這些點了沒反應，不用試（房間多的時候省很多時間）
  const clickRules = rules.filter(r => r.when.event === 'object.clicked');
  const clickAny = clickRules.some(r => !('target' in r.when) || !r.when.target);
  const clickable = new Set(clickRules.map(r => ('target' in r.when ? r.when.target : '')));
  // 沒上鎖、裡面沒東西的有蓋箱子（擺著好看的酒桶、木條箱）：打開了也沒差，不用試
  for (const o of objects.values()) {
    if (opensOnClick(o) && !usedByRules.has(o.id) && ![...objects.values()].some(c => c.parent === o.id && !c.onTop && !isOnSurface(c))) clickable.delete(o.id);
  }
  // 撿了也用不到的道具（沒有鎖、組合、規則要它，例如放大鏡、手電筒、彩蛋的紀念品）：撿不撿都不影響能不能通關，不用試
  // （每多一個可撿可不撿的東西，要試的進度就多一倍）。規則寫「用任何道具」時每個道具都可能有用，就不省
  const anyItem = rules.some(r => r.when.event === 'item.used' && !r.when.item);
  const neededItems = new Set(rules.flatMap(r => [
    ...(r.when.event === 'item.used' ? [r.when.item] : r.when.event === 'items.combined' ? [r.when.a, r.when.b] : []),
    ...(r.if ?? []).flatMap(c => (c.type === 'hasItem' ? [c.item] : [])),
  ]));
  if (!anyItem) {
    for (const o of objects.values()) {
      if (!o.gives || neededItems.has(o.gives) || o.ending || o.lock || o.requires || o.goto || usedByRules.has(o.id)) continue;
      if ([...objects.values()].some(c => c.parent === o.id)) continue;
      // 這個物件被點時只有撿起來的規則（沒有別的規則等著它被點、被打開、被拿走）
      if (rules.some(r => 'target' in r.when && r.when.target === o.id && !r.id.startsWith(`auto_${o.id}_`))) continue;
      clickable.delete(o.id);
    }
  }

  /** 玩家碰得到這個物件：沒被拿走，而且不在還鎖著的箱子裡 */
  const reachable = (o: ObjectDef): boolean => {
    if (engine.stateOf(o.id) === 'taken') return false;
    const parent = o.parent ? objects.get(o.parent) : undefined;
    if (!parent) return true;
    if (isOnSurface(o)) return reachable(parent);      // 暗格貼在外面，箱子鎖著也碰得到
    if (gatesContents(parent) && !o.onTop && engine.stateOf(parent.id) !== 'open') return false;   // 放在上面的不用等打開
    return reachable(parent);
  };

  /** 在目前進度下玩家可以做的動作 */
  const moves = (): { step: SolveStep; run: () => void }[] => {
    const scene = project.scenes.find(s => s.id === engine.scene);
    if (!scene) return [];
    const list: { step: SolveStep; run: () => void }[] = [];
    const fire = (t: Trigger) => () => { engine.trigger(t); };
    for (const o of scene.objects) {
      if (!reachable(o)) continue;
      if (!skip.has(o.id) && (clickAny || clickable.has(o.id))) list.push({ step: { kind: 'click', scene: scene.id, object: o.id }, run: fire({ event: 'object.clicked', target: o.id }) });
      if (o.lock && o.lock.type !== 'sequence' && !engine.isSolved(o.id) && !o.lock.answerHash && !answerProblem(o.lock)) {
        const answer = o.lock.answer;
        list.push({ step: { kind: 'lock', scene: scene.id, object: o.id }, run: () => { engine.submitLock(o.id, answer); } });
      }
      // 只試有規則會用到的道具；點燭台只是讓房間變亮，不影響能不能通關，不用試（不然燭台一多要試的走法會暴增）
      for (const item of o.kind === 'candle' && !usedByRules.has(o.id) ? [] : engine.inventory) {
        const useful = rules.some(r => r.when.event === 'item.used' && r.when.target === o.id && (r.when.item === item || !r.when.item));
        if (useful) list.push({ step: { kind: 'use', scene: scene.id, object: o.id, item }, run: fire({ event: 'item.used', item, target: o.id }) });
      }
    }
    // 按鈕順序鎖：用到的按鈕都在這個房間、碰得到，就能依序按下（鎖本身可以在別的房間）
    for (const o of objects.values()) {
      const lock = o.lock;
      if (lock?.type !== 'sequence' || engine.isSolved(o.id) || lock.answerHash || answerProblem(lock)) continue;
      const ids = lock.answer.split(',');
      const here = ids.every(id => { const b = objects.get(id); return b && sceneOf.get(id) === scene.id && reachable(b); });
      if (here) list.push({ step: { kind: 'lock', scene: scene.id, object: o.id }, run: () => { for (const id of ids) engine.press(id); } });
    }
    for (const side of ['left', 'right'] as const) {
      const to = scene.exits?.[side];
      if (to && project.scenes.some(s => s.id === to)) list.push({ step: { kind: 'turn', scene: scene.id, side, to }, run: () => engine.goto(to) });
    }
    // 背包裡的兩個道具：有規則會用到這一組才試（道具組合、或進階規則的「組合了兩個道具」）
    const inv = engine.inventory;
    for (let i = 0; i < inv.length; i++) {
      for (let j = i + 1; j < inv.length; j++) {
        const [a, b] = inv[i] < inv[j] ? [inv[i], inv[j]] : [inv[j], inv[i]];
        if (rules.some(r => r.when.event === 'items.combined' && r.when.a === a && r.when.b === b)) {
          list.push({ step: { kind: 'combine', scene: scene.id, a, b }, run: () => { engine.combine(a, b); } });
        }
      }
    }
    return list;
  };

  const keyOf = (s: EngineSnapshot) =>
    `${s.scene}|${[...s.inventory].sort().join(',')}|${s.states.map(([k, v]) => `${k}=${v}`).join(',')}|${[...s.solved].sort().join(',')}|${(s.vars ?? []).map(([k, v]) => `${k}=${v}`).join(',')}`;

  const nodes: Node[] = [{ snap: engine.snapshot(), parent: -1, step: null, wins: false, next: [] }];
  const seen = new Map<string, number>([[keyOf(nodes[0].snap), 0]]);
  let winNode = -1, winStep: SolveStep | null = null, tooBig = false;
  // 玩家拿到過的道具、打開過的物件、去過的房間（卡關時用來找原因）
  const gotItems = new Set<string>(), opened = new Set<string>(), visited = new Set<string>([engine.scene]);

  /** 從開始走到第 i 種進度的步驟 */
  const pathTo = (i: number): SolveStep[] => {
    const steps: SolveStep[] = [];
    for (let n = i; n > 0; n = nodes[n].parent) steps.unshift(nodes[n].step!);
    return steps;
  };

  for (let i = 0; i < nodes.length; i++) {
    if (nodes.length > (winNode >= 0 ? fullLimit : MAX_STATES)) { tooBig = true; break; }
    engine.restore(nodes[i].snap);
    for (const m of moves()) {
      engine.restore(nodes[i].snap);
      ended = false;
      m.run();
      if (ended) {
        nodes[i].wins = true;
        if (winNode < 0) { winNode = i; winStep = m.step; }
        continue;
      }
      const snap = engine.snapshot();
      const key = keyOf(snap);
      let j = seen.get(key);
      if (j === undefined) {
        j = nodes.length;
        seen.set(key, j);
        nodes.push({ snap, parent: i, step: m.step, wins: false, next: [] });
        for (const it of snap.inventory) gotItems.add(it);
        for (const [id, st] of snap.states) if (st === 'open') opened.add(id);
        visited.add(snap.scene);
      }
      if (j !== i) nodes[i].next.push(j);
    }
  }

  if (tooBig) {
    return { status: winNode >= 0 ? 'solvable' : 'tooBig', steps: winNode >= 0 ? [...pathTo(winNode), winStep!] : [], reasons: [], explored: nodes.length };
  }

  if (winNode < 0) {
    return { status: 'stuck', steps: [], reasons: explainStuck(project, objects, sceneOf, gotItems, opened, visited), explored: nodes.length };
  }

  // 找出「再也沒辦法通關」的進度：從通關的進度往回推，推不到的就是卡死了
  const canWin = new Set<number>();
  const prev = new Map<number, number[]>();
  nodes.forEach((n, i) => { for (const j of n.next) prev.set(j, [...(prev.get(j) ?? []), i]); });
  const queue = nodes.flatMap((n, i) => (n.wins ? [i] : []));
  // 傳送按鈕：按了會到哪個進度。到的是沒試過的進度（不按傳送按鈕走不到）就不確定會不會卡死，當作走得通，不亂提醒
  if (skip.size) {
    nodes.forEach((n, i) => {
      engine.restore(n.snap);
      const scene = project.scenes.find(s => s.id === engine.scene);
      const buttons = scene?.objects.filter(o => skip.has(o.id) && reachable(o)) ?? [];
      for (const o of buttons) {
        engine.restore(n.snap);
        engine.trigger({ event: 'object.clicked', target: o.id });
        const j = seen.get(keyOf(engine.snapshot()));
        if (j === undefined) { queue.push(i); break; }
        if (j !== i) prev.set(j, [...(prev.get(j) ?? []), i]);
      }
    });
  }
  for (const i of queue) canWin.add(i);
  while (queue.length) {
    for (const p of prev.get(queue.pop()!) ?? []) if (!canWin.has(p)) { canWin.add(p); queue.push(p); }
  }
  const stuckAt = nodes.findIndex((_, i) => !canWin.has(i));
  return {
    status: 'solvable',
    steps: [...pathTo(winNode), winStep!],
    deadEnd: stuckAt >= 0 ? pathTo(stuckAt) : undefined,
    reasons: [],
    explored: nodes.length,
  };
}

/** 怎麼走都沒辦法通關時，找出最可能的原因 */
function explainStuck(
  project: Project, objects: Map<string, ObjectDef>, sceneOf: Map<string, string>,
  gotItems: Set<string>, opened: Set<string>, visited: Set<string>,
): SolveResult['reasons'] {
  // 根本原因（鑰匙鎖在自己箱子裡、同一把鑰匙要用兩次…）優先；它造成的連鎖結果（後面的門打不開）就不再重複說
  const reasons: SolveResult['reasons'] = [];
  const minor: (SolveResult['reasons'][number] & { need: string })[] = [];
  const explained = new Set<string>();
  const itemName = (id: string) => `「${project.items.find(i => i.id === id)?.name ?? '道具'}」`;
  const sceneName = (id: string) => { const s = project.scenes.find(x => x.id === id); return `「${s ? sceneLabel(project, s) : '房間'}」`; };
  const at = (o: ObjectDef) => ({ scene: sceneOf.get(o.id), object: o.id });
  /** 一路往外找，看物件被包在哪些箱子裡 */
  const containers = (o: ObjectDef): ObjectDef[] => {
    const list: ObjectDef[] = [];
    for (let p = o.parent ? objects.get(o.parent) : undefined; p; p = p.parent ? objects.get(p.parent) : undefined) list.push(p);
    return list;
  };

  for (const o of objects.values()) {
    // 燭台點不點都能通關，不是卡關的原因
    if (!isLockable(o) || o.kind === 'candle' || opened.has(o.id) || !visited.has(sceneOf.get(o.id) ?? '')) continue;
    // 自己還被鎖在別的箱子裡：原因在外面那個箱子
    if (containers(o).some(c => isLockable(c) && !opened.has(c.id))) continue;
    const need = o.requires;
    if (!need) continue;
    if (gotItems.has(need)) {
      if (isReusable(project.items.find(i => i.id === need))) continue;
      const others = [...objects.values()].filter(x => x !== o && x.requires === need);
      if (others.length) {
        reasons.push({ text: `${itemName(need)}用一次就會不見，但「${o.name}」和「${others[0].name}」都需要它。可以再做一把鑰匙給其中一個。`, ...at(o) });
        explained.add(need);
      }
      continue;
    }
    const giver = [...objects.values()].find(x => x.gives === need);
    if (!giver) {
      // 要組合才拿得到的道具：說是哪個材料拿不到
      const combo = comboMaking(project, need);
      const missing = combo && [combo.a, combo.b].filter(id => !gotItems.has(id));
      if (combo && missing?.length) {
        minor.push({ text: `「${o.name}」需要${itemName(need)}，要用${itemName(combo.a)}和${itemName(combo.b)}組合，但玩家一直拿不到${missing.map(itemName).join('和')}`, ...at(o), need });
      }
      continue;
    }
    if (containers(giver).includes(o)) {
      reasons.push({ text: `${itemName(need)}被鎖在「${o.name}」裡面，但要先有${itemName(need)}才能打開「${o.name}」`, ...at(o) });
      explained.add(need);
    } else if (!visited.has(sceneOf.get(giver.id) ?? '')) {
      minor.push({ text: `「${o.name}」需要${itemName(need)}，但它放在玩家去不了的${sceneName(sceneOf.get(giver.id) ?? '')}`, ...at(o), need });
    } else {
      minor.push({ text: `「${o.name}」需要${itemName(need)}，但玩家一直拿不到它`, ...at(o), need });
    }
  }
  // 鑰匙問題已經說過的就跳過
  for (const { need, ...m } of minor) if (!explained.has(need)) reasons.push(m);

  // 通關的信在去不了的房間：只有找不到其他原因時才說
  for (const o of reasons.length ? [] : objects.values()) {
    if (!o.ending) continue;
    const s = sceneOf.get(o.id) ?? '';
    if (!visited.has(s)) reasons.push({ text: `通關的「${o.name}」在${sceneName(s)}，但玩家走不到那裡`, ...at(o) });
  }
  if (!reasons.length) reasons.push({ text: '照目前的設定，玩家沒辦法走到通關（可以看看是不是有東西一直打不開）' });
  // 同一句話只說一次
  return reasons.filter((r, i) => reasons.findIndex(x => x.text === r.text) === i);
}

/** 把動作寫成給人看的一句話，例如「輸入「木箱」的數字密碼 0315」 */
export function describeStep(project: Project, step: SolveStep): string {
  const obj = 'object' in step ? allObjects(project).find(o => o.id === step.object) : undefined;
  const name = `「${obj?.name ?? '物件'}」`;
  const sceneName = (id: string) => { const s = project.scenes.find(x => x.id === id); return `「${s ? sceneLabel(project, s) : '房間'}」`; };
  switch (step.kind) {
    case 'turn': return `${step.side === 'left' ? '往左' : '往右'}轉到${sceneName(step.to)}`;
    case 'lock': {
      const lock = obj!.lock!;
      if (lock.type === 'sequence') {
        const names = lock.answer.split(',').map(id => `「${allObjects(project).find(o => o.id === id)?.name ?? '按鈕'}」`);
        return `依序按下 ${names.join(' → ')}，打開${name}`;
      }
      return `打開${name}的${LOCK_LABEL[lock.type]}：${formatAnswer(lock)}`;
    }
    case 'use': return `用「${project.items.find(i => i.id === step.item)?.name ?? '道具'}」打開${name}`;
    case 'combine': {
      const item = (id: string) => `「${project.items.find(i => i.id === id)?.name ?? '道具'}」`;
      const made = project.combos?.find(c => (c.a === step.a && c.b === step.b) || (c.a === step.b && c.b === step.a));
      return `在背包把${item(step.a)}和${item(step.b)}組合起來${made ? `，變成${item(made.result)}` : ''}`;
    }
    case 'click':
      if (obj?.ending) return `打開${name} → 通關！`;
      if (obj?.kind === 'hotspot') return `找到並打開${name}${obj.gives ? `，拿到「${project.items.find(i => i.id === obj.gives)?.name ?? '道具'}」` : ''}`;
      if (obj?.gives) return `拿起${name}`;
      if (obj?.goto) return `走${name}到${sceneName(obj.goto)}`;
      if (obj?.message) return `讀${name}`;
      return `點${name}`;
  }
}
