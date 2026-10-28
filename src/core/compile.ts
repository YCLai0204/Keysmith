import type { Action, Condition, ObjectDef, Project, Rule } from './types';

/**
 * 編輯器只讓使用者填「物件設定」（有沒有鎖、要哪把鑰匙、門通往哪裡…），
 * 這裡把這些設定自動轉成規則引擎看得懂的「當…如果…就…」規則。
 * 使用者另外手寫的規則放在 project.rules，兩者一起執行。
 */

/** 物件一開始的狀態：有鎖（密碼或鑰匙）就是 locked，否則是 open */
export function initialStateOf(o: ObjectDef): string {
  if (o.initialState) return o.initialState;
  return isLockable(o) ? 'locked' : 'open';
}

/** 有密碼鎖或需要鑰匙 */
export function isLockable(o: ObjectDef): boolean {
  return !!o.lock || o.requires != null;
}

export function allObjects(project: Project): ObjectDef[] {
  return project.scenes.flatMap(s => s.objects);
}

/** 通關畫面的第一行是標題 */
export const ENDING_TITLE = '恭喜通關！';

export function compileRules(project: Project): Rule[] {
  const objects = new Map(allObjects(project).map(o => [o.id, o]));
  const itemName = (id: string) => project.items.find(i => i.id === id)?.name ?? '道具';
  const rules: Rule[] = [];

  for (const o of objects.values()) {
    // 放在有鎖的箱子裡時，要等箱子打開才能互動
    const parent = o.parent ? objects.get(o.parent) : undefined;
    const parentOpen: Condition[] = parent && isLockable(parent) ? [{ type: 'objectState', target: parent.id, state: 'open' }] : [];
    const opened: Condition[] = [...parentOpen, ...(isLockable(o) ? [{ type: 'objectState', target: o.id, state: 'open' } as const] : [])];
    const say = (text: string | undefined): Action[] => (text ? [{ action: 'ui.message', text }] : []);

    if (o.lock) {
      rules.push({
        id: `auto_${o.id}_solved`,
        when: { event: 'lock.solved', target: o.id },
        then: [{ action: 'object.setState', target: o.id, state: 'open' }, ...say(o.openMessage ?? '喀噠！打開了。')],
      });
    }

    if (o.requires) {
      rules.push({
        id: `auto_${o.id}_unlock`,
        when: { event: 'item.used', item: o.requires, target: o.id },
        if: [{ type: 'objectState', target: o.id, state: 'locked' }],
        then: [
          { action: 'object.setState', target: o.id, state: 'open' },
          { action: 'inventory.remove', item: o.requires },
          ...say(o.openMessage ?? '打開了！'),
        ],
      });
    }

    if (o.gives) {
      rules.push({
        id: `auto_${o.id}_take`,
        when: { event: 'object.clicked', target: o.id },
        if: [
          { type: 'objectState', target: o.id, state: initialStateOf(o) },
          ...parentOpen,
        ],
        then: [
          { action: 'inventory.add', item: o.gives },
          { action: 'object.setState', target: o.id, state: 'taken' },
          { action: 'ui.message', text: `獲得：${itemName(o.gives)}` },
        ],
      });
    }

    if (o.goto) {
      rules.push({
        id: `auto_${o.id}_goto`,
        when: { event: 'object.clicked', target: o.id },
        if: opened,
        then: [{ action: 'scene.goto', scene: o.goto }],
      });
    }

    if (o.message || o.ending) {
      rules.push({
        id: `auto_${o.id}_read`,
        when: { event: 'object.clicked', target: o.id },
        if: opened,
        then: [o.ending
          ? { action: 'game.end', text: `${ENDING_TITLE}\n${o.message ?? ''}` }
          : { action: 'ui.message', text: o.message! }],
      });
    }
  }
  return rules;
}
