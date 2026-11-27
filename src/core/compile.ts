import { comboTrigger } from './items';
import type { Action, Condition, ItemDef, ObjectDef, ObjectKind, Project, Rule } from './types';

/**
 * 編輯器只讓使用者填「物件設定」（有沒有鎖、要哪把鑰匙、門通往哪裡…），
 * 這裡把這些設定自動轉成規則引擎看得懂的「當…如果…就…」規則。
 * 使用者另外手寫的規則放在 project.rules，兩者一起執行。
 */

/**
 * 有蓋子的箱子（現成模型的木條箱、酒桶、復古皮箱、醫藥箱）：沒上鎖時一開始也是關著（看起來和擺飾一樣），
 * 玩家點一下就打開；木箱、保險箱、櫃子、書桌沒上鎖時一開始就是打開的（和以前一樣）
 */
export const LIDDED: ReadonlySet<ObjectKind> = new Set<ObjectKind>(['crate', 'barrel', 'suitcase', 'medkit']);

/** 沒上鎖、點一下就打開的箱子 */
export const opensOnClick = (o: ObjectDef) => LIDDED.has(o.kind) && !isLockable(o);

/** 物件一開始的狀態：有鎖（密碼或鑰匙）就是 locked，暗格和沒上鎖的有蓋箱子是 closed，否則是 open */
export function initialStateOf(o: ObjectDef): string {
  if (o.initialState) return o.initialState;
  if (o.kind === 'hotspot' || opensOnClick(o)) return 'closed';
  return isLockable(o) ? 'locked' : 'open';
}

/** 放在 parent 裡面的東西要等 parent 打開才碰得到（有鎖，或是有蓋子的箱子） */
export const gatesContents = (parent: ObjectDef) => isLockable(parent) || LIDDED.has(parent.kind);

/** 貼在表面上的東西（線索文字、暗格）：parent 是「貼在哪個物件上」，不是「放在哪個箱子裡」，箱子鎖著也碰得到 */
export const isOnSurface = (o: Pick<ObjectDef, 'kind'>) => o.kind === 'clue' || o.kind === 'hotspot';

/** 有密碼鎖、需要鑰匙，或是由進階規則打開（一開始就鎖著） */
export function isLockable(o: ObjectDef): boolean {
  return !!o.lock || o.requires != null || o.initialState === 'locked';
}

/** 沒有鎖也不用鑰匙、一開始鎖著，要靠進階規則打開 */
export const isRuleLocked = (o: ObjectDef) => !o.lock && o.requires == null && o.initialState === 'locked';

/** 用了不會消失的道具：打火機可以點很多個燭台、門禁卡可以刷很多道門（鑰匙、硬幣用一次就不見） */
export const isReusable = (item: ItemDef | undefined) => item?.icon === 'lighter' || item?.icon === 'magnifier' || item?.icon === 'card';

/** requires 填這個 = 任何一個打火機都可以點 */
export const ANY_LIGHTER = '*lighter';

/** 打開這個物件可以用哪些道具（任何打火機 → 專案裡所有打火機）；不用道具就是空的 */
export function requiredItems(project: Project, o: ObjectDef): string[] {
  if (!o.requires) return [];
  if (o.requires === ANY_LIGHTER) return project.items.filter(i => i.icon === 'lighter').map(i => i.id);
  return [o.requires];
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
    const say = (text: string | undefined): Action[] => (text ? [{ action: 'ui.message', text }] : []);

    // 暗格：點一下打開，拿到裡面的東西；打開後再點，再顯示一次上面的字
    if (o.kind === 'hotspot') {
      const found = o.gives ? `獲得：${itemName(o.gives)}` : '';
      const text = [o.message, found].filter(Boolean).join('｜') || '裡面是空的。';
      rules.push({
        id: `auto_${o.id}_open`,
        when: { event: 'object.clicked', target: o.id },
        if: [{ type: 'objectState', target: o.id, state: 'closed' }],
        then: [
          { action: 'object.setState', target: o.id, state: 'open' },
          ...(o.gives ? [{ action: 'inventory.add', item: o.gives } as const] : []),
          { action: 'ui.message', text },
        ],
      });
      if (o.message) {
        rules.push({
          id: `auto_${o.id}_reread`,
          when: { event: 'object.clicked', target: o.id },
          if: [{ type: 'objectState', target: o.id, state: 'open' }],
          then: say(o.message),
        });
      }
      continue;
    }

    // 放在有鎖（或有蓋子）的箱子裡時，要等箱子打開才能互動
    const parent = o.parent ? objects.get(o.parent) : undefined;
    // 放在箱子「上面」的東西（onTop）不用等箱子打開
    const parentOpen: Condition[] = parent && gatesContents(parent) && !o.onTop ? [{ type: 'objectState', target: parent.id, state: 'open' }] : [];
    const opened: Condition[] = [...parentOpen, ...(isLockable(o) ? [{ type: 'objectState', target: o.id, state: 'open' } as const] : [])];

    // 沒上鎖的有蓋箱子：點一下打開
    if (opensOnClick(o)) {
      rules.push({
        id: `auto_${o.id}_lid`,
        when: { event: 'object.clicked', target: o.id },
        if: [{ type: 'objectState', target: o.id, state: 'closed' }, ...parentOpen],
        then: [{ action: 'object.setState', target: o.id, state: 'open' }],
      });
    }

    if (o.lock) {
      // 時鐘轉到正確時間：打開設定的東西（opens）
      const target = o.opens ? objects.get(o.opens) : undefined;
      rules.push({
        id: `auto_${o.id}_solved`,
        when: { event: 'lock.solved', target: o.id },
        then: [
          { action: 'object.setState', target: o.id, state: 'open' },
          ...(target ? [{ action: 'object.setState', target: target.id, state: 'open' } as const] : []),
          ...say(o.openMessage ?? (target ? `「${target.name}」打開了！` : '喀噠！打開了。')),
        ],
      });
    }

    // 每個可以用的道具各一條規則（任何打火機都可以的話，每個打火機一條）
    for (const need of requiredItems(project, o)) {
      const keep = isReusable(project.items.find(i => i.id === need));
      rules.push({
        id: need === o.requires ? `auto_${o.id}_unlock` : `auto_${o.id}_unlock_${need}`,
        when: { event: 'item.used', item: need, target: o.id },
        if: [{ type: 'objectState', target: o.id, state: 'locked' }],
        then: [
          { action: 'object.setState', target: o.id, state: 'open' },
          ...(keep ? [] : [{ action: 'inventory.remove', item: need } as const]),
          ...say(o.openMessage ?? (o.kind === 'candle' ? '蠟燭點著了。' : '打開了！')),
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

  // 道具組合：兩個道具都在背包裡 → 兩個都拿走，換成組合出來的道具
  for (const c of project.combos ?? []) {
    if (!c.a || !c.b || c.a === c.b || !c.result) continue;
    rules.push({
      id: `auto_combo_${c.id}`,
      when: comboTrigger(c.a, c.b),
      if: [{ type: 'hasItem', item: c.a }, { type: 'hasItem', item: c.b }],
      then: [
        { action: 'inventory.remove', item: c.a },
        { action: 'inventory.remove', item: c.b },
        { action: 'inventory.add', item: c.result },
        { action: 'ui.message', text: c.message?.trim() || `組合成功！獲得：${itemName(c.result)}` },
      ],
    });
  }
  return rules;
}
