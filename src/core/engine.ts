import { compileRules, initialStateOf } from './compile';
import { comboTrigger } from './items';
import { checkAnswer, sequenceButtons } from './locks';
import type { Action, CompareOp, Condition, ItemDef, ObjectDef, Project, Rule, Trigger } from './types';

/** 遊戲進度：所在房間、背包、每個物件的狀態、已解開的鎖 */
export interface EngineSnapshot {
  scene: string;
  inventory: string[];
  states: [string, string][];
  solved: string[];
  /** 按鈕順序鎖：每個鎖最近按的幾顆按鈕（最多比答案少一顆） */
  presses?: [string, string[]][];
  /** 進階規則的變數 */
  vars?: [string, number][];
  /** 玩家轉過的時鐘指著幾點（HH:MM） */
  clocks?: [string, string][];
}

/** 規則觸發規則（例如燭台點著 → 變數 +1 → 門打開）一次最多連鎖幾次，避免規則互相觸發停不下來 */
const MAX_CHAIN = 200;

/** 引擎通知畫面的事件 */
export type GameEvent =
  | { type: 'message'; text: string }
  | { type: 'state'; target: string; state: string }
  | { type: 'inventory' }
  | { type: 'scene'; scene: string }
  | { type: 'end'; text: string };

/**
 * 規則引擎：保存遊戲狀態（所在場景、物件狀態、背包、已解開的鎖），
 * 收到觸發後找出符合的規則並執行動作。不碰任何畫面。
 */
export class GameEngine {
  scene: string;
  readonly inventory: string[] = [];
  private readonly states = new Map<string, string>();
  private readonly solved = new Set<string>();
  /** 按鈕順序鎖 → 最近按的幾顆按鈕 */
  private readonly presses = new Map<string, string[]>();
  /** 進階規則的變數 */
  private readonly vars = new Map<string, number>();
  /** 玩家轉過的時鐘指著幾點（沒轉過的照物件設定的時間） */
  private readonly clocks = new Map<string, string>();
  /** 規則造成的變化（物件狀態、變數）引發的下一批觸發，等目前的規則做完才依序處理 */
  private readonly queue: Trigger[] = [];
  private draining = false;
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
    for (const v of project.variables ?? []) this.vars.set(v.name, v.initial);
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

  variable(name: string): number {
    return this.vars.get(name) ?? 0;
  }

  /** 玩家把這個時鐘轉到幾點（沒轉過是 undefined） */
  clockTime(id: string): string | undefined {
    return this.clocks.get(id);
  }

  setClock(id: string, time: string) {
    this.clocks.set(id, time);
  }

  isSolved(lockOwnerId: string): boolean {
    return this.solved.has(lockOwnerId);
  }

  /** 目前的遊戲進度（可通關檢查器用來來回試不同的走法，之後也能用來存檔） */
  snapshot(): EngineSnapshot {
    return {
      scene: this.scene, inventory: [...this.inventory], states: [...this.states], solved: [...this.solved],
      presses: [...this.presses].map(([k, v]) => [k, [...v]]), vars: [...this.vars], clocks: [...this.clocks],
    };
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
    this.vars.clear();
    for (const [k, v] of s.vars ?? []) this.vars.set(k, v);
    this.clocks.clear();
    for (const [k, v] of s.clocks ?? []) this.clocks.set(k, v);
  }

  /** 觸發事件；回傳是否有任何規則被執行 */
  trigger(t: Trigger): boolean {
    const fired = this.fire(t);
    if (this.draining) return fired;
    // 規則引發的變化排隊處理：例如燭台的「蠟燭點著了」先顯示，接著才是它造成的「門打開了」
    this.draining = true;
    try {
      for (let n = 0; this.queue.length && n < MAX_CHAIN; n++) this.fire(this.queue.shift()!);
    } finally {
      this.queue.length = 0;
      this.draining = false;
    }
    return fired;
  }

  private fire(t: Trigger): boolean {
    // 先找出全部符合的規則再執行，避免前一條規則改了狀態影響後一條的判斷
    const matched = this.rules.filter(r => matches(r.when, t) && (r.if ?? []).every(c => this.check(c)));
    for (const rule of matched) for (const a of rule.then) this.run(a);
    return matched.length > 0;
  }

  /** 這兩個道具現在組合得起來嗎（組合了會有規則被執行）；選了道具時用來讓組得起來的道具亮起來 */
  canCombine(x: string, y: string): boolean {
    if (x === y || !this.inventory.includes(x) || !this.inventory.includes(y)) return false;
    const t = comboTrigger(x, y);
    return this.rules.some(r => matches(r.when, t) && (r.if ?? []).every(c => this.check(c)));
  }

  /** 玩家在背包裡把兩個道具組合在一起；回傳有沒有組合成功（有規則被執行） */
  combine(x: string, y: string): boolean {
    if (x === y || !this.inventory.includes(x) || !this.inventory.includes(y)) return false;
    return this.trigger(comboTrigger(x, y));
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
   * 玩家按下按鈕：記到每個用到這個按鈕的順序鎖裡。可以一直按下去，
   * 只要「最近按的那幾下」剛好是答案就打開（觸發 lock.solved）；按錯不用重來，
   * 例如答案是 紅藍紅綠，按 紅紅藍紅綠 也會打開。
   */
  press(buttonId: string) {
    for (const o of this.objects.values()) {
      const lock = o.lock;
      if (lock?.type !== 'sequence' || lock.length < 1 || this.solved.has(o.id) || !sequenceButtons(lock).includes(buttonId)) continue;
      const recent = [...(this.presses.get(o.id) ?? []), buttonId].slice(-lock.length);
      if (recent.length === lock.length && checkAnswer(lock, recent.join(','))) {
        this.presses.delete(o.id);
        this.solved.add(o.id);
        this.trigger({ event: 'lock.solved', target: o.id });
      } else this.presses.set(o.id, recent.slice(1 - lock.length));   // 只要留最近的（答案長度 - 1）下
    }
  }

  private check(c: Condition): boolean {
    switch (c.type) {
      case 'hasItem': return this.inventory.includes(c.item);
      case 'objectState': return this.stateOf(c.target) === c.state;
      case 'variable': return compare(this.variable(c.name), c.op, c.value);
    }
  }

  private run(a: Action) {
    switch (a.action) {
      case 'object.setState': {
        const before = this.stateOf(a.target);
        this.states.set(a.target, a.state);
        this.emit({ type: 'state', target: a.target, state: a.state });
        if (before !== a.state) this.queue.push({ event: 'object.state', target: a.target, state: a.state });
        break;
      }
      case 'variable.set':
      case 'variable.add': {
        const before = this.variable(a.name);
        const after = a.action === 'variable.set' ? a.value : before + a.value;
        this.vars.set(a.name, after);
        if (after !== before) this.queue.push({ event: 'variable.changed', name: a.name });
        break;
      }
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

function compare(v: number, op: CompareOp, target: number): boolean {
  return op === '>=' ? v >= target : op === '<=' ? v <= target : v === target;
}

/** 規則的 when 裡寫到的欄位都要和觸發相同 */
function matches(when: Trigger, t: Trigger): boolean {
  const w = when as Record<string, unknown>, x = t as Record<string, unknown>;
  return Object.keys(w).every(k => w[k] === x[k]);
}
