import { compileRules, initialStateOf } from './compile';
import { checkAnswer, sequenceButtons } from './locks';
import type { Action, Condition, ItemDef, ObjectDef, Project, Rule, Trigger } from './types';

/** 遊戲進度：所在房間、背包、每個物件的狀態、已解開的鎖 */
export interface EngineSnapshot {
  scene: string;
  inventory: string[];
  states: [string, string][];
  solved: string[];
  /** 按鈕順序鎖：每個鎖目前按了哪些按鈕（還沒按滿） */
  presses?: [string, string[]][];
}

/** 引擎通知畫面的事件 */
export type GameEvent =
  | { type: 'message'; text: string }
  | { type: 'state'; target: string; state: string }
  | { type: 'inventory' }
  | { type: 'scene'; scene: string }
  | { type: 'end'; text: string }
  /** 按錯了（按鈕順序不對）：畫面播放錯誤音效 */
  | { type: 'wrong'; text: string };

/**
 * 規則引擎：保存遊戲狀態（所在場景、物件狀態、背包、已解開的鎖），
 * 收到觸發後找出符合的規則並執行動作。不碰任何畫面。
 */
export class GameEngine {
  scene: string;
  readonly inventory: string[] = [];
  private readonly states = new Map<string, string>();
  private readonly solved = new Set<string>();
  /** 按鈕順序鎖 → 目前按了哪些按鈕 */
  private readonly presses = new Map<string, string[]>();
  private readonly objects = new Map<string, ObjectDef>();
  private readonly listeners = new Set<(e: GameEvent) => void>();
  /** 物件設定自動產生的規則 + 使用者自訂的規則 */
  readonly rules: Rule[];

  constructor(readonly project: Project) {
    const start = project.meta.startScene;
    this.scene = project.scenes.some(s => s.id === start) ? start : project.scenes[0]?.id ?? '';
    for (const s of project.scenes) {
      for (const o of s.objects) {
        this.objects.set(o.id, o);
        this.states.set(o.id, initialStateOf(o));
      }
    }
    this.rules = [...compileRules(project), ...project.rules];
  }

  on(fn: (e: GameEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  object(id: string): ObjectDef | undefined {
    return this.objects.get(id);
  }

  item(id: string): ItemDef | undefined {
    return this.project.items.find(i => i.id === id);
  }

  stateOf(id: string): string {
    return this.states.get(id) ?? '';
  }

  isSolved(lockOwnerId: string): boolean {
    return this.solved.has(lockOwnerId);
  }

  /** 目前的遊戲進度（可通關檢查器用來來回試不同的走法，之後也能用來存檔） */
  snapshot(): EngineSnapshot {
    return { scene: this.scene, inventory: [...this.inventory], states: [...this.states], solved: [...this.solved], presses: [...this.presses].map(([k, v]) => [k, [...v]]) };
  }

  restore(s: EngineSnapshot) {
    this.scene = s.scene;
    this.inventory.splice(0, this.inventory.length, ...s.inventory);
    this.states.clear();
    for (const [k, v] of s.states) this.states.set(k, v);
    this.solved.clear();
    for (const id of s.solved) this.solved.add(id);
    this.presses.clear();
    for (const [k, v] of s.presses ?? []) this.presses.set(k, [...v]);
  }

  /** 觸發事件；回傳是否有任何規則被執行 */
  trigger(t: Trigger): boolean {
    // 先找出全部符合的規則再執行，避免前一條規則改了狀態影響後一條的判斷
    const matched = this.rules.filter(r => matches(r.when, t) && (r.if ?? []).every(c => this.check(c)));
    for (const rule of matched) for (const a of rule.then) this.run(a);
    return matched.length > 0;
  }

  /** 直接走到某個房間（畫面左右的轉向箭頭用） */
  goto(sceneId: string) {
    this.run({ action: 'scene.goto', scene: sceneId });
  }

  /** 提交密碼；正確則記錄為已解開並觸發 lock.solved */
  submitLock(objectId: string, input: string): boolean {
    const lock = this.objects.get(objectId)?.lock;
    if (!lock || this.solved.has(objectId) || !checkAnswer(lock, input)) return false;
    this.solved.add(objectId);
    this.trigger({ event: 'lock.solved', target: objectId });
    return true;
  }

  /**
   * 玩家按下按鈕：記到每個用到這個按鈕的順序鎖裡；按滿了就檢查順序，
   * 對了就打開（觸發 lock.solved），錯了就清掉重來並通知畫面。
   */
  press(buttonId: string) {
    for (const o of this.objects.values()) {
      const lock = o.lock;
      if (lock?.type !== 'sequence' || this.solved.has(o.id) || !sequenceButtons(lock).includes(buttonId)) continue;
      const list = [...(this.presses.get(o.id) ?? []), buttonId];
      if (list.length < lock.length) { this.presses.set(o.id, list); continue; }
      this.presses.delete(o.id);
      if (checkAnswer(lock, list.join(','))) {
        this.solved.add(o.id);
        this.trigger({ event: 'lock.solved', target: o.id });
      } else this.emit({ type: 'wrong', text: lock.wrongMessage ?? '好像按錯了順序…' });
    }
  }

  private check(c: Condition): boolean {
    switch (c.type) {
      case 'hasItem': return this.inventory.includes(c.item);
      case 'objectState': return this.stateOf(c.target) === c.state;
    }
  }

  private run(a: Action) {
    switch (a.action) {
      case 'object.setState':
        this.states.set(a.target, a.state);
        this.emit({ type: 'state', target: a.target, state: a.state });
        break;
      case 'inventory.add':
        if (!this.inventory.includes(a.item)) this.inventory.push(a.item);
        this.emit({ type: 'inventory' });
        break;
      case 'inventory.remove': {
        const i = this.inventory.indexOf(a.item);
        if (i >= 0) this.inventory.splice(i, 1);
        this.emit({ type: 'inventory' });
        break;
      }
      case 'ui.message':
        this.emit({ type: 'message', text: a.text });
        break;
      case 'scene.goto':
        // 資料有誤（房間被刪除）時不要讓遊戲壞掉
        if (!this.project.scenes.some(s => s.id === a.scene)) {
          this.emit({ type: 'message', text: '這扇門後面什麼都沒有…' });
          break;
        }
        this.scene = a.scene;
        this.emit({ type: 'scene', scene: a.scene });
        break;
      case 'game.end':
        this.emit({ type: 'end', text: a.text });
        break;
    }
  }

  private emit(e: GameEvent) {
    for (const fn of this.listeners) fn(e);
  }
}

/** 規則的 when 裡寫到的欄位都要和觸發相同 */
function matches(when: Trigger, t: Trigger): boolean {
  const w = when as Record<string, unknown>, x = t as Record<string, unknown>;
  return Object.keys(w).every(k => w[k] === x[k]);
}
