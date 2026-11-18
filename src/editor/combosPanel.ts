import { newId } from '../core/ids';
import { ITEM_ICON_LABEL } from '../core/items';
import type { ComboDef, ItemDef, Project } from '../core/types';
import { h } from '../ui/dom';
import type { EditOptions } from './inspector';
import { UNDO_HINT_RULES, askConfirm } from './modal';

/**
 * 「道具組合」視窗：每一行是「道具 A ＋ 道具 B ＝ 新的道具」。
 * 組合出來的道具是專案裡的一個道具（不放在房間裡），名稱和樣子在這裡改。
 */

export interface CombosHost {
  readonly project: Project;
  edit(fn: () => void, opts?: EditOptions): void;
  /** 組合出來的道具：沒有別的地方用到時刪掉 */
  removeOrphanItem(itemId: string): void;
}

type Opt = [value: string, label: string];

const iconOf = (i: ItemDef) => ITEM_ICON_LABEL[i.icon].split(' ')[0];

function select(options: Opt[], value: string, onChange: (v: string) => void) {
  const el = h('select', {});
  for (const [v, label] of options) el.append(h('option', { value: v, textContent: label, selected: v === value }));
  if (value && !options.some(([v]) => v === value)) el.prepend(h('option', { value, textContent: '（已刪除）', selected: true }));
  el.onchange = () => onChange(el.value);
  return el;
}

const word = (text: string) => h('span', { className: 'ed-rule-word', textContent: text });

export function renderCombos(host: CombosHost, rerender: () => void): HTMLElement {
  const p = host.project;
  const combos = p.combos ?? [];
  const change = (fn: () => void) => { host.edit(fn, { rebuildInspector: true }); rerender(); };
  const type = (key: string, fn: () => void) => host.edit(fn, { merge: key, rebuildInspector: true });

  const itemOf = (id: string) => p.items.find(i => i.id === id);
  /** 材料可以選哪些道具：自己組合出來的那個不行 */
  const inputOpts = (c: ComboDef): Opt[] => p.items.filter(i => i.id !== c.result).map(i => [i.id, `${iconOf(i)} ${i.name}`]);

  const row = (c: ComboDef, n: number) => {
    const result = itemOf(c.result);
    const name = h('input', { type: 'text', value: result?.name ?? '', placeholder: '新道具的名稱', className: 'ed-rule-text', maxLength: 20 });
    name.oninput = () => type(`combo-name-${c.id}`, () => { if (result) result.name = name.value; });
    const message = h('input', { type: 'text', value: c.message ?? '', className: 'ed-rule-text', placeholder: `（沒寫就顯示「組合成功！獲得：${result?.name ?? ''}」）` });
    message.oninput = () => type(`combo-msg-${c.id}`, () => { c.message = message.value || undefined; });
    return h('div', { className: 'ed-rule ed-combo' },
      h('div', { className: 'ed-rule-head' },
        h('strong', {}, `組合 ${n}`),
        h('button', {
          className: 'ghost small', textContent: '刪除組合', onclick: async () => {
            if (!(await askConfirm({
              title: `刪除組合 ${n}？`,
              message: [`組合出來的「${result?.name ?? ''}」如果沒有別的地方拿得到，也會一起刪掉。`],
              hint: UNDO_HINT_RULES, ok: '刪除組合', danger: true,
            }))) return;
            change(() => {
              p.combos = (p.combos ?? []).filter(x => x !== c);
              if (!p.combos.length) delete p.combos;
              host.removeOrphanItem(c.result);
            });
          },
        })),
      h('div', { className: 'ed-rule-line' },
        select(inputOpts(c), c.a, v => change(() => { c.a = v; })), word('＋'),
        select(inputOpts(c), c.b, v => change(() => { c.b = v; }))),
      h('div', { className: 'ed-rule-line' },
        word('＝'),
        result && select((Object.keys(ITEM_ICON_LABEL) as ItemDef['icon'][]).map(k => [k, ITEM_ICON_LABEL[k]]), result.icon,
          v => change(() => { result.icon = v as ItemDef['icon']; })),
        name),
      h('div', { className: 'ed-rule-line' }, word('組合時顯示'), message),
      c.a === c.b && h('small', { className: 'help warn' }, '兩個要選不同的道具'),
    );
  };

  const add = () => change(() => {
    // 預設先用零件，沒有兩個零件就用前兩個道具
    const parts = p.items.filter(i => i.icon === 'part');
    const pool = parts.length >= 2 ? parts : p.items;
    const result: ItemDef = { id: newId('item'), name: '完整的鑰匙', description: '把兩樣東西組合起來做成的。', icon: 'key' };
    p.items.push(result);
    (p.combos ??= []).push({ id: newId('combo'), a: pool[0]?.id ?? '', b: pool[1]?.id ?? '', result: result.id });
  });

  return h('div', { className: 'ed-rules' },
    h('section', {},
      h('h4', {}, `組合（${combos.length}）`),
      p.items.length < 2
        ? h('p', { className: 'help warn' }, '專案裡至少要有兩個道具才能組合。先從左邊物件庫的「道具」加兩個零件（例如取名叫鑰匙柄、鑰匙齒）。')
        : !combos.length && h('p', { className: 'help' }, '還沒有組合。按「＋ 新增組合」，選兩個道具和組合出來的東西；組合出來的鑰匙可以拿去開門、開箱子。'),
      ...combos.map((c, i) => row(c, i + 1)),
      p.items.length >= 2 && h('button', { className: 'ghost', textContent: '＋ 新增組合', onclick: add })),
  );
}
