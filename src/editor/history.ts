/** 連續打字時，間隔這麼短（ms）的修改合併成一次復原 */
const MERGE_WINDOW = 1500;
const LIMIT = 100;

/** 復原 / 重做：每次修改前存一份專案的快照（JSON 文字） */
export class History {
  private readonly undoStack: string[] = [];
  private readonly redoStack: string[] = [];
  private lastKey = '';
  private lastTime = 0;

  /** mergeKey 相同且時間很近的修改（例如連續打字）只記一次 */
  record(snapshot: string, mergeKey = '') {
    const now = performance.now();
    const merge = mergeKey && mergeKey === this.lastKey && now - this.lastTime < MERGE_WINDOW;
    this.lastKey = mergeKey;
    this.lastTime = now;
    if (merge) return;
    this.undoStack.push(snapshot);
    if (this.undoStack.length > LIMIT) this.undoStack.shift();
    this.redoStack.length = 0;
  }

  undo(current: string): string | null {
    const s = this.undoStack.pop();
    if (s === undefined) return null;
    this.redoStack.push(current);
    this.lastKey = '';
    return s;
  }

  redo(current: string): string | null {
    const s = this.redoStack.pop();
    if (s === undefined) return null;
    this.undoStack.push(current);
    this.lastKey = '';
    return s;
  }

  get canUndo() { return this.undoStack.length > 0; }
  get canRedo() { return this.redoStack.length > 0; }
}
