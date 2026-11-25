import type { ItemDef, ObjectDef, ObjectKind, Project, Rule, SceneDef, Vec3 } from '../core/types';
import { ANY_LIGHTER, allObjects } from '../core/compile';
import { findCombo } from '../core/items';
import { LOCK_LABEL } from '../core/locks';
import { isContainer } from '../objects/containers';
import { renderCombos } from './combosPanel';
import { chapterLabel, groupScenes, moveSceneNextTo, moveSceneToChapter, sceneLabel } from '../core/chapters';
import { newId } from '../core/ids';
import { formatAnswer } from '../core/locks';
import { ownRules, rulesUsingObject } from '../core/references';
import { describeStep, solveProject, type SolveResult, type SolveStep } from '../core/solver';
import { issueKey, parseProject, validateProject, type Issue } from '../core/validate';
import { TEMPLATES } from '../data/templates';
import { saveProject } from '../data/storage';
import { h } from '../ui/dom';
import { toast } from '../ui/overlays';
import { PALETTE, createClue, createHotspot, createObject, createScene, isSurfaceKind, type Placement, type SurfaceKind } from './catalog';
import { buildGameHtml, download, safeFileName, type ExportQuality } from './exportGame';
import { History } from './history';
import { renderFlowMap, type FlowCamera, type FlowEdge, type FlowNode } from './flowMap';
import { renderRoomMap } from './roomMap';
import { UNDO_HINT, UNDO_HINT_RULES, askConfirm, askText, isModalOpen, showNotice } from './modal';
import { renderRules } from './rulesPanel';
import { kindIcon } from './kindIcons';
import { moveInto, renderObjectInspector, renderSceneInspector, type EditOptions, type EditorContext } from './inspector';
import { findTraySpot, freeSpotNear, freeTraySpot, isContainable, overlapPairs } from './layout';
import { Stage } from './stage';
import { SymbolPicker } from './symbolPicker';

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** 全新的空白專案：一個空房間 */
export function blankProject(): Project {
  const scene = createScene(1);
  scene.name = '第一個房間';
  return { meta: { title: '我的謎題', startScene: scene.id }, items: [], scenes: [scene], rules: [] };
}

/**
 * 編輯器：左邊選房間與加入物件，中間 3D 畫面拖曳擺放，右邊設定屬性。
 * 所有修改都經過 edit()，統一處理復原、自動儲存與畫面更新。
 */
export class Editor implements EditorContext {
  project: Project;
  private sceneId: string;
  private selected: string | null = null;
  private readonly history = new History();
  private readonly stage: Stage;
  private saveTimer = 0;
  private stageTimer = 0;
  private dragSnapshot = '';
  private issues: Issue[] = [];
  /** 可通關檢查的結果；謎題的設定（不含位置）沒變就不重算 */
  private solve: { signature: string; result: SolveResult | null } = { signature: '', result: null };
  /** 謎題流程圖裡拖過的格子位置（換專案時清掉） */
  private flowMoved = new Map<string, { x: number; y: number }>();
  /** 房間地圖裡拖過的格子位置（換專案時清掉） */
  private mapMoved = new Map<string, { x: number; y: number }>();
  /** 「點表面貼上線索」模式 */
  private placing = false;
  /** 正在貼的是線索文字還是暗格 */
  private placingKind: SurfaceKind = 'clue';
  /** 正在從左側清單拖曳的物件 */
  private listDrag: string | null = null;
  /** 左側欄（物件很多時可以捲動） */
  private leftPanel!: HTMLElement;
  /** 拖曳到左側欄上下邊緣時自動捲動的速度（px / 每幀），0 = 不捲 */
  private scrollSpeed = 0;
  private scrollFrame = 0;
  /** 拖曳時出現的「拿出來放在地上」區域 */
  private readonly floorDrop = h('div', { className: 'ed-drop-floor', textContent: '⬇ 拿出來放在地上' });

  private readonly titleInput = h('input', { className: 'ed-title', type: 'text', title: '專案名稱' });
  private readonly undoBtn = h('button', { className: 'ghost small', textContent: '↶ 復原', title: 'Ctrl+Z' });
  private readonly redoBtn = h('button', { className: 'ghost small', textContent: '↷ 重做', title: 'Ctrl+Y' });
  private readonly saveState = h('span', { className: 'ed-save' });
  private readonly issueBtn = h('button', { className: 'ed-issues-btn' });
  private readonly issuePanel = h('div', { className: 'ed-issues' });
  private symbols!: SymbolPicker;
  private readonly sceneList = h('div', { className: 'ed-list' });
  private readonly objectList = h('div', { className: 'ed-list' });
  private readonly inspector = h('div', { className: 'ed-inspector' });
  private readonly stageHint = h('div', { className: 'ed-stage-hint' });
  private readonly focusBar = h('div', { className: 'ed-focus-bar' });

  constructor(root: HTMLElement, project: Project) {
    this.project = project;
    this.sceneId = project.meta.startScene;
    if (!project.scenes.some(s => s.id === this.sceneId)) this.sceneId = project.scenes[0].id;

    const stageEl = h('main', { className: 'ed-stage' }, this.stageHint, this.focusBar);
    this.symbols = new SymbolPicker(root);
    root.append(this.buildTopBar(), this.buildLeft(), stageEl, h('aside', { className: 'ed-right' }, this.inspector), this.issuePanel, this.symbols.panel);
    // 編輯器需要滑鼠和寬螢幕；手機上只顯示提醒（遊玩畫面和匯出的遊戲才有手機版）
    root.append(h('div', { className: 'ed-mobile-note' }, '編輯器請用電腦操作比較順手；做好的謎題「匯出遊戲」後可以用手機玩。'));

    this.stage = new Stage(stageEl, {
      onSelect: id => this.select(id),
      onDragStart: () => { this.dragSnapshot = JSON.stringify(this.project); },
      onDrag: (id, p) => this.dragTo(id, p),
      onSurfaceDrag: (id, placement) => this.stickTo(id, placement),
      onDragEnd: () => this.edit(() => {}, { snapshot: this.dragSnapshot, rebuildInspector: true }),
      onPlace: placement => this.placeOnSurface(placement),
    });

    this.bindKeys();
    this.bindFloorDrop();
    this.bindAutoScroll();
    this.renderAll();
  }

  get scene(): SceneDef {
    return this.project.scenes.find(s => s.id === this.sceneId)!;
  }

  // ---------- 修改的統一入口 ----------

  edit(fn: () => void, opts: EditOptions & { snapshot?: string } = {}) {
    this.history.record(opts.snapshot ?? JSON.stringify(this.project), opts.snapshot ? '' : opts.merge);
    fn();
    this.afterChange(opts);
  }

  private afterChange(opts: EditOptions = {}) {
    this.scheduleSave();
    if (opts.deferStage) {
      clearTimeout(this.stageTimer);
      this.stageTimer = window.setTimeout(() => this.showStage(), 300);
    } else {
      this.showStage();
    }
    if (opts.rebuildInspector) this.renderInspector();
    this.renderLists();
  }

  private scheduleSave() {
    this.saveState.textContent = '儲存中…';
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.saveNow(), 400);
  }

  saveNow(): boolean {
    clearTimeout(this.saveTimer);
    const ok = saveProject(this.project);
    this.saveState.textContent = ok ? '✓ 已自動儲存' : '⚠ 無法儲存（瀏覽器不允許）';
    this.saveState.classList.toggle('warn', !ok);
    return ok;
  }

  private undo() { this.restore(this.history.undo(JSON.stringify(this.project))); }
  private redo() { this.restore(this.history.redo(JSON.stringify(this.project))); }

  private restore(snapshot: string | null) {
    if (!snapshot) return;
    this.project = JSON.parse(snapshot) as Project;
    if (!this.project.scenes.some(s => s.id === this.sceneId)) this.sceneId = this.project.meta.startScene;
    if (!this.project.scenes.some(s => s.id === this.sceneId)) this.sceneId = this.project.scenes[0].id;
    if (this.selected && !this.scene.objects.some(o => o.id === this.selected)) this.selected = null;
    this.stopPlacing();
    this.scheduleSave();
    this.renderAll();
  }

  /** 換一個全新的專案（新專案 / 範例 / 匯入），可以復原 */
  replaceProject(next: Project) {
    this.history.record(JSON.stringify(this.project));
    this.project = next;
    this.flowMoved.clear();
    this.mapMoved.clear();
    this.sceneId = next.meta.startScene;
    if (!next.scenes.some(s => s.id === this.sceneId)) this.sceneId = next.scenes[0].id;
    this.selected = null;
    this.stopPlacing();
    this.stage.focus(null);
    this.scheduleSave();
    this.renderAll();
  }

  // ---------- 選取與操作 ----------

  previewRoomColor(part: 'wall' | 'floor' | 'wainscot', from: [number, number, number], to: [number, number, number]) {
    this.stage.previewRoomColor(part, from, to);
  }

  select(id: string | null) {
    if (id === this.selected) return;
    // 特寫中選了別的物件（例如從左側清單）就回到房間
    const focused = this.stage.focused;
    if (focused && id && !this.isWithin(id, focused)) this.stage.focus(null);
    this.selected = id;
    this.showStage();
    this.renderInspector();
    this.renderLists();
  }

  /** id 是 ancestor 本身，或放在 / 貼在它上面的東西 */
  private isWithin(id: string, ancestor: string): boolean {
    for (let o = this.object(id); o; o = o.parent ? this.object(o.parent) : undefined) if (o.id === ancestor) return true;
    return false;
  }

  private openScene(id: string) {
    this.stage.focus(null);
    this.stopPlacing();
    if (id === this.sceneId) return this.select(null);
    this.sceneId = id;
    this.selected = null;
    this.renderAll();
  }

  get focusedId() {
    return this.stage.focused;
  }

  focus(id: string | null) {
    this.stopPlacing();
    if (id) this.selected = id;
    this.stage.focus(id);
    this.renderAll();
  }

  startPlacing(onObject?: string, kind: SurfaceKind = 'clue') {
    this.placingKind = kind;
    if (onObject) {
      this.selected = onObject;
      this.stage.focus(onObject);
    }
    this.placing = true;
    this.stage.setPlacing(true);
    this.renderAll();
  }

  private stopPlacing() {
    if (!this.placing) return;
    this.placing = false;
    this.stage.setPlacing(false);
  }

  /** 貼上新的線索或暗格；線索貼在有密碼鎖的箱子上時，預設文字就是那個密碼 */
  private placeOnSurface(placement: Placement) {
    const owner = placement.parent ? this.object(placement.parent) : undefined;
    const kind = this.placingKind;
    this.stopPlacing();
    if (kind === 'hotspot') {
      const { object, item } = createHotspot(placement);
      this.edit(() => {
        this.scene.objects.push(object);
        this.project.items.push(item);
        this.selected = object.id;
      }, { rebuildInspector: true });
      return;
    }
    const clue = createClue(placement, owner?.lock ? formatAnswer(owner.lock) : '1234');
    this.edit(() => {
      this.scene.objects.push(clue);
      this.selected = clue.id;
    }, { rebuildInspector: true });
  }

  /**
   * 線索、暗格拖到另一個表面（可能換貼到別的物件上）。
   * 線索文字會自動轉正方便閱讀；暗格的方向只由使用者在「方向」自己調，拖曳時不改
   */
  private stickTo(id: string, placement: Placement) {
    const o = this.object(id);
    if (!o) return;
    delete o.parent;
    delete o.part;
    Object.assign(o, o.kind === 'hotspot' ? { ...placement, rotationY: o.rotationY ?? 0 } : placement);
    if (!placement.parent) delete o.parent;
    if (!placement.part) delete o.part;
    this.showStage();
  }

  private object(id: string): ObjectDef | undefined {
    return this.scene.objects.find(o => o.id === id);
  }

  private dragTo(id: string, p: Vec3) {
    const o = this.object(id);
    if (!o) return;
    o.position = p;
    this.stage.moveNode(id, p);
  }

  private addObject(kind: ObjectKind) {
    if (isSurfaceKind(kind)) return this.startPlacing(undefined, kind);
    const { object, item } = createObject(kind, this.scene);
    this.edit(() => {
      this.scene.objects.push(object);
      if (item) this.project.items.push(item);
      this.selected = object.id;
    }, { rebuildInspector: true });
  }

  addKeyInto(chestId: string) {
    const { object, item } = createObject('key', this.scene);
    this.edit(() => {
      this.scene.objects.push(object);
      this.project.items.push(item!);
      moveInto(this.scene, object, chestId);
      this.selected = object.id;
    }, { rebuildInspector: true });
  }

  /** 在門通往的房間放一扇通回來的門 */
  addReturnDoor(doorId: string) {
    const door = this.object(doorId);
    const target = door?.goto ? this.project.scenes.find(s => s.id === door.goto) : undefined;
    if (!door || !target) return;
    const { object } = createObject('door', target);
    object.goto = this.scene.id;
    delete object.openMessage;
    this.edit(() => { target.objects.push(object); }, { rebuildInspector: true });
    toast(`已在「${target.name}」加了一扇回到「${this.scene.name}」的門`);
  }

  duplicateObject(id: string) {
    const src = this.object(id);
    if (!src) return;
    const copy = clone(src);
    copy.id = newId('obj');
    copy.name = `${src.name} 複本`;
    let item: ItemDef | undefined;
    if (src.gives) {
      item = { ...this.project.items.find(i => i.id === src.gives)!, id: newId('item'), name: copy.name };
      copy.gives = item.id;
    }
    if (isSurfaceKind(copy.kind)) {
      copy.position = slideAlongSurface(copy.position, copy.normal ?? [0, 0, 1], Number(copy.props?.size) || 0.1);
    } else if (copy.parent) {
      copy.position = freeTraySpot(this.scene, copy);
    } else {
      copy.position = freeSpotNear(this.scene, copy, src.position);
    }
    // 它自己的規則也複製一份，規則裡提到它的地方都換成複本（例如「當它被點了 → 把它變成打開」）
    const rules = ownRules(this.project, id).map(r => {
      const json = JSON.stringify(r).split(`"${id}"`).join(`"${copy.id}"`);
      return { ...JSON.parse(json) as Rule, id: newId('rule') };
    });
    this.edit(() => {
      this.scene.objects.push(copy);
      if (item) this.project.items.push(item);
      this.project.rules.push(...rules);
      this.selected = copy.id;
    }, { rebuildInspector: true });
  }

  async deleteObject(id: string) {
    const o = this.object(id);
    if (!o) return;
    // 會連帶刪掉別的東西、或有規則用到它的時候先問一下（一般的物件直接刪，可以復原）
    const attached = this.scene.objects.filter(x => x.parent === id && isSurfaceKind(x.kind)).length;
    const inside = this.scene.objects.filter(x => x.parent === id && !isSurfaceKind(x.kind)).length;
    // 它自己的規則（當它被點了…）跟著一起刪；別的規則用到它（例如「把它變成打開」）的要重新選物件
    const own = ownRules(this.project, id).length;
    const uses = rulesUsingObject(this.project, id) - own;
    const combos = o.gives ? this.combosUsingItem(o.gives) : 0;
    if ((attached || own || uses || combos) && !(await askConfirm({
      title: `刪除「${o.name || '（未命名）'}」？`,
      message: [
        attached ? `・貼在上面的 ${attached} 個線索、暗格會一起刪掉` : '',
        inside ? `・裡面的 ${inside} 樣東西會改放到旁邊的地上` : '',
        own ? `・它的 ${own} 條規則會一起刪掉` : '',
        uses ? `・有 ${uses} 條別的規則用到它，刪掉後那些規則要重新選物件` : '',
        combos ? `・用到它的 ${combos} 個道具組合會一起刪掉` : '',
      ],
      hint: UNDO_HINT, ok: '刪除', danger: true,
    }))) return;
    if (!this.object(id)) return;
    if (this.stage.focused === id) this.stage.focus(null);
    this.edit(() => {
      // 箱子裡的東西改放到箱子旁邊的地上；貼在上面的線索、暗格一起刪除
      const children = this.scene.objects.filter(x => x.parent === id);
      for (const child of children) if (!isSurfaceKind(child.kind)) moveInto(this.scene, child, undefined);
      const stuck = children.filter(c => isSurfaceKind(c.kind));
      const removed = new Set([id, ...stuck.map(c => c.id)]);
      const dropped = new Set([...removed].flatMap(x => ownRules(this.project, x)));
      this.project.rules = this.project.rules.filter(r => !dropped.has(r));
      this.scene.objects = this.scene.objects.filter(x => !removed.has(x.id));
      for (const x of [o, ...stuck]) if (x.gives) this.removeItem(x.gives);
      // 刪掉箱子裡（或貼在物件上）的東西後，選回它所在的物件，右側面板停在原本的箱子
      if (this.selected && removed.has(this.selected)) this.selected = o.parent && !removed.has(o.parent) ? o.parent : null;
    }, { rebuildInspector: true });
  }

  /**
   * 刪掉道具，並把需要它的鎖改成「還沒選鑰匙」；用到它的道具組合也一起刪掉，
   * 組合出來的道具如果沒有別的地方拿得到，也一起刪掉
   */
  private removeItem(itemId: string) {
    const p = this.project;
    p.items = p.items.filter(i => i.id !== itemId);
    for (const s of p.scenes) for (const o of s.objects) if (o.requires === itemId) o.requires = '';
    const dropped = (p.combos ?? []).filter(c => c.a === itemId || c.b === itemId || c.result === itemId);
    if (!dropped.length) return;
    p.combos = p.combos!.filter(c => !dropped.includes(c));
    if (!p.combos.length) delete p.combos;
    for (const c of dropped) if (c.result !== itemId) this.removeOrphanItem(c.result);
  }

  /** 組合出來的道具：沒有房間裡的東西給、也沒有別的組合做得出來時刪掉 */
  removeOrphanItem(itemId: string) {
    const p = this.project;
    const used = allObjects(p).some(o => o.gives === itemId) || (p.combos ?? []).some(c => c.result === itemId);
    if (!used && p.items.some(i => i.id === itemId)) this.removeItem(itemId);
  }

  /** 這個道具用在幾個道具組合裡（當材料或組合出來的） */
  combosUsingItem(itemId: string): number {
    return (this.project.combos ?? []).filter(c => c.a === itemId || c.b === itemId || c.result === itemId).length;
  }

  /** 新增房間：放進指定的大關（沒指定就放進目前房間所在的大關），排在那一關最後面 */
  private addScene(chapterId = this.scene.chapter) {
    const scene = createScene(this.project.scenes.length + 1);
    this.edit(() => {
      this.project.scenes.push(scene);
      moveSceneToChapter(this.project, scene.id, chapterId);
      this.sceneId = scene.id;
      this.selected = null;
    }, { rebuildInspector: true });
  }

  /** 新增大關（資料夾）；第一次新增時，現有的房間全部放進去 */
  private addChapter() {
    const p = this.project;
    const chapter = { id: newId('chapter'), name: '' };
    this.edit(() => {
      const first = !p.chapters?.length;
      (p.chapters ??= []).push(chapter);
      if (first) for (const s of p.scenes) s.chapter = chapter.id;
    }, { rebuildInspector: true });
  }

  private async renameChapter(id: string) {
    const c = this.project.chapters?.find(x => x.id === id);
    if (!c) return;
    const name = await askText({ title: '大關的名稱', message: `「${chapterLabel(this.project, c)}」要叫什麼名字？可以留空，只顯示第幾關。`, input: { value: c.name, placeholder: '例如：地下城' }, ok: '改名' });
    if (name === null) return;
    this.edit(() => { c.name = name.trim(); }, { rebuildInspector: true });
  }

  /** 刪掉大關：裡面的房間不會刪掉，改成不分大關 */
  private async deleteChapter(id: string) {
    const p = this.project;
    const c = p.chapters?.find(x => x.id === id);
    if (!c) return;
    const rooms = p.scenes.filter(s => s.chapter === id).length;
    if (!(await askConfirm({
      title: `刪除大關「${chapterLabel(p, c)}」？`,
      message: [rooms ? `裡面的 ${rooms} 個房間不會刪掉，會移到「不分大關」。` : '這個大關裡沒有房間。'],
      hint: UNDO_HINT, ok: '刪除大關', danger: true,
    }))) return;
    this.edit(() => {
      p.chapters = p.chapters?.filter(c => c.id !== id);
      for (const s of p.scenes) if (s.chapter === id) delete s.chapter;
      if (!p.chapters?.length) delete p.chapters;
    }, { rebuildInspector: true });
  }

  async deleteScene(id: string) {
    const scene = this.project.scenes.find(s => s.id === id);
    if (!scene || this.project.scenes.length < 2) return;
    if (!(await askConfirm({
      title: `刪除房間「${scene.name}」？`,
      message: [`房間裡的 ${scene.objects.length} 個物件會一起刪掉，通往這個房間的門、樓梯、轉向箭頭會變成還沒設定。`],
      hint: UNDO_HINT, ok: '刪除房間', danger: true,
    }))) return;
    if (!this.project.scenes.some(s => s.id === id) || this.project.scenes.length < 2) return;
    this.edit(() => {
      this.project.scenes = this.project.scenes.filter(s => s.id !== id);
      for (const o of scene.objects) if (o.gives) this.removeItem(o.gives);
      for (const s of this.project.scenes) {
        for (const o of s.objects) if (o.goto === id) delete o.goto;
        if (s.exits?.left === id) delete s.exits.left;
        if (s.exits?.right === id) delete s.exits.right;
      }
      if (this.project.meta.startScene === id) this.project.meta.startScene = this.project.scenes[0].id;
      this.sceneId = this.project.scenes[0].id;
      this.selected = null;
    }, { rebuildInspector: true });
  }

  // ---------- 試玩、檔案 ----------

  private async playtest() {
    const errors = this.issues.filter(i => i.level === 'error');
    if (errors.length && !(await askConfirm({
      title: '還要試玩嗎？',
      message: [`還有 ${errors.length} 個問題會讓遊戲卡住：`, ...errors.map(e => `・${e.text}`)],
      ok: '還是要試玩', cancel: '先去修',
    }))) return;
    if (!this.saveNow()) return showNotice('沒辦法試玩', '瀏覽器不允許儲存，請關閉無痕模式後再試一次。');
    const params = new URLSearchParams(location.search);
    params.set('play', '');
    location.search = params.toString();
  }

  private exportFile() {
    const data = JSON.stringify({ keysmith: 1, project: this.project }, null, 2);
    download(`${safeFileName(this.project.meta.title)}.keysmith.json`, data, 'application/json');
  }

  /** 房間地圖：所有房間和門、樓梯、左右轉向的連線；點房間就切換過去（樣子、操作和謎題流程圖一樣） */
  private openRoomMap() {
    const close = () => { dialog.classList.remove('show'); setTimeout(() => dialog.remove(), 300); };
    const map = renderRoomMap(this.project, this.sceneId, this.mapMoved, id => { close(); this.openScene(id); });
    const lost = this.project.scenes.filter(s => map.svg.querySelector(`.ed-flow-node.lost[data-id="${s.id}"]`)).length;
    const dialog = h('div', { className: 'dialog ed-export' },
      h('div', { className: 'ed-export-card ed-flow-card' },
        h('h3', {}, '房間地圖'),
        h('p', { className: 'help' }, '從左邊的「開始」往右看：越右邊離起始房間越遠。金色線＝門和樓梯，藍色虛線＝左右轉向（兩頭都有箭頭＝可以轉過去也轉回來），金色框＝現在編輯的房間。'),
        lost > 0 && h('p', { className: 'help warn' }, `⚠ 有 ${lost} 個房間玩家到不了（紅色框）：還沒有門、樓梯或左右轉向通往那裡。`),
        h('div', { className: 'ed-flow-view' }, map.svg),
        h('div', { className: 'ed-row ed-export-actions' },
          h('small', { className: 'help ed-flow-hint' }, '滾輪：放大縮小｜拖曳空白處：移動畫面｜拖曳格子：換位置｜點房間：切換過去'),
          h('button', { className: 'ghost', textContent: '⤢ 看全部', title: '縮放到剛好看得到整張圖', onclick: () => map.fit() }),
          h('button', { className: 'ghost', textContent: '↺ 重新排列', title: '拖過的格子回到原本自動排好的位置', onclick: () => map.relayout() }),
          h('button', { className: 'ghost', textContent: '關閉', onclick: close }))));
    dialog.addEventListener('pointerdown', e => { if (e.target === dialog) close(); });
    document.body.append(dialog);
    map.fit();
    requestAnimationFrame(() => dialog.classList.add('show'));
  }

  /** 進階規則：「當…如果…就…」和變數；改了馬上存起來（可以復原） */
  openRules() {
    const close = () => { dialog.classList.remove('show'); setTimeout(() => dialog.remove(), 300); };
    const body = h('div', { className: 'ed-rules-scroll' });
    const render = () => {
      const top = body.scrollTop;
      // 點了物件的規則摘要：關掉視窗，到那個房間選那個物件（規則在它的設定面板最下面）
      body.replaceChildren(renderRules(this, render, id => {
        const scene = this.project.scenes.find(s => s.objects.some(o => o.id === id));
        if (!scene) return;
        close();
        this.openScene(scene.id);
        this.select(id);
      }));
      body.scrollTop = top;
    };
    render();
    const dialog = h('div', { className: 'dialog ed-export' },
      h('div', { className: 'ed-export-card ed-rules-card' },
        h('h3', {}, '⚙ 進階規則'),
        h('p', { className: 'help' }, '物件設定（鎖、鑰匙、門）做不到的條件，用「當…如果…就…」設定。這裡放變數和跟單一物件無關的規則（例如「燭光 ≥ 2 就開門」）；某個物件被點了、點著了要做的事，在那個物件的設定最下面「規則」設定。'),
        body,
        h('div', { className: 'ed-row ed-export-actions' }, h('button', { className: 'ghost', textContent: '關閉', onclick: close }))));
    dialog.addEventListener('pointerdown', e => { if (e.target === dialog) close(); });
    document.body.append(dialog);
    requestAnimationFrame(() => dialog.classList.add('show'));
  }

  /** 道具組合：兩個道具在背包裡合成一個新的（例如鑰匙柄 + 鑰匙齒 = 鑰匙）；改了馬上存起來（可以復原） */
  openCombos() {
    const close = () => { dialog.classList.remove('show'); setTimeout(() => dialog.remove(), 300); };
    const body = h('div', { className: 'ed-rules-scroll' });
    const render = () => {
      const top = body.scrollTop;
      body.replaceChildren(renderCombos(this, render));
      body.scrollTop = top;
    };
    render();
    const dialog = h('div', { className: 'dialog ed-export' },
      h('div', { className: 'ed-export-card ed-rules-card' },
        h('h3', {}, '🔗 道具組合'),
        h('p', { className: 'help' }, '玩家在背包選一個道具、再點另一個，兩個就會合成新的道具。例如：鑰匙柄 + 鑰匙齒 = 完整的鑰匙。組合出來的道具不用放在房間裡，門或箱子的「需要哪一把鑰匙」可以直接選它。'),
        body,
        h('div', { className: 'ed-row ed-export-actions' }, h('button', { className: 'ghost', textContent: '關閉', onclick: close }))));
    dialog.addEventListener('pointerdown', e => { if (e.target === dialog) close(); });
    document.body.append(dialog);
    requestAnimationFrame(() => dialog.classList.add('show'));
  }

  /** 謎題流程圖：什麼東西打開什麼、密碼的線索在哪裡；點一格就跳到那個物件，拉線可以設定什麼打開什麼 */
  private openFlowMap() {
    const close = () => { dialog.classList.remove('show'); setTimeout(() => dialog.remove(), 300); };
    const help = h('p', { className: 'help' });
    const warn = h('p', { className: 'help warn' });
    const view = h('div', { className: 'ed-flow-view' });
    let flow: ReturnType<typeof renderFlowMap>;
    /** 畫（或改完後重畫）整張圖；camera 有值時維持原本看的地方 */
    const render = (camera?: FlowCamera) => {
      // 最快路線用可通關檢查器的結果；檢查清單有錯誤時它沒跑過，這裡自己算一次
      const solved = this.solve.result ?? solveProject(this.project);
      const changed = (done: Promise<boolean>) => { void done.then(ok => { if (ok) render(flow.camera); }); };
      flow = renderFlowMap(this.project, solved, this.flowMoved, {
        onOpen: (scene, object) => {
          close();
          this.openScene(scene);
          if (object) this.select(object);
        },
        onConnect: (from, to) => changed(this.flowConnect(from, to)),
        canEdit: e => this.flowCanEdit(e),
        onEdge: e => changed(this.flowEdge(e)),
      }, camera);
      const fastNote = flow.fastest != null
        ? `粉紅色粗線＝最快的破關路線（共 ${flow.fastest} 步），格子右上角的數字是經過的順序。`
        : solved.status === 'tooBig' ? '謎題太大，算不出最快的破關路線。' : '目前沒辦法通關，所以沒有標出最快的破關路線。';
      help.textContent = `從左邊的「開始」往右看：越右邊越晚才會解開。金色線＝用道具打開，灰色線＝打開後裡面有，藍色虛線＝通往房間，紫色虛線＝組合。${fastNote}`;
      warn.textContent = `⚠ 有 ${flow.warnings} 格要注意（橘色框）：密碼找不到對應的線索，或玩家到不了。找不到線索不一定是錯的，例如答案藏在圖片裡。`;
      warn.hidden = !flow.warnings;
      view.replaceChildren(flow.svg);
    };
    render();
    const dialog = h('div', { className: 'dialog ed-export' },
      h('div', { className: 'ed-export-card ed-flow-card' },
        h('h3', {}, '謎題流程'),
        help, warn,
        view,
        h('div', { className: 'ed-row ed-export-actions' },
          h('small', { className: 'help ed-flow-hint' }, '滾輪：放大縮小｜拖曳空白處：移動畫面｜拖曳格子：換位置｜點格子：跳到那個物件｜拉格子右邊的圓點到另一格：設定「這個打開那個」｜點線：拿掉'),
          h('button', { className: 'ghost', textContent: '⤢ 看全部', title: '縮放到剛好看得到整張圖', onclick: () => flow.fit() }),
          h('button', { className: 'ghost', textContent: '↺ 重新排列', title: '拖過的格子回到原本自動排好的位置', onclick: () => flow.relayout() }),
          h('button', { className: 'ghost', textContent: '關閉', onclick: close }))));
    dialog.addEventListener('pointerdown', e => { if (e.target === dialog) close(); });
    document.body.append(dialog);
    flow!.fit();
    requestAnimationFrame(() => dialog.classList.add('show'));
  }

  // ---------- 流程圖上拉線、點線 ----------

  private objectAnywhere(id: string | undefined): ObjectDef | undefined {
    return id ? allObjects(this.project).find(o => o.id === id) : undefined;
  }

  private itemName(id: string | undefined): string {
    return this.project.items.find(i => i.id === id)?.name ?? '道具';
  }

  /** 從流程圖拉線打開這種東西：箱子、櫃子、書桌、保險箱、門、樓梯、信封；燭台只能用打火機 */
  private static canBeOpened(o: ObjectDef): boolean {
    return isContainer(o.kind) || o.kind === 'door' || o.kind === 'stairs' || o.kind === 'letter';
  }

  /** 只是「A 打開後 B 跟著打開」的簡單規則（流程圖拉線做出來的）：可以直接從流程圖拿掉 */
  private static isLinkRule(r: Rule): boolean {
    return !r.if?.length && r.when.event === 'object.state' && r.then.length <= 2
      && r.then.some(a => a.action === 'object.setState')
      && r.then.every(a => a.action === 'object.setState' || a.action === 'ui.message');
  }

  /** 拉線：from 格 → to 格。回傳有沒有改東西（有的話重畫流程圖） */
  private async flowConnect(from: FlowNode, to: FlowNode): Promise<boolean> {
    const p = this.project;
    const tip = (text: string) => { toast(text); return false; };

    // 開始 → 房間：玩家從這個房間開始
    if (from.kind === 'start') {
      if (to.kind !== 'room' || !to.scene) return tip('「開始」只能連到房間：玩家會從那個房間開始玩。');
      if (p.meta.startScene === to.scene) return tip(`玩家本來就是從「${to.title}」開始`);
      this.edit(() => { p.meta.startScene = to.scene!; }, { rebuildInspector: true });
      toast(`玩家會從「${to.title}」開始玩`);
      return true;
    }

    // 道具 → 道具：組合
    if (from.kind === 'item' && to.kind === 'item') {
      const a = from.item!, b = to.item!;
      if (findCombo(p, a, b)) return tip(`「${from.title}」和「${to.title}」已經可以組合了`);
      const name = await askText({
        title: `「${from.title}」和「${to.title}」組合起來變成什麼？`,
        message: '玩家在背包選了其中一個、再點另一個，兩個就會合成新的道具（新的道具預設是一把鑰匙，可以在「🔗 道具組合」換樣子）。',
        input: { value: '完整的鑰匙', placeholder: '新道具的名稱', maxLength: 20 }, ok: '建立組合',
      });
      if (name === null) return false;
      this.edit(() => {
        const item: ItemDef = { id: newId('item'), name: name.trim() || '完整的鑰匙', description: '把兩樣東西組合起來做成的。', icon: 'key' };
        p.items.push(item);
        (p.combos ??= []).push({ id: newId('combo'), a, b, result: item.id });
      }, { rebuildInspector: true });
      toast('已建立道具組合，可以在左邊「🔗 道具組合」修改');
      return true;
    }

    // 門 / 樓梯 → 房間：通往那個房間
    if (to.kind === 'room') {
      const door = this.objectAnywhere(from.object);
      if (!door || (door.kind !== 'door' && door.kind !== 'stairs')) return tip('只有門和樓梯可以連到房間：玩家打開門後會走到那個房間。');
      if (door.goto === to.scene) return tip(`「${door.name}」本來就通往「${to.title}」`);
      this.edit(() => { door.goto = to.scene; }, { rebuildInspector: true });
      toast(`「${door.name}」改成通往「${to.title}」`);
      return true;
    }
    if (to.kind === 'start') return tip('不能連到「開始」');
    if (to.kind === 'item') return tip('道具要「打開後拿到」的話，請在房間裡把它拖進箱子（或藏進暗格）。');

    const target = this.objectAnywhere(to.object);
    if (!target) return false;

    // 道具 → 鎖、門、通關的信：用這個道具打開
    if (from.kind === 'item') {
      const item = p.items.find(i => i.id === from.item);
      if (!item) return false;
      const lighterOnCandle = target.kind === 'candle' && item.icon === 'lighter';
      if (!Editor.canBeOpened(target) && !lighterOnCandle) return tip(`「${target.name}」沒辦法用道具打開`);
      if (target.requires === item.id) return tip(`「${target.name}」本來就是用「${item.name}」打開`);
      const before = target.lock ? `原本的${LOCK_LABEL[target.lock.type]}會拿掉。`
        : target.requires ? `原本需要「${target.requires === ANY_LIGHTER ? '任何打火機' : this.itemName(target.requires)}」，會換掉。`
          : target.initialState === 'locked' ? '原本是「由進階規則打開」，會改成用道具。' : '';
      if (!(await askConfirm({
        title: `改成用「${item.name}」打開「${target.name}」？`,
        message: [before, `玩家要在背包選「${item.name}」再點「${target.name}」才會打開。`].filter(Boolean),
        hint: UNDO_HINT_RULES, ok: '改成這樣',
      }))) return false;
      this.edit(() => {
        delete target.lock;
        delete target.initialState;
        target.requires = item.id;
        if (!target.openMessage && target.kind !== 'candle') target.openMessage = `用${item.name}打開了！`;
      }, { rebuildInspector: true });
      return true;
    }

    // 鎖 / 門 → 鎖 / 門 / 通關的信：A 打開後，B 跟著打開（加一條進階規則）
    const source = this.objectAnywhere(from.object);
    if (!source) return false;
    if (!Editor.canBeOpened(target)) return tip(`「${target.name}」沒辦法設定成被打開`);
    const already = p.rules.some(r => r.when.event === 'object.state' && r.when.target === source.id
      && r.then.some(a => a.action === 'object.setState' && a.target === target.id && a.state === 'open'));
    if (already) return tip(`「${source.name}」打開後，「${target.name}」本來就會跟著打開`);
    const before = target.lock ? `「${target.name}」原本的${LOCK_LABEL[target.lock.type]}會拿掉，改成「由進階規則打開」。`
      : target.requires != null ? `「${target.name}」原本要用鑰匙開，會改成「由進階規則打開」。` : '';
    if (!(await askConfirm({
      title: `「${source.name}」打開後，「${target.name}」跟著打開？`,
      message: [before, '會在「⚙ 進階規則」加一條規則，之後也可以在那裡修改。'].filter(Boolean),
      hint: UNDO_HINT_RULES, ok: '加上規則',
    }))) return false;
    this.edit(() => {
      delete target.lock;
      delete target.requires;
      target.initialState = 'locked';
      p.rules.push({
        id: newId('rule'),
        when: { event: 'object.state', target: source.id, state: 'open' },
        then: [{ action: 'object.setState', target: target.id, state: 'open' }, { action: 'ui.message', text: `「${target.name}」打開了！` }],
      });
    }, { rebuildInspector: true });
    return true;
  }

  /** 這條線能不能點：用道具打開、進階規則、組合、門通往的房間 */
  private flowCanEdit(e: FlowEdge): boolean {
    if (e.kind === 'combines') return true;
    if (e.kind === 'goes') return e.from.startsWith('obj:');
    return e.kind === 'opens';
  }

  /** 點線：問要不要拿掉。回傳有沒有改東西 */
  private async flowEdge(e: FlowEdge): Promise<boolean> {
    const p = this.project;
    if (e.kind === 'combines') {
      const combo = p.combos?.find(c => c.id === e.combo);
      if (!combo) return false;
      const resultName = this.itemName(combo.result);
      const orphan = !allObjects(p).some(o => o.gives === combo.result) && !p.combos!.some(c => c !== combo && c.result === combo.result);
      if (!(await askConfirm({
        title: `拿掉「${this.itemName(combo.a)}」＋「${this.itemName(combo.b)}」＝「${resultName}」這個組合？`,
        message: orphan ? [`組合出來的「${resultName}」也會刪掉，需要它的東西要重新選鑰匙。`] : [],
        hint: UNDO_HINT_RULES, ok: '拿掉', danger: true,
      }))) return false;
      this.edit(() => {
        p.combos = p.combos!.filter(c => c !== combo);
        if (!p.combos.length) delete p.combos;
        this.removeOrphanItem(combo.result);
      }, { rebuildInspector: true });
      return true;
    }

    const target = this.objectAnywhere(e.to.slice('obj:'.length));
    if (e.kind === 'goes') {
      const door = this.objectAnywhere(e.from.slice('obj:'.length));
      const room = p.scenes.find(s => `room:${s.id}` === e.to);
      if (!door || !room) return false;
      if (!(await askConfirm({ title: `「${door.name}」不再通往「${room.name}」？`, message: ['之後可以再拉一條線，或在門的設定裡選要通往哪裡。'], hint: UNDO_HINT_RULES, ok: '拿掉', danger: true }))) return false;
      this.edit(() => { delete door.goto; }, { rebuildInspector: true });
      return true;
    }
    if (!target) return false;

    // 用道具打開：拿掉之後不用鑰匙
    const item = e.from.startsWith('item:') ? e.from.slice('item:'.length) : null;
    if (item && (target.requires === item || (target.requires === ANY_LIGHTER && p.items.find(i => i.id === item)?.icon === 'lighter'))) {
      const name = target.requires === ANY_LIGHTER ? '打火機' : this.itemName(item);
      if (!(await askConfirm({
        title: `「${target.name}」不用「${name}」也能打開？`,
        message: [target.kind === 'candle' ? '蠟燭會改成一開始就點著。' : `「${target.name}」會改成不上鎖，一開始就是打開的。`],
        hint: UNDO_HINT_RULES, ok: '拿掉', danger: true,
      }))) return false;
      this.edit(() => { delete target.requires; }, { rebuildInspector: true });
      return true;
    }

    // 進階規則打開的：只有一條、而且是簡單的規則才在這裡拿掉，其他的請到進階規則改
    const rules = p.rules.filter(r => e.rules?.includes(r.id));
    if (rules.length !== 1 || !Editor.isLinkRule(rules[0])) {
      await showNotice('這條線是進階規則設定的', `條件比較複雜（${rules.length > 1 ? `用到 ${rules.length} 條規則` : '有條件或好幾個動作'}），請到左邊的「⚙ 進階規則」修改。`);
      return false;
    }
    const rule = rules[0];
    const others = p.rules.filter(r => r !== rule && r.then.some(a => a.action === 'object.setState' && a.target === target.id && a.state === 'open')).length;
    const fromName = this.objectAnywhere(e.from.slice('obj:'.length))?.name ?? e.from;
    if (!(await askConfirm({
      title: `拿掉「${fromName}」打開「${target.name}」這條規則？`,
      message: [others ? `還有別的規則會打開「${target.name}」。` : `「${target.name}」會改成不上鎖，一開始就是打開的（之後可以在它的設定裡重新上鎖）。`],
      hint: UNDO_HINT_RULES, ok: '拿掉', danger: true,
    }))) return false;
    this.edit(() => {
      p.rules = p.rules.filter(r => r !== rule);
      if (!others && target.initialState === 'locked' && !target.lock && target.requires == null) delete target.initialState;
    }, { rebuildInspector: true });
    return true;
  }

  /** 「新專案」視窗：空白專案或從模板開始 */
  private openNewProjectDialog() {
    const close = () => { dialog.classList.remove('show'); setTimeout(() => dialog.remove(), 300); };
    const pick = (make: () => Project) => { close(); this.replaceProject(make()); toast('已建立新專案（原本的內容可以按「↶ 復原」救回來）'); };
    const card = (icon: string, name: string, desc: string, make: () => Project) => h('button', { className: 'ed-template', onclick: () => pick(make) },
      h('span', { className: 'ed-template-icon' }, icon), h('span', {}, h('strong', {}, name), h('small', {}, desc)));
    const dialog = h('div', { className: 'dialog ed-export' },
      h('div', { className: 'ed-export-card' },
        h('h3', {}, '新專案'),
        h('p', { className: 'help' }, '從空白開始，或選一個模板再改成自己的內容。目前的專案會被換掉，但可以按「↶ 復原」救回來。'),
        h('div', { className: 'ed-templates' },
          card('📄', '空白專案', '一個空房間，從頭開始', blankProject),
          ...TEMPLATES.map(t => card(t.icon, t.name, t.desc, t.make))),
        h('div', { className: 'ed-row ed-export-actions' }, h('button', { className: 'ghost', textContent: '取消', onclick: close }))));
    dialog.addEventListener('pointerdown', e => { if (e.target === dialog) close(); });
    document.body.append(dialog);
    requestAnimationFrame(() => dialog.classList.add('show'));
  }

  /** 「匯出遊戲」視窗：選畫質後下載可以直接打開玩的 HTML 檔 */
  private openExportDialog() {
    const errors = this.issues.filter(i => i.level === 'error');
    let quality: ExportQuality = 'high';
    const choice = (q: ExportQuality, title: string, desc: string) => {
      const input = h('input', { type: 'radio', name: 'export-quality', checked: q === quality });
      input.onchange = () => { quality = q; };
      return h('label', { className: 'ed-export-choice' }, input, h('span', {}, h('strong', {}, title), h('small', {}, desc)));
    };
    const status = h('p', { className: 'ed-export-status' });
    const go = h('button', { className: 'primary', textContent: '⬇ 下載遊戲檔' });
    const close = () => { dialog.classList.remove('show'); setTimeout(() => dialog.remove(), 300); };
    const dialog = h('div', { className: 'dialog ed-export' },
      h('div', { className: 'ed-export-card' },
        h('h3', {}, '匯出遊戲'),
        h('p', { className: 'help' }, '會下載一個 .html 檔，傳給朋友後直接用瀏覽器打開就能玩，不需要安裝任何東西。密碼不會直接寫在檔案裡。'),
        errors.length > 0 && h('p', { className: 'help warn' }, `⚠ 還有 ${errors.length} 個會讓遊戲卡住的問題，建議先修好再匯出。`),
        h('div', { className: 'ed-export-choices' },
          choice('high', '原畫質', '畫面最清楚，適合電腦'),
          choice('low', '低畫質', '比較順暢、省電，適合手機或比較舊的電腦')),
        h('small', { className: 'help' }, '玩家之後還是可以在遊戲右上角的 ⚙ 切換畫質。'),
        status,
        h('div', { className: 'ed-row ed-export-actions' }, h('button', { className: 'ghost', textContent: '取消', onclick: close }), go)));
    dialog.addEventListener('pointerdown', e => { if (e.target === dialog) close(); });
    go.onclick = async () => {
      go.disabled = true;
      status.textContent = '正在產生遊戲檔…（第一次大約需要幾秒）';
      try {
        const html = await buildGameHtml(this.project, quality);
        download(`${safeFileName(this.project.meta.title)}.html`, html, 'text/html');
        status.textContent = `✓ 已下載（${(html.length / 1024 / 1024).toFixed(1)} MB）`;
        setTimeout(close, 1200);
      } catch (err) {
        status.textContent = `匯出失敗：${(err as Error).message}`;
        go.disabled = false;
      }
    };
    document.body.append(dialog);
    requestAnimationFrame(() => dialog.classList.add('show'));
  }

  private importFile() {
    const input = h('input', { type: 'file', accept: '.json,application/json' });
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      let project: Project | null = null;
      try { project = parseProject(JSON.parse(await file.text())); } catch { /* 下面統一提示 */ }
      if (!project || !project.scenes.length) return showNotice('沒辦法匯入', '這個檔案不是鑰匠工坊的專案檔。');
      this.replaceProject(project);
      toast(`已匯入「${project.meta.title}」`);
    };
    input.click();
  }

  // ---------- 畫面 ----------

  private buildTopBar() {
    this.titleInput.oninput = () => this.edit(() => { this.project.meta.title = this.titleInput.value; }, { merge: 'title' });
    this.undoBtn.onclick = () => this.undo();
    this.redoBtn.onclick = () => this.redo();
    // 檢查結果和特殊符號放在同一個位置，一次只開一個
    this.issueBtn.onclick = () => { this.symbols.toggle(false); this.issuePanel.classList.toggle('open'); };

    const fileBtn = (label: string, title: string, fn: () => void) => h('button', { className: 'ghost small', textContent: label, title, onclick: fn });
    return h('header', { className: 'ed-top' },
      h('div', { className: 'ed-brand' }, h('strong', {}, '鑰匠工坊'), h('small', {}, 'KEYSMITH')),
      this.titleInput,
      h('div', { className: 'ed-row' }, this.undoBtn, this.redoBtn,
        h('button', {
          className: 'ghost small', textContent: '✦ 符號', title: '特殊符號：點一下就插進文字欄位，或複製起來',
          onclick: () => { this.issuePanel.classList.remove('open'); this.symbols.toggle(); },
        })),
      this.saveState,
      h('div', { className: 'ed-spacer' }),
      this.issueBtn,
      h('div', { className: 'ed-row' },
        fileBtn('新專案', '從空白或模板開始一個新的謎題', () => this.openNewProjectDialog()),
        fileBtn('匯入', '從專案檔（.json）開啟', () => this.importFile()),
        fileBtn('匯出專案', '把專案存成檔案（.json），可以備份或給別人繼續編輯', () => this.exportFile())),
      h('button', { className: 'ghost', textContent: '🌐 匯出遊戲', title: '存成可以直接打開玩的 .html 檔，分享給別人', onclick: () => this.openExportDialog() }),
      h('button', { className: 'primary', textContent: '▶ 試玩', onclick: () => this.playtest() }),
    );
  }

  private buildLeft() {
    // 每一組可以展開、收合；收起來的組記在這台電腦的瀏覽器裡，下次打開還是一樣
    const closed = loadClosed(CLOSED_GROUPS_KEY);
    const palettes = PALETTE.map(group => {
      const el = h('details', { className: 'ed-fold', open: !closed.has(group.id) },
        h('summary', {}, kindIcon(group.icon, 'kind-icon small'), h('span', { className: 'grow' }, group.group), h('small', {}, `${group.items.length}`)),
        h('div', { className: 'ed-palette' }, ...group.items.map(p => h('button', {
          className: 'ed-card', title: p.desc, onclick: () => this.addObject(p.kind),
        }, kindIcon(p.kind, 'ed-card-icon'), h('strong', {}, p.label), h('small', {}, p.desc)))));
      el.dataset.group = group.id;
      el.ontoggle = () => {
        if (el.open) closed.delete(group.id); else closed.add(group.id);
        saveClosed(CLOSED_GROUPS_KEY, closed);
      };
      return el;
    });

    return this.leftPanel = h('aside', { className: 'ed-left' },
      h('section', { className: 'ed-section' }, h('h4', {}, '房間'), this.sceneList,
        h('div', { className: 'ed-row ed-room-actions' },
          h('button', { className: 'ghost small', textContent: '＋ 新增房間', onclick: () => this.addScene() }),
          h('button', { className: 'ghost small', textContent: '📁 新增大關', title: '用資料夾把房間分成第 1 關、第 2 關…', onclick: () => this.addChapter() }),
          h('button', { className: 'ghost small', textContent: '🗺 房間地圖', title: '看所有房間怎麼連在一起', onclick: () => this.openRoomMap() }),
          h('button', { className: 'ghost small', textContent: '🧩 謎題流程', title: '用圖看什麼東西打開什麼、密碼的線索在哪裡', onclick: () => this.openFlowMap() }),
          h('button', { className: 'ghost small', textContent: '⚙ 進階規則', title: '用「當…如果…就…」設定特別的條件，例如兩個燭台都點亮才開門', onclick: () => this.openRules() }),
          h('button', { className: 'ghost small', textContent: '🔗 道具組合', title: '兩個道具在背包裡合成一個，例如鑰匙柄 + 鑰匙齒 = 鑰匙', onclick: () => this.openCombos() }))),
      h('section', { className: 'ed-section' }, h('h4', {}, '物件庫'), h('small', { className: 'help' }, '點一下加入目前的房間'), ...palettes),
      h('section', { className: 'ed-section' }, h('h4', {}, '這個房間的物件'), this.objectList, this.floorDrop,
        h('small', { className: 'help' }, '可以把鑰匙、信封拖到箱子上，直接放進箱子裡')),
    );
  }

  renderAll() {
    this.showStage();
    this.renderInspector();
    this.renderLists();
  }

  private showStage() {
    clearTimeout(this.stageTimer);
    this.stage.show(this.scene, this.selected, this.project);
  }

  private renderInspector() {
    const o = this.selected ? this.object(this.selected) : undefined;
    this.inspector.replaceChildren(o ? renderObjectInspector(this, o) : renderSceneInspector(this));
  }

  /** 左側清單、頂列狀態、問題清單（打字時也會更新，所以不能重畫右側面板） */
  private renderLists() {
    const { project, scene } = this;
    if (document.activeElement !== this.titleInput) this.titleInput.value = project.meta.title;
    this.undoBtn.disabled = !this.history.canUndo;
    this.redoBtn.disabled = !this.history.canRedo;

    this.sceneList.replaceChildren(...this.sceneRows());

    const roots = scene.objects.filter(o => !o.parent);
    const row = (o: ObjectDef, depth: number): HTMLElement[] => [
      this.listRow(o, depth),
      ...scene.objects.filter(c => c.parent === o.id).flatMap(c => row(c, depth + 1)),
    ];
    this.objectList.replaceChildren(...(roots.length
      ? roots.flatMap(o => row(o, 0))
      : [h('p', { className: 'help' }, '還沒有物件，從上面的物件庫加入')]));

    const focused = this.stage.focused ? this.object(this.stage.focused) : undefined;
    this.stageHint.textContent = this.placing
      ? `點一下要貼${this.placingKind === 'hotspot' ? '暗格' : '線索'}的地方（牆、地板、箱子的任何一面…）｜Esc 取消`
      : focused
        ? '拖曳旋轉、滾輪縮放｜按住線索或鑰匙可以拖曳｜Esc 回到房間'
        : roots.length
          ? (this.selected ? '拖曳移動｜Delete 刪除｜Ctrl+D 複製｜Esc 取消選取' : '點選物件來設定或拖曳移動｜Ctrl+Z 復原')
          : '從左邊的物件庫加入物件';
    this.stageHint.classList.toggle('placing', this.placing);
    this.focusBar.replaceChildren(...(focused ? [
      h('button', { className: 'ghost small', textContent: '← 回到房間', onclick: () => this.focus(null) }),
      h('span', { className: 'with-icon' }, kindIcon(focused.kind, 'kind-icon small'), `${focused.name} 特寫`),
      h('button', { className: 'ghost small', textContent: '＋ 貼線索', onclick: () => this.startPlacing() }),
      h('button', { className: 'ghost small', textContent: '＋ 貼暗格', onclick: () => this.startPlacing(undefined, 'hotspot') }),
    ] : []));

    this.renderIssues();
  }

  // ---------- 房間清單：大關（資料夾）可以展開收合，房間可以拖到別的大關 ----------

  private sceneRows(): HTMLElement[] {
    const { project, scene } = this;
    const row = (s: SceneDef) => {
      const el = h('button', {
        className: `ed-item${s.id === scene.id ? ' on' : ''}`,
        onclick: () => this.openScene(s.id),
      }, h('span', {}, s.id === project.meta.startScene ? '★' : '🏠'), h('span', { className: 'grow' }, sceneLabel(project, s)),
      h('small', {}, `${s.objects.length}`));
      el.dataset.scene = s.id;
      // 拖曳排順序：放在別的房間上半部 = 排到它前面，下半部 = 排到它後面（會換到它所在的大關）
      el.draggable = true;
      el.ondragstart = e => {
        e.dataTransfer?.setData(SCENE_DRAG, s.id);
        if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
        el.classList.add('dragging');
      };
      el.ondragend = () => el.classList.remove('dragging');
      const after = (e: DragEvent) => { const r = el.getBoundingClientRect(); return e.clientY > r.top + r.height / 2; };
      el.ondragover = e => {
        if (!e.dataTransfer?.types.includes(SCENE_DRAG)) return;
        e.preventDefault();
        e.stopPropagation();          // 不要讓外面的大關也亮起來
        el.classList.toggle('drop-after', after(e));
        el.classList.toggle('drop-before', !after(e));
      };
      el.ondragleave = () => el.classList.remove('drop-before', 'drop-after');
      el.ondrop = e => {
        const id = e.dataTransfer?.getData(SCENE_DRAG);
        if (!id) return;
        e.preventDefault();
        e.stopPropagation();          // 已經排好位置，外面的大關不用再處理
        el.classList.remove('drop-before', 'drop-after');
        if (id !== s.id) this.edit(() => moveSceneNextTo(project, id, s.id, after(e)), { rebuildInspector: true });
      };
      return el;
    };
    if (!project.chapters?.length) return project.scenes.map(row);

    // 拖房間到某一關（或「不分大關」）的標題或空白處放開，就排到那一關最後面
    const dropZone = (el: HTMLElement, chapterId: string | undefined) => {
      el.ondragover = e => {
        if (!e.dataTransfer?.types.includes(SCENE_DRAG)) return;
        e.preventDefault();
        el.classList.add('drop-ok');
      };
      el.ondragleave = e => { if (!el.contains(e.relatedTarget as Node)) el.classList.remove('drop-ok'); };
      el.ondrop = e => {
        e.preventDefault();
        el.classList.remove('drop-ok');
        const id = e.dataTransfer?.getData(SCENE_DRAG);
        if (id) this.edit(() => moveSceneToChapter(project, id, chapterId), { rebuildInspector: true });
      };
    };
    const closed = loadClosed(CLOSED_CHAPTERS_KEY);
    return groupScenes(project).map(({ chapter, scenes }) => {
      if (!chapter) {
        const el = h('div', { className: 'ed-chapter-loose' }, h('small', { className: 'help' }, '不分大關'), ...scenes.map(row));
        dropZone(el, undefined);
        return el;
      }
      // 摘要列上的小按鈕：不要讓點擊順便把資料夾開關
      const tool = (text: string, title: string, fn: () => void) => h('button', {
        className: 'ghost small ed-chapter-tool', textContent: text, title,
        onclick: (e: MouseEvent) => { e.preventDefault(); e.stopPropagation(); fn(); },
      });
      const el = h('details', { className: 'ed-fold ed-chapter', open: !closed.has(chapter.id) },
        h('summary', { title: `${chapterLabel(project, chapter)}（滑鼠移過來可以新增房間、改名、刪除）` },
          h('span', {}, '📁'), h('span', { className: 'grow' }, chapterLabel(project, chapter)), h('small', {}, `${scenes.length}`),
          tool('＋', '新增房間到這一關', () => this.addScene(chapter.id)),
          tool('✎', '改大關的名稱', () => this.renameChapter(chapter.id)),
          tool('✕', '刪掉這個大關（裡面的房間不會刪掉）', () => this.deleteChapter(chapter.id))),
        h('div', { className: 'ed-chapter-rooms' }, ...(scenes.length ? scenes.map(row) : [h('small', { className: 'help' }, '還沒有房間：按 ＋ 新增，或把房間拖進來')])));
      el.dataset.chapter = chapter.id;
      el.ontoggle = () => {
        if (el.open) closed.delete(chapter.id); else closed.add(chapter.id);
        saveClosed(CLOSED_CHAPTERS_KEY, closed);
      };
      dropZone(el, chapter.id);
      return el;
    });
  }

  // ---------- 左側清單拖放：把東西放進箱子 / 拿出來 ----------

  private listRow(o: ObjectDef, depth: number): HTMLElement {
    const el = h('button', {
      className: `ed-item${o.id === this.selected ? ' on' : ''}${depth ? ' child' : ''}`,
      onclick: () => this.select(o.id),
    }, kindIcon(o.kind, 'kind-icon small'), h('span', { className: 'grow' }, o.name || '（未命名）'), h('em', { className: 'ed-drop-label' }));
    el.dataset.id = o.id;

    if (isContainable(o.kind)) {
      el.draggable = true;
      el.ondragstart = e => {
        this.listDrag = o.id;
        e.dataTransfer?.setData('text/plain', o.id);
        if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
        el.classList.add('dragging');
        this.floorDrop.classList.toggle('show', !!o.parent);
      };
      el.ondragend = () => this.endListDrag();
    }

    // 只有真的放得進去（種類可以、托盤還有空位）才接受，並顯示預覽
    el.ondragover = e => {
      const item = this.listDrag ? this.object(this.listDrag) : undefined;
      if (!item || !findTraySpot(this.scene, item, o.id) || item.parent === o.id) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      this.previewDrop(el, o, item);
    };
    el.ondragleave = e => {
      if (!el.contains(e.relatedTarget as Node | null)) this.clearDropPreview();
    };
    el.ondrop = e => {
      e.preventDefault();
      this.dropInto(o.id);
    };
    return el;
  }

  private previewDrop(row: HTMLElement, target: ObjectDef, item: ObjectDef) {
    if (row.classList.contains('drop-ok')) return;
    this.clearDropPreview();
    row.classList.add('drop-ok');
    row.querySelector('.ed-drop-label')!.textContent = '放進去';
    this.stage.setDropTarget(target.id);
    this.stageHint.textContent = `放開就會把「${item.name}」放進「${target.name}」`;
  }

  private clearDropPreview() {
    for (const r of this.objectList.querySelectorAll('.drop-ok')) {
      r.classList.remove('drop-ok');
      r.querySelector('.ed-drop-label')!.textContent = '';
    }
    this.floorDrop.classList.remove('over');
    this.stage.setDropTarget(null);
  }

  /**
   * 從清單拖曳時，滑鼠靠近左側欄的上緣 / 下緣就自動往上 / 往下捲，
   * 越靠近邊緣捲得越快；物件很多、清單很長時才拖得到下面（或上面）的箱子。
   */
  private bindAutoScroll() {
    const EDGE = 70, MAX = 22;
    const loop = () => {
      if (!this.scrollSpeed || !this.listDrag) { this.scrollFrame = 0; return; }
      this.leftPanel.scrollTop += this.scrollSpeed;
      this.scrollFrame = requestAnimationFrame(loop);
    };
    document.addEventListener('dragover', e => {
      if (!this.listDrag) return;
      const r = this.leftPanel.getBoundingClientRect();
      const inColumn = e.clientX >= r.left && e.clientX <= r.right + 40;   // 拖到中間的 3D 畫面上時不捲
      const ratio = !inColumn ? 0 : e.clientY < r.top + EDGE ? -(r.top + EDGE - e.clientY) / EDGE
        : e.clientY > r.bottom - EDGE ? (e.clientY - (r.bottom - EDGE)) / EDGE
          : 0;
      this.scrollSpeed = Math.round(Math.max(-1.5, Math.min(1.5, ratio)) * MAX / 1.5);
      if (this.scrollSpeed && !this.scrollFrame) this.scrollFrame = requestAnimationFrame(loop);
    });
  }

  private endListDrag() {
    this.scrollSpeed = 0;
    this.listDrag = null;
    this.clearDropPreview();
    this.floorDrop.classList.remove('show');
    this.renderLists();
  }

  /** 放進 containerId 裡；null = 拿出來放在地上 */
  private dropInto(containerId: string | null) {
    const item = this.listDrag ? this.object(this.listDrag) : undefined;
    this.endListDrag();
    if (!item) return;
    const target = containerId ? this.object(containerId) : undefined;
    if (containerId && !findTraySpot(this.scene, item, containerId)) return;
    if (!containerId && !item.parent) return;
    this.edit(() => {
      moveInto(this.scene, item, containerId ?? undefined);
      this.selected = item.id;
    }, { rebuildInspector: true });
    toast(!target ? `已把「${item.name}」拿出來放在地上` : isContainer(target.kind) ? `已把「${item.name}」放進「${target.name}」` : `已把「${item.name}」放到「${target.name}」上面`);
  }

  private bindFloorDrop() {
    const zone = this.floorDrop;
    zone.ondragover = e => {
      const item = this.listDrag ? this.object(this.listDrag) : undefined;
      if (!item?.parent) return;
      e.preventDefault();
      zone.classList.add('over');
      this.stageHint.textContent = `放開就會把「${item.name}」拿出來放在地上`;
    };
    zone.ondragleave = () => zone.classList.remove('over');
    zone.ondrop = e => {
      e.preventDefault();
      this.dropInto(null);
    };
  }

  /** 謎題檢查 + 物件重疊提醒；按過「知道了」的提醒不顯示（會卡關的問題不能關掉） */
  private renderIssues() {
    const checked = validateProject(this.project);
    const solved = this.solveIssues(checked);
    const all = [...checked, ...solved, ...this.overlapIssues()];
    const dismissed = new Set(this.project.meta.dismissedIssues ?? []);
    this.issues = all.filter(i => i.level === 'error' || !dismissed.has(issueKey(i)));
    const hidden = all.length - this.issues.length;
    const errors = this.issues.filter(i => i.level === 'error').length;
    const warnings = this.issues.length - errors;
    this.issueBtn.className = `ed-issues-btn ${errors ? 'error' : warnings ? 'warning' : 'ok'}`;
    const result = this.solve.result;
    const canFinish = !errors && result?.status === 'solvable';
    this.issueBtn.textContent = errors ? `⛔ ${errors} 個問題` : warnings ? `⚠ ${warnings} 個提醒` : canFinish ? '✓ 可以通關' : '✓ 可以試玩';

    this.issuePanel.replaceChildren(h('div', {},
      h('h4', {}, '檢查結果'),
      canFinish && h('div', { className: 'ed-solve' },
        h('span', {}, `🧭 電腦自己玩過一遍：${result!.steps.length} 步就能通關。`),
        h('button', { className: 'ghost small', textContent: '看破關步驟', onclick: () => this.openWalkthrough(result!.steps) })),
      ...this.issues.map(i => h('div', { className: `ed-issue ${i.level}` },
        h('button', {
          className: 'ed-issue-text',
          onclick: () => {
            if (i.scene) this.openScene(i.scene);
            if (i.object) this.select(i.object);
          },
        }, h('span', {}, i.level === 'error' ? '⛔' : '⚠'), h('span', {}, i.text)),
        i.level === 'warning' && h('button', {
          className: 'ed-issue-dismiss', textContent: '知道了', title: '不再顯示這個提醒',
          onclick: () => this.edit(() => {
            this.project.meta.dismissedIssues = [...(this.project.meta.dismissedIssues ?? []), issueKey(i)];
          }),
        }))),
      !this.issues.length && !canFinish && h('p', { className: 'help' }, '沒有需要處理的問題。'),
      hidden > 0 && h('button', {
        className: 'ed-issue-restore', textContent: `已關閉 ${hidden} 個提醒，全部重新顯示`,
        onclick: () => this.edit(() => { delete this.project.meta.dismissedIssues; }),
      })));
  }

  /**
   * 可通關檢查：電腦自己把謎題玩一遍（core/solver.ts）。
   * 還有其他會卡住的問題、或還沒設定通關方式時不跑（那些問題要先修）。
   */
  private solveIssues(checked: Issue[]): Issue[] {
    const p = this.project;
    const hasEnding = p.scenes.some(s => s.objects.some(o => o.ending)) || p.rules.some(r => r.then.some(a => a.action === 'game.end'));
    if (checked.some(i => i.level === 'error') || !hasEnding) {
      this.solve = { signature: '', result: null };
      return [];
    }
    // 只有影響玩法的設定才算進去：拖曳物件換位置不用重算
    const signature = JSON.stringify([p.meta.startScene, p.items, p.rules, p.variables, p.combos, p.scenes.map(s => [s.id, s.exits,
      s.objects.map(o => [o.id, o.parent, o.lock, o.requires, o.gives, o.goto, o.message, o.ending, o.initialState])])]);
    if (signature !== this.solve.signature) this.solve = { signature, result: solveProject(p) };
    const r = this.solve.result!;
    if (r.status === 'stuck') return r.reasons.map(x => ({ level: 'error', text: `沒辦法通關：${x.text}`, scene: x.scene, object: x.object }));
    if (r.status === 'tooBig') return [{ level: 'warning', text: '謎題太大，電腦沒辦法試完所有走法，請自己試玩確認能通關', key: 'solve:tooBig' }];
    if (r.deadEnd) {
      const last = r.deadEnd[r.deadEnd.length - 1];
      const path = r.deadEnd.map(st => describeStep(p, st)).join(' → ');
      return [{ level: 'warning', text: `有一種走法會卡住、再也沒辦法通關：${path}`, scene: last.scene, object: 'object' in last ? last.object : undefined, key: `solve:dead:${path}` }];
    }
    return [];
  }

  /** 破關步驟：照房間分段，點一步就跳到那個物件 */
  private openWalkthrough(steps: SolveStep[]) {
    const close = () => { dialog.classList.remove('show'); setTimeout(() => dialog.remove(), 300); };
    const rows: HTMLElement[] = [];
    let room = '';
    steps.forEach((st, i) => {
      if (st.scene !== room) {
        room = st.scene;
        rows.push(h('div', { className: 'ed-walk-room' }, `📍 ${this.project.scenes.find(s => s.id === room)?.name ?? ''}`));
      }
      rows.push(h('button', {
        className: 'ed-walk-step',
        onclick: () => { close(); this.openScene(st.scene); if ('object' in st) this.select(st.object); },
      }, h('span', { className: 'ed-walk-num' }, `${i + 1}`), h('span', {}, describeStep(this.project, st))));
    });
    const dialog = h('div', { className: 'dialog ed-export' },
      h('div', { className: 'ed-export-card ed-walk-card' },
        h('h3', {}, '破關步驟'),
        h('p', { className: 'help' }, '電腦找到的最短走法（假設玩家已經知道所有密碼）。讀信、看線索這些不會改變進度的動作不會列出來。點一步可以跳到那個物件。'),
        h('div', { className: 'ed-walk' }, ...rows),
        h('div', { className: 'ed-row ed-export-actions' }, h('button', { className: 'ghost', textContent: '關閉', onclick: close }))));
    dialog.addEventListener('pointerdown', e => { if (e.target === dialog) close(); });
    document.body.append(dialog);
    requestAnimationFrame(() => dialog.classList.add('show'));
  }

  /** 每個房間裡疊在一起的物件 */
  private overlapIssues(): Issue[] {
    return this.project.scenes.flatMap(s => overlapPairs(s).map(([a, b]): Issue => ({
      level: 'warning',
      text: `「${a.name}」和「${b.name}」疊在一起了（${s.name}）`,
      scene: s.id,
      object: a.id,
      key: `overlap:${[a.id, b.id].sort().join(':')}`,
    })));
  }

  private bindKeys() {
    addEventListener('keydown', e => {
      if (isModalOpen()) return;
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement;
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); if (e.shiftKey) this.redo(); else this.undo(); }
      else if (ctrl && e.key.toLowerCase() === 'y' && !typing) { e.preventDefault(); this.redo(); }
      else if (ctrl && e.key.toLowerCase() === 'd' && this.selected) { e.preventDefault(); this.duplicateObject(this.selected); }
      else if (typing) return;
      else if ((e.key === 'Delete' || e.key === 'Backspace') && this.selected) this.deleteObject(this.selected);
      else if (e.key === 'Escape') {
        if (this.placing) { this.stopPlacing(); this.renderLists(); }
        else if (this.stage.focused) this.focus(null);
        else this.select(null);
      }
    });
  }
}

/** 複製線索時，沿著它貼著的表面往旁邊挪一點 */
function slideAlongSurface(p: Vec3, normal: Vec3, size: number): Vec3 {
  const [nx, ny, nz] = normal;
  // 表面上的一個方向：地板 / 天花板用 x 軸，牆面用水平方向
  let [tx, ty, tz] = Math.abs(ny) > 0.9 ? [1, 0, 0] : [nz, 0, -nx];
  const len = Math.hypot(tx, ty, tz) || 1;
  tx /= len; ty /= len; tz /= len;
  const d = size * 1.5;
  return [p[0] + tx * d, p[1] + ty * d, p[2] + tz * d];
}

/** 拖曳房間時放在 dataTransfer 裡的資料種類（和拖物件進箱子分開） */
const SCENE_DRAG = 'text/x-keysmith-scene';

/** 物件庫收起來的組、房間清單收起來的大關（只記在這台電腦的瀏覽器；讀不到、存不了就當作全部展開） */
const CLOSED_GROUPS_KEY = 'ed.paletteClosed';
const CLOSED_CHAPTERS_KEY = 'ed.chapterClosed';
function loadClosed(key: string): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(key) ?? '[]') as string[]); } catch { return new Set(); }
}
function saveClosed(key: string, closed: Set<string>) {
  try { localStorage.setItem(key, JSON.stringify([...closed])); } catch { /* 無法儲存時只是不記住 */ }
}
