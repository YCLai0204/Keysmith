import { ENDING_TITLE } from '../core/compile';
import { comboTrigger } from '../core/items';
import { newId } from '../core/ids';
import { isComplexRule, rulesUsingVariable } from '../core/references';
import type { Action, CompareOp, Condition, ObjectDef, Project, Rule, Trigger } from '../core/types';
import { h } from '../ui/dom';
import { KIND_ICON } from './catalog';
import type { EditOptions } from './inspector';
import { UNDO_HINT_RULES, askConfirm } from './modal';

/**
 * 「進階規則」視窗：一條一條的「當…如果…就…」，加上可以計數的變數。
 * 例如：燭台變成點著 → 變數「燭光」+1；變數「燭光」改變時，如果 ≥ 2 → 門打開。
 * 物件設定（鎖、鑰匙、門…）自動產生的規則不會出現在這裡，這裡只放使用者自己加的。
 */

export interface RulesHost {
  readonly project: Project;
  edit(fn: () => void, opts?: EditOptions): void;
}

type Opt = [value: string, label: string];

const TRIGGER_LABEL: Record<Trigger['event'], string> = {
  'object.state': '物件變成某個狀態',
  'object.clicked': '點了物件',
  'item.used': '對物件使用道具',
  'variable.changed': '變數改變了',
  'lock.solved': '解開了物件的密碼鎖',
  'items.combined': '在背包組合兩個道具',
};
const CONDITION_LABEL: Record<Condition['type'], string> = {
  objectState: '物件是某個狀態',
  hasItem: '背包裡有道具',
  variable: '變數的值',
};
const ACTION_LABEL: Record<Action['action'], string> = {
  'object.setState': '把物件變成某個狀態',
  'variable.add': '變數加上',
  'variable.set': '變數設成',
  'ui.message': '顯示文字',
  'inventory.add': '給玩家道具',
  'inventory.remove': '拿走道具',
  'scene.goto': '走到房間',
  'game.end': '通關',
};
const OPS: Opt[] = [['>=', '≥（大於等於）'], ['=', '＝（等於）'], ['<=', '≤（小於等於）']];

/** 每種物件有哪些狀態可以選（名稱依物件不同，例如燭台的 open 叫「點著」） */
export function stateOptions(o: ObjectDef | undefined): Opt[] {
  switch (o?.kind) {
    case 'candle': return [['open', '點著'], ['locked', '沒點火']];
    case 'hotspot': return [['open', '打開了'], ['closed', '還沒打開']];
    case 'key': case 'part': case 'flashlight': case 'lighter': return [['taken', '被撿走'], ['open', '還在原地']];
    default: return [['open', '打開'], ['locked', '鎖著']];
  }
}

function select(options: Opt[], value: string, onChange: (v: string) => void, groups?: { label: string; options: Opt[] }[]) {
  const el = h('select', {});
  const add = (parent: HTMLElement, opts: Opt[]) => { for (const [v, label] of opts) parent.append(h('option', { value: v, textContent: label, selected: v === value })); };
  add(el, options);
  for (const g of groups ?? []) {
    const og = h('optgroup', { label: g.label });
    add(og, g.options);
    el.append(og);
  }
  // 目前的值不在選項裡（例如物件被刪掉了）：顯示成「已刪除」，讓使用者看得出來要改
  if (value && ![...el.querySelectorAll('option')].some(o => o.value === value)) {
    el.prepend(h('option', { value, textContent: '（已刪除）', selected: true }));
  }
  el.onchange = () => onChange(el.value);
  return el;
}

const word = (text: string) => h('span', { className: 'ed-rule-word', textContent: text });

export function renderRules(host: RulesHost, rerender: () => void): HTMLElement {
  const p = host.project;
  const vars = p.variables ?? [];
  const objects = p.scenes.flatMap(s => s.objects.filter(o => o.kind !== 'clue').map(o => ({ o, scene: s })));
  const objectGroups = p.scenes.map(s => ({
    label: s.name || '（未命名）',
    options: s.objects.filter(o => o.kind !== 'clue').map(o => [o.id, `${KIND_ICON[o.kind]} ${o.name}`] as Opt),
  })).filter(g => g.options.length);
  const objectOf = (id: string) => objects.find(x => x.o.id === id)?.o;
  const itemOpts: Opt[] = p.items.map(i => [i.id, i.name]);
  const varOpts: Opt[] = vars.map(v => [v.name, v.name]);
  const sceneOpts: Opt[] = p.scenes.map(s => [s.id, s.name || '（未命名）']);
  const firstObject = objects[0]?.o.id ?? '';
  const firstItem = p.items[0]?.id ?? '';
  const firstVar = vars[0]?.name ?? '';

  /** 改了會讓欄位增減的設定：存起來並重畫整個視窗 */
  const change = (fn: () => void) => { host.edit(fn); rerender(); };
  /** 打字：連續修改合併成一次復原，不重畫（游標才不會跑掉） */
  const type = (key: string, fn: () => void) => host.edit(fn, { merge: key });

  const objectSelect = (value: string, set: (v: string) => void) => select([], value, v => change(() => set(v)), objectGroups);
  const stateSelect = (target: string, value: string, set: (v: string) => void) => select(stateOptions(objectOf(target)), value, v => change(() => set(v)));
  const numberInput = (key: string, value: number, set: (v: number) => void) => {
    const el = h('input', { type: 'number', value: String(value), className: 'ed-rule-num' });
    el.oninput = () => { const n = Number(el.value); if (Number.isFinite(n)) type(key, () => set(n)); };
    return el;
  };
  const textInput = (key: string, value: string, set: (v: string) => void, placeholder = '') => {
    const el = h('input', { type: 'text', value, placeholder, className: 'ed-rule-text' });
    el.oninput = () => type(key, () => set(el.value));
    return el;
  };

  // ---------- 當… ----------
  const newTrigger = (event: Trigger['event']): Trigger => {
    switch (event) {
      case 'object.clicked': return { event, target: firstObject };
      case 'item.used': return { event, item: firstItem, target: firstObject };
      case 'lock.solved': return { event, target: firstObject };
      case 'object.state': return { event, target: firstObject, state: stateOptions(objectOf(firstObject))[0][0] };
      case 'variable.changed': return { event, name: firstVar };
      case 'items.combined': return comboTrigger(firstItem, p.items[1]?.id ?? '');
    }
  };
  const triggerFields = (r: Rule): Node[] => {
    const w = r.when;
    switch (w.event) {
      case 'object.clicked':
      case 'lock.solved':
        return [objectSelect(w.target, v => { w.target = v; })];
      case 'item.used':
        return [word('用'), select(itemOpts, w.item, v => change(() => { w.item = v; })), word('點'), objectSelect(w.target, v => { w.target = v; })];
      case 'object.state':
        return [objectSelect(w.target, v => { w.target = v; w.state = stateOptions(objectOf(v))[0][0]; }), word('變成'), stateSelect(w.target, w.state, v => { w.state = v; })];
      case 'variable.changed':
        return [select(varOpts, w.name, v => change(() => { w.name = v; }))];
      case 'items.combined':
        // 兩個道具照 id 排序存（玩家先選哪一個都一樣），改了其中一個就重新排
        return [select(itemOpts, w.a, v => change(() => { r.when = comboTrigger(v, w.b); })), word('和'),
          select(itemOpts, w.b, v => change(() => { r.when = comboTrigger(w.a, v); }))];
    }
  };

  // ---------- 如果… ----------
  const newCondition = (type: Condition['type']): Condition => {
    switch (type) {
      case 'objectState': return { type, target: firstObject, state: stateOptions(objectOf(firstObject))[0][0] };
      case 'hasItem': return { type, item: firstItem };
      case 'variable': return { type, name: firstVar, op: '>=', value: 1 };
    }
  };
  const conditionFields = (r: Rule, c: Condition, i: number): Node[] => {
    switch (c.type) {
      case 'objectState':
        return [objectSelect(c.target, v => { c.target = v; c.state = stateOptions(objectOf(v))[0][0]; }), word('是'), stateSelect(c.target, c.state, v => { c.state = v; })];
      case 'hasItem':
        return [select(itemOpts, c.item, v => change(() => { c.item = v; }))];
      case 'variable':
        return [select(varOpts, c.name, v => change(() => { c.name = v; })), select(OPS, c.op, v => change(() => { c.op = v as CompareOp; })),
          numberInput(`rule-${r.id}-if-${i}`, c.value, v => { c.value = v; })];
    }
  };

  // ---------- 就… ----------
  const newAction = (action: Action['action']): Action => {
    switch (action) {
      case 'object.setState': return { action, target: firstObject, state: 'open' };
      case 'inventory.add': case 'inventory.remove': return { action, item: firstItem };
      case 'ui.message': return { action, text: '' };
      case 'scene.goto': return { action, scene: p.scenes[0]?.id ?? '' };
      case 'game.end': return { action, text: `${ENDING_TITLE}\n` };
      case 'variable.set': case 'variable.add': return { action, name: firstVar, value: 1 };
    }
  };
  const actionFields = (r: Rule, a: Action, i: number): Node[] => {
    const key = `rule-${r.id}-then-${i}`;
    switch (a.action) {
      case 'object.setState':
        return [objectSelect(a.target, v => { a.target = v; a.state = stateOptions(objectOf(v))[0][0]; }), word('變成'), stateSelect(a.target, a.state, v => { a.state = v; })];
      case 'inventory.add': case 'inventory.remove':
        return [select(itemOpts, a.item, v => change(() => { a.item = v; }))];
      case 'ui.message':
        return [textInput(key, a.text, v => { a.text = v; }, '例如：喀噠！門開了')];
      case 'scene.goto':
        return [select(sceneOpts, a.scene, v => change(() => { a.scene = v; }))];
      case 'game.end':
        // 通關畫面第一行是標題（和信封的通關一樣），這裡只編輯下面的內容
        return [textInput(key, a.text.replace(`${ENDING_TITLE}\n`, ''), v => { a.text = `${ENDING_TITLE}\n${v}`; }, '通關畫面的文字')];
      case 'variable.set': case 'variable.add':
        return [select(varOpts, a.name, v => change(() => { a.name = v; })), numberInput(key, a.value, v => { a.value = v; })];
    }
  };

  /** 一行：左邊選種類，右邊是那個種類的欄位，最右邊是刪除 */
  const line = <K extends string>(labels: Record<K, string>, kind: K, onKind: (k: K) => void, fields: Node[], onRemove?: () => void) =>
    h('div', { className: 'ed-rule-line' },
      select(Object.entries(labels) as Opt[], kind, v => onKind(v as K)),
      ...fields,
      onRemove && h('button', { className: 'ghost small ed-rule-x', textContent: '✕', title: '刪掉這一行', onclick: onRemove }));

  const ruleCard = (r: Rule, n: number) => {
    const conds = r.if ?? [];
    return h('div', { className: 'ed-rule' },
      h('div', { className: 'ed-rule-head' },
        h('strong', {}, `規則 ${n}`),
        h('button', { className: 'ghost small', textContent: '刪除規則', onclick: async () => {
          // 有條件或好幾個動作的規則重做很麻煩，先問一下
          if (isComplexRule(r) && !(await askConfirm({
            title: `刪除規則 ${n}？`,
            message: [`這條規則有 ${conds.length} 個條件、${r.then.length} 個動作。`],
            hint: UNDO_HINT_RULES, ok: '刪除規則', danger: true,
          }))) return;
          if (p.rules.includes(r)) change(() => { p.rules.splice(p.rules.indexOf(r), 1); });
        } })),
      h('div', { className: 'ed-rule-part' }, h('b', {}, '當'),
        line(TRIGGER_LABEL, r.when.event, k => change(() => { r.when = newTrigger(k); }), triggerFields(r))),
      h('div', { className: 'ed-rule-part' }, h('b', {}, '如果'),
        h('div', { className: 'ed-rule-lines' },
          ...conds.map((c, i) => line(CONDITION_LABEL, c.type, k => change(() => { conds[i] = newCondition(k); }), conditionFields(r, c, i),
            () => change(() => { conds.splice(i, 1); if (!conds.length) delete r.if; }))),
          h('button', { className: 'ghost small', textContent: conds.length ? '＋ 再加一個條件（全部都要符合）' : '＋ 加條件（可以不加）',
            onclick: () => change(() => { (r.if ??= []).push(newCondition(vars.length ? 'variable' : 'objectState')); }) }))),
      h('div', { className: 'ed-rule-part' }, h('b', {}, '就'),
        h('div', { className: 'ed-rule-lines' },
          ...r.then.map((a, i) => line(ACTION_LABEL, a.action, k => change(() => { r.then[i] = newAction(k); }), actionFields(r, a, i),
            () => change(() => { r.then.splice(i, 1); }))),
          h('button', { className: 'ghost small', textContent: '＋ 加動作（依序執行）', onclick: () => change(() => { r.then.push(newAction('object.setState')); }) }))),
    );
  };

  // ---------- 變數 ----------
  const renameVar = (from: string, to: string) => {
    for (const r of p.rules) {
      if (r.when.event === 'variable.changed' && r.when.name === from) r.when.name = to;
      for (const c of r.if ?? []) if (c.type === 'variable' && c.name === from) c.name = to;
      for (const a of r.then) if ((a.action === 'variable.set' || a.action === 'variable.add') && a.name === from) a.name = to;
    }
  };
  const varRow = (v: { name: string; initial: number }) => {
    const name = h('input', { type: 'text', value: v.name, className: 'ed-rule-text' });
    // 改名在離開欄位時才套用，同時改掉規則裡的名稱；和別的變數同名就不改
    name.onchange = () => {
      const next = name.value.trim();
      if (!next || vars.some(x => x !== v && x.name === next)) { name.value = v.name; return; }
      change(() => { renameVar(v.name, next); v.name = next; });
    };
    return h('div', { className: 'ed-rule-line' },
      word('名稱'), name, word('一開始是'), numberInput(`var-${v.name}`, v.initial, n => { v.initial = n; }),
      h('button', { className: 'ghost small ed-rule-x', textContent: '✕', title: '刪掉這個變數', onclick: async () => {
        const uses = rulesUsingVariable(p, v.name);
        if (uses && !(await askConfirm({
          title: `刪除變數「${v.name}」？`,
          message: [`有 ${uses} 條規則用到它，刪掉後那些規則要重新選變數。`],
          hint: UNDO_HINT_RULES, ok: '刪除變數', danger: true,
        }))) return;
        if (vars.includes(v)) change(() => { vars.splice(vars.indexOf(v), 1); });
      } }));
  };
  const addVar = () => change(() => {
    let i = vars.length + 1;
    while (vars.some(v => v.name === `計數${i}`)) i++;
    (p.variables ??= []).push({ name: `計數${i}`, initial: 0 });
  });

  return h('div', { className: 'ed-rules' },
    h('section', {},
      h('h4', {}, '變數'),
      h('small', { className: 'help' }, '記一個數字，例如「點亮了幾個燭台」。規則可以把它加上或設成某個數，也可以用它當條件。'),
      ...vars.map(varRow),
      h('button', { className: 'ghost small', textContent: '＋ 新增變數', onclick: addVar })),
    h('section', {},
      h('h4', {}, `規則（${p.rules.length}）`),
      p.rules.length ? null : h('p', { className: 'help' }, '還沒有規則。例如「兩個燭台都點亮才開門」：新增變數「燭光」→ 規則 1「當 左燭台 變成 點著，就 燭光 加上 1」、規則 2 一樣用右燭台 → 規則 3「當 燭光 改變了，如果 燭光 ≥ 2，就 把 門 變成 打開」，再把門的「怎麼打開」設成「由進階規則打開」。'),
      ...p.rules.map((r, i) => ruleCard(r, i + 1)),
      h('button', {
        className: 'ghost', textContent: '＋ 新增規則',
        onclick: () => change(() => { p.rules.push({ id: newId('rule'), when: newTrigger('object.state'), then: [newAction('object.setState')] }); }),
      })),
  );
}
