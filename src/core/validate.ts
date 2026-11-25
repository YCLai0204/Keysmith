import { ANY_LIGHTER, allObjects, isRuleLocked, requiredItems } from './compile';
import { answerProblem, isClockKind } from './locks';
import { migrateProject } from './migrate';
import { ruleLabel } from './references';
import type { ObjectDef, Project } from './types';

/** 謎題資料的問題：error 會讓遊戲卡住或出錯，warning 只是提醒 */
export interface Issue {
  level: 'error' | 'warning';
  text: string;
  scene?: string;
  object?: string;
  /** 用來記住「知道了」的代號；沒有的話用 scene + object + 文字 */
  key?: string;
}

export const issueKey = (i: Issue) => i.key ?? `${i.scene ?? ''}|${i.object ?? ''}|${i.text}`;

/** 檢查謎題能不能正常遊玩，結果顯示在編輯器裡 */
export function validateProject(p: Project): Issue[] {
  const issues: Issue[] = [];
  const sceneIds = new Set(p.scenes.map(s => s.id));
  const itemIds = new Set(p.items.map(i => i.id));
  const objects = allObjects(p);
  const objectIds = new Set(objects.map(o => o.id));
  // 拿得到的道具：放在房間裡的，加上組合得出來的（兩個材料都拿得到才算，一層一層往下推）
  const given = new Set(objects.flatMap(o => (o.gives ? [o.gives] : [])));
  for (let grew = true; grew;) {
    grew = false;
    for (const c of p.combos ?? []) if (!given.has(c.result) && given.has(c.a) && given.has(c.b)) { given.add(c.result); grew = true; }
  }
  const sceneName = (id: string) => p.scenes.find(s => s.id === id)?.name ?? id;

  if (!p.scenes.length) return [{ level: 'error', text: '至少需要一個房間' }];
  if (!sceneIds.has(p.meta.startScene)) issues.push({ level: 'error', text: '沒有設定起始房間' });

  for (const s of p.scenes) {
    for (const o of s.objects) {
      const at = { scene: s.id, object: o.id };
      const name = `「${o.name}」`;
      if (o.parent && !objectIds.has(o.parent)) issues.push({ level: 'error', text: `${name}放在一個已經不存在的物件裡`, ...at });
      if (o.lock && !o.lock.answerHash) {
        const problem = answerProblem(o.lock);
        if (problem) issues.push({ level: 'error', text: `${name}的${problem}`, ...at });
      }
      if (o.lock?.type === 'sequence' && !o.lock.answerHash) {
        const missing = o.lock.answer.split(',').filter(Boolean).some(id => objects.find(x => x.id === id)?.kind !== 'button');
        if (missing) issues.push({ level: 'error', text: `${name}的按鈕順序裡有按鈕已經被刪除`, ...at });
      }
      const tool = o.kind === 'candle' ? '打火機' : '鑰匙';
      if (o.requires === ANY_LIGHTER) {
        if (!requiredItems(p, o).some(id => given.has(id))) issues.push({ level: 'error', text: `${name}要用打火機點，但還沒有放任何打火機，玩家拿不到`, ...at });
      } else if (o.requires === '') issues.push({ level: 'error', text: o.kind === 'candle' ? `${name}還沒選擇要用哪個打火機點` : `${name}還沒選擇要用哪把鑰匙打開`, ...at });
      else if (o.requires && !itemIds.has(o.requires)) issues.push({ level: 'error', text: `${name}需要的${tool}已經被刪除`, ...at });
      else if (o.requires && !given.has(o.requires)) issues.push({ level: 'error', text: `${name}需要的${tool}沒有放在任何地方，玩家拿不到`, ...at });
      if (o.gives && !itemIds.has(o.gives)) issues.push({ level: 'error', text: `${name}給的道具不存在`, ...at });
      if (o.goto && !sceneIds.has(o.goto)) issues.push({ level: 'error', text: `${name}通往的房間已經被刪除`, ...at });
      if (o.goto === s.id) issues.push({ level: 'warning', text: `${name}通往自己所在的房間`, ...at });
      if (o.kind === 'hotspot' && !o.gives && !o.message) issues.push({ level: 'warning', text: `${name}裡面什麼都沒有，也沒有寫打開時要顯示的字`, ...at });
      if ((o.kind === 'door' || o.kind === 'stairs') && !o.goto) issues.push({ level: 'warning', text: `${name}還沒設定通往哪個房間`, ...at });
    }
  }

  // 進階規則：用到的東西都還在
  const varNames = new Set((p.variables ?? []).map(v => v.name));
  p.rules.forEach(r => {
    // 物件的規則標成「「左燭台」的規則 1」，點提醒會跳到那個物件
    const { text: label, scene, object } = ruleLabel(p, r);
    const bad = (text: string) => issues.push({ level: 'error', text: `${label} ${text}`, scene, object, key: `rule:${r.id}:${text}` });
    const when = r.when;
    if ('target' in when && !objectIds.has(when.target)) bad('用到的物件已經被刪除');
    if ('item' in when && !itemIds.has(when.item)) bad('用到的道具已經被刪除');
    if (when.event === 'items.combined' && (!itemIds.has(when.a) || !itemIds.has(when.b))) bad('用到的道具已經被刪除');
    else if (when.event === 'items.combined' && when.a === when.b) bad('組合的兩個道具是同一個，要選兩個不同的道具');
    if (when.event === 'variable.changed' && !varNames.has(when.name)) bad(`用到的變數「${when.name}」已經被刪除`);
    for (const c of r.if ?? []) {
      if (c.type === 'objectState' && !objectIds.has(c.target)) bad('的條件用到的物件已經被刪除');
      if (c.type === 'hasItem' && !itemIds.has(c.item)) bad('的條件用到的道具已經被刪除');
      if (c.type === 'variable' && !varNames.has(c.name)) bad(`的條件用到的變數「${c.name}」已經被刪除`);
    }
    for (const a of r.then) {
      if (a.action === 'scene.goto' && !sceneIds.has(a.scene)) bad('通往的房間不存在');
      if (a.action === 'object.setState' && !objectIds.has(a.target)) bad('要改變的物件已經被刪除');
      if ((a.action === 'inventory.add' || a.action === 'inventory.remove') && !itemIds.has(a.item)) bad('給或拿走的道具已經被刪除');
      if ((a.action === 'variable.set' || a.action === 'variable.add') && !varNames.has(a.name)) bad(`用到的變數「${a.name}」已經被刪除`);
    }
    if (!r.then.length) issues.push({ level: 'warning', text: `${label} 還沒有設定「就…」要做什麼`, scene, object, key: `rule:${r.id}:empty` });
  });
  // 道具組合：兩個材料、組合出來的東西都要還在；材料要拿得到
  const itemName = (id: string) => p.items.find(i => i.id === id)?.name ?? '';
  (p.combos ?? []).forEach((c, i) => {
    const label = `第 ${i + 1} 個道具組合`;
    const key = (t: string) => `combo:${c.id}:${t}`;
    if (!itemIds.has(c.a) || !itemIds.has(c.b)) issues.push({ level: 'error', text: `${label}用到的道具已經被刪除`, key: key('gone') });
    else if (c.a === c.b) issues.push({ level: 'error', text: `${label}的兩個道具是同一個，要選兩個不同的道具`, key: key('same') });
    else for (const id of [c.a, c.b]) {
      if (!given.has(id)) issues.push({ level: 'warning', text: `${label}要用的「${itemName(id)}」沒有放在任何地方，玩家拿不到`, key: key(`missing-${id}`) });
    }
    if (!itemIds.has(c.result)) issues.push({ level: 'error', text: `${label}組合出來的道具已經被刪除`, key: key('result') });
    if ((p.combos ?? []).some((d, j) => j < i && ((d.a === c.a && d.b === c.b) || (d.a === c.b && d.b === c.a)))) {
      issues.push({ level: 'warning', text: `${label}和前面的組合用的是同樣兩個道具，只有一個會生效`, key: key('dup') });
    }
  });

  // 設成「由進階規則打開」的物件，要有規則會打開它
  for (const s of p.scenes) {
    for (const o of s.objects) {
      const opened = p.rules.some(r => r.then.some(a => a.action === 'object.setState' && a.target === o.id && a.state === 'open'))
        || allObjects(p).some(x => x.opens === o.id && x.lock);      // 時鐘轉到正確時間時打開
      if (o.lock?.type === 'clock' && isClockKind(o.kind)) {
        if (!o.opens) issues.push({ level: 'warning', text: `「${o.name}」轉到正確時間後還沒有設定要打開什麼`, scene: s.id, object: o.id });
        else if (!allObjects(p).some(x => x.id === o.opens)) issues.push({ level: 'error', text: `「${o.name}」轉到正確時間要打開的東西已經被刪除`, scene: s.id, object: o.id });
      }
      if (isRuleLocked(o) && !opened) issues.push({ level: 'warning', text: `「${o.name}」設成由進階規則打開，但還沒有規則會打開它`, scene: s.id, object: o.id });
    }
  }

  // 從起始房間走不到的房間
  const links = new Map<string, string[]>();
  for (const s of p.scenes) {
    links.set(s.id, [...s.objects.flatMap(o => (o.goto ? [o.goto] : [])), ...[s.exits?.left, s.exits?.right].filter((x): x is string => !!x)]);
    for (const side of ['left', 'right'] as const) {
      const to = s.exits?.[side];
      if (to && !sceneIds.has(to)) issues.push({ level: 'error', text: `「${s.name}」${side === 'left' ? '往左' : '往右'}轉的房間已經被刪除`, scene: s.id });
    }
  }
  const customTargets = p.rules.flatMap(r => r.then.flatMap(a => (a.action === 'scene.goto' ? [a.scene] : [])));
  const reached = new Set<string>([p.meta.startScene, ...customTargets]);
  const queue = [...reached];
  while (queue.length) {
    for (const next of links.get(queue.pop()!) ?? []) if (!reached.has(next)) { reached.add(next); queue.push(next); }
  }
  for (const s of p.scenes) {
    if (!reached.has(s.id)) issues.push({ level: 'warning', text: `沒有門通往「${sceneName(s.id)}」，玩家到不了`, scene: s.id });
  }

  // 停電的房間需要手電筒，或是點著（玩家點得著）的燭台
  const hasFlashlight = p.items.some(i => i.icon === 'flashlight' && given.has(i.id));
  const candleGlows = (o: ObjectDef) => o.kind === 'candle' && (o.requires != null ? requiredItems(p, o).some(id => given.has(id)) : o.props?.lit !== '0');
  for (const s of p.scenes) {
    if (s.dark && !hasFlashlight && !s.objects.some(candleGlows)) issues.push({ level: 'warning', text: `「${s.name}」停電了，但還沒有放手電筒，玩家會什麼都看不清楚`, scene: s.id });
  }

  // 隱藏的字需要手電筒
  const hidden = objects.find(o => o.kind === 'clue' && o.props?.hidden === 'light');
  if (hidden && !hasFlashlight) {
    issues.push({ level: 'warning', text: `有「只有手電筒照到才看得到」的字（${hidden.props?.text ?? ''}），但還沒有放手電筒`, scene: p.scenes.find(s => s.objects.includes(hidden))?.id, object: hidden.id });
  }

  // 很小的字需要放大鏡
  const tiny = objects.find(o => o.kind === 'clue' && o.props?.hidden === 'tiny');
  if (tiny && !p.items.some(i => i.icon === 'magnifier' && given.has(i.id))) {
    issues.push({ level: 'warning', text: `有「很小，要用放大鏡看」的字（${tiny.props?.text ?? ''}），但玩家還拿不到放大鏡`, scene: p.scenes.find(s => s.objects.includes(tiny))?.id, object: tiny.id });
  }

  const hasEnding = objects.some(o => o.ending) || p.rules.some(r => r.then.some(a => a.action === 'game.end'));
  if (!hasEnding) issues.push({ level: 'warning', text: '還沒有設定通關方式（例如把信設成「讀完就通關」）' });

  return issues;
}

/** 檢查匯入的檔案是不是謎題專案；可以是專案本身，或是匯出時包了一層的 { keysmith, project } */
export function parseProject(data: unknown): Project | null {
  const raw = (data && typeof data === 'object' && 'project' in data ? (data as { project: unknown }).project : data) as Partial<Project> | null;
  if (!raw || typeof raw !== 'object') return null;
  const ok = raw.meta && typeof raw.meta.title === 'string' && typeof raw.meta.startScene === 'string'
    && Array.isArray(raw.scenes) && raw.scenes.every(s => s && typeof s.id === 'string' && Array.isArray(s.objects))
    && (raw.items === undefined || Array.isArray(raw.items))
    && (raw.rules === undefined || Array.isArray(raw.rules))
    && (raw.variables === undefined || Array.isArray(raw.variables))
    && (raw.chapters === undefined || Array.isArray(raw.chapters))
    && (raw.combos === undefined || Array.isArray(raw.combos));
  if (!ok) return null;
  // 讀進來時只留認得的欄位；新增欄位時這裡也要加，不然存檔後再讀回來會不見
  const variables = raw.variables?.filter(v => v && typeof v.name === 'string' && typeof v.initial === 'number');
  const chapters = raw.chapters?.filter(c => c && typeof c.id === 'string' && typeof c.name === 'string');
  const combos = raw.combos?.filter(c => c && typeof c.id === 'string' && typeof c.a === 'string' && typeof c.b === 'string' && typeof c.result === 'string');
  return migrateProject({
    meta: raw.meta!, scenes: raw.scenes!, items: raw.items ?? [], rules: raw.rules ?? [],
    ...(variables?.length ? { variables } : {}),
    ...(chapters?.length ? { chapters } : {}),
    ...(combos?.length ? { combos } : {}),
  });
}
