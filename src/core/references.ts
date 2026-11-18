import type { Project, Rule, Trigger } from './types';

/**
 * 誰用到了誰：刪除東西前用來判斷要不要提醒使用者（刪掉後那些規則就壞了）。
 * 只看使用者自己加的進階規則（project.rules）。
 */

/** 有幾條進階規則提到這個物件（觸發、條件、動作任何一個） */
export function rulesUsingObject(p: Project, id: string): number {
  return p.rules.filter(r =>
    ('target' in r.when && r.when.target === id)
    || (r.if ?? []).some(c => c.type === 'objectState' && c.target === id)
    || r.then.some(a => a.action === 'object.setState' && a.target === id)).length;
}

/** 有幾條進階規則用到這個變數 */
export function rulesUsingVariable(p: Project, name: string): number {
  return p.rules.filter(r =>
    (r.when.event === 'variable.changed' && r.when.name === name)
    || (r.if ?? []).some(c => c.type === 'variable' && c.name === name)
    || r.then.some(a => (a.action === 'variable.set' || a.action === 'variable.add') && a.name === name)).length;
}

/** 比較複雜的規則（有條件，或不只一個動作）：刪掉要重做很麻煩，刪除前先提醒 */
export const isComplexRule = (r: Rule) => (r.if?.length ?? 0) > 0 || r.then.length > 1;

/**
 * 規則屬於哪個物件：觸發是「點了物件、物件變成某個狀態、解開物件的鎖、對物件用道具」的規則，
 * 在編輯器裡放在那個物件的設定面板（物件的「規則」）；其他的（變數改變、組合道具）放在「進階規則」視窗。
 * 物件已經被刪掉的規則沒有主人，也放在「進階規則」視窗，讓使用者看得到、改得到。
 */
export const OBJECT_EVENTS: Trigger['event'][] = ['object.clicked', 'object.state', 'lock.solved', 'item.used'];

/** 規則的主人（物件 id）；沒有就是 undefined */
export function ruleOwner(p: Project, r: Rule): string | undefined {
  if (!OBJECT_EVENTS.includes(r.when.event) || !('target' in r.when)) return undefined;
  const target = r.when.target;
  return p.scenes.some(s => s.objects.some(o => o.id === target)) ? target : undefined;
}

/** 這個物件自己的規則（照存的順序） */
export const ownRules = (p: Project, id: string): Rule[] => p.rules.filter(r => ruleOwner(p, r) === id);

/** 不屬於任何物件、放在「進階規則」視窗的規則 */
export const looseRules = (p: Project): Rule[] => p.rules.filter(r => !ruleOwner(p, r));

/** 給人看的規則名稱與位置：物件的規則 =「「左燭台」的規則 1」（點了可以跳到物件），其他 =「進階規則 2」 */
export function ruleLabel(p: Project, r: Rule): { text: string; scene?: string; object?: string } {
  const owner = ruleOwner(p, r);
  if (!owner) return { text: `進階規則 ${looseRules(p).indexOf(r) + 1}` };
  const scene = p.scenes.find(s => s.objects.some(o => o.id === owner))!;
  const o = scene.objects.find(x => x.id === owner)!;
  return { text: `「${o.name || '（未命名）'}」的規則 ${ownRules(p, owner).indexOf(r) + 1}`, scene: scene.id, object: owner };
}
