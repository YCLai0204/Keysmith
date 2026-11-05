import type { Project, Rule } from './types';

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
