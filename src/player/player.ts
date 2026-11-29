import * as THREE from 'three';
import { DEFAULT_BRIGHTNESS, LOW, TEX } from '../config';
import { sceneLabel } from '../core/chapters';
import { GameEngine, type GameEvent } from '../core/engine';
import { partEmblem } from '../core/items';
import { isClockKind } from '../core/locks';
import type { ItemDef, Project, SceneDef, TimeKey } from '../core/types';
import { InspectView } from '../inspect3d/inspectView';
import { setClockHands } from '../objects/clockHands';
import { animateButtonPress, pressButton } from '../objects/button';
import { REVEAL, TINY, TINY_BLUR } from '../objects/clue';
import { attachTarget, buildObject, findObjectId, isPhoto, isVisible, passesClicks, syncObjects } from '../objects/registry';
import { applyMetalEnvironment, createMetalEnvironment, setMetalReflection } from '../scene/environment';
import { onImageLoaded } from '../scene/imageTexture';
import { DARK, applyTime } from '../scene/lighting';
import { Effects } from '../scene/effects';
import { buildRoom, type Room } from '../scene/room';
import { RoomView } from '../scene/roomView';
import { HintDialog } from '../ui/hintDialog';
import { InventoryBar } from '../ui/inventoryBar';
import { NoteBook } from '../ui/noteBook';
import { LockDialog } from '../ui/lockDialog';
import { fadeTransition, formatDuration, isPaperOpen, showEnding, showPhoto, showRotateHint, tapRing, toast } from '../ui/overlays';
import { $ } from '../ui/dom';
import { Panel } from '../ui/panel';
import { resumeAudio, setAmbience, sound } from '../ui/sound';
import { MagnifierLens, lensRadius } from './magnifier';
import { askPlayer, clearProgress, saveProgress, type SaveData } from './progress';

interface LoadedScene {
  def: SceneDef;
  view: RoomView;
  room: Room;
  nodes: Map<string, THREE.Object3D>;   // 物件 id → 3D 模型
  roots: THREE.Object3D[];              // 直接放在場景裡的物件（可被點擊）
  /** 手電筒的光（謎題裡有手電筒才會建立；平常亮度 0） */
  spot?: THREE.SpotLight;
}

/**
 * 手電筒的亮度、光圈多大（公尺；3D 檢視裡物件比較近，光圈小一點）。
 * 有燈的房間打開手電筒時房間不變暗（使用者要求：原本亮的房間照樣亮，手電筒只是多一圈光、照出隱藏的字）；
 * 亮度和停電的房間一樣，太亮的話照到的地方會一片白
 */
const FLASHLIGHT_POWER = 15;
const REVEAL_RADIUS = { room: 0.4, inspect: 0.16 };
/**
 * 光圈邊緣淡出的比例：和隱藏的字一樣，半徑 55% 以內全亮、到半徑處完全暗
 * （對應 objects/clue.ts 的 smoothstep(radius * 0.55, radius)）
 */
const BEAM_PENUMBRA = 0.45;
const FAR_AWAY = new THREE.Vector3(0, -100, 0);

/** 低畫質的解析度（原畫質最多 1.25 倍，低畫質 0.75 倍：要畫的點只有一半左右） */
const LOW_PIXEL_RATIO = 0.75;

/** 按下到放開移動超過這個距離（px）視為拖曳，不算點擊；手指比滑鼠寬鬆 */
const TAP_TOLERANCE = { mouse: 6, touch: 14 };
/** 手指點擊沒點中時，往周圍這些半徑（px）再找一次，讓小物件比較好點 */
const TOUCH_PICK_RADII = [16, 32];

export interface PlayerOptions {
  /** 進度存在瀏覽器裡的名字（匯出的遊戲檔才有；編輯器的試玩每次都從頭開始） */
  saveKey?: string;
}

/** 進度最多多久存一次（動作之後等一下再存，連續動作只存一次） */
const SAVE_DELAY = 400;

/** 播放器：讀取專案資料，建立場景，把玩家操作轉成引擎的觸發，再把結果呈現在畫面上 */
export class Player {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly engine: GameEngine;
  /** 已經建好的房間（第一次要進去時才建，見 ensureScene） */
  private readonly scenes = new Map<string, LoadedScene>();
  private metalEnv!: THREE.Texture;
  private active!: LoadedScene;
  private readonly inspectView: InspectView;
  private inspected: { id: string; node: THREE.Object3D } | null = null;
  private selectedItem: string | null = null;
  private transitioning = false;

  /** 最後一次滑鼠 / 手指的位置，手電筒照這裡 */
  private readonly pointer = { x: innerWidth / 2, y: innerHeight / 2 };
  private readonly hasFlashlight: boolean;
  /** 最後一次是不是手指（手機）：放大鏡的鏡片要移到手指上面，不然被手指擋住 */
  private touching = false;
  /** 放大鏡的鏡片 */
  private readonly lens = new MagnifierLens();
  /** 正在播放按下動畫的按鈕 */
  private readonly pressing = new Set<THREE.Object3D>();
  /** 光點、火花、晃動等小特效 */
  private readonly fx = new Effects();
  /** 背包裡已經顯示的道具（新拿到的會從點的地方飛進背包） */

  private baseExposure = 1;
  private brightness = DEFAULT_BRIGHTNESS;
  /** 滑鼠位置（-1~1），只用於視差；觸控裝置不做視差 */
  private readonly parallax = new THREE.Vector2();
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();

  /** 只有畫面有變化時才重畫，靜止時不佔用 GPU */
  private needsRender = true;
  /** 場景靜止時陰影不必每幀重算，只在物件移動或光線改變時更新 */
  private needsShadow = true;
  /** 視差移動只需要每秒 30 張就很順，節省一半效能 */
  private parallaxPending = false;
  /** 手電筒開著時滑鼠動了，等下一張畫面再對準（和視差一樣每秒最多 30 次） */
  private aimPending = false;
  /** 手機直拿時手指左右拖曳、還沒畫上去的平移量（像素）；和手電筒一樣每秒最多畫 30 次 */
  private panPendingPx = 0;
  /** 畫面的解析度（螢幕的幾倍） */
  private readonly basePixelRatio = LOW ? Math.min(devicePixelRatio, 1) * LOW_PIXEL_RATIO : Math.min(devicePixelRatio, 1.25);
  private lastRender = 0;
  private rendersThisSecond = 0;
  private perfWindowStart = 0;

  private readonly panel: Panel;
  private readonly inventory: InventoryBar;
  private readonly lockDialog = new LockDialog();
  private readonly hintDialog = new HintDialog();
  /** 每個房間看過幾個提示 */
  private readonly hintsShown = new Map<string, number>();
  /** 正在點的手寫紙條（和上面寫的字）：引擎送來這段文字時改成「拿起來看」並收進包包，不用畫面上方的小訊息 */
  private reading: { id: string; text: string } | null = null;
  /** 讀過的紙條收在包包裡，可以貼在畫面上 */
  private readonly notes: NoteBook;

  /** 進度存檔 */
  private readonly saveKey?: string;
  private saveTimer = 0;
  /** 通關或按了重新開始之後就不再存（不然關掉頁面時又存回去） */
  private saving = false;
  /** 玩了多久：之前累積的（毫秒）+ 這次畫面開著的時間（visibleSince 起算；畫面被切走時暫停） */
  private elapsedBase = 0;
  private visibleSince: number | null = null;

  constructor(project: Project, options: PlayerOptions = {}) {
    this.saveKey = options.saveKey;
    this.renderer = new THREE.WebGLRenderer({ antialias: !LOW, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(this.basePixelRatio);
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    document.body.appendChild(this.renderer.domElement);

    this.engine = new GameEngine(project);
    this.hasFlashlight = project.items.some(i => i.icon === 'flashlight');
    REVEAL.base.value = 0;
    TINY.blur.value = TINY_BLUR;      // 很小的字平常是模糊的一團，放大鏡裡才清楚
    REVEAL.point.value.copy(FAR_AWAY);
    this.engine.on(e => this.onGameEvent(e));
    this.inspectView = new InspectView(this.renderer.domElement, aspect());

    this.panel = new Panel({
      onTime: k => this.setTime(k),
      onBrightness: v => { this.brightness = v; this.updateExposure(); this.needsRender = true; },
      onUnlock: () => this.inspected && this.openLock(this.inspected.id),
      onBack: () => this.exitInspect(),
    }, LOW);
    this.inventory = new InventoryBar(id => this.selectItem(id), id => partEmblem(this.engine.project, id), () => this.scheduleSave(),
      (a, b) => this.engine.canCombine(a, b),
      { over: (x, y) => this.canDropAt() && !!this.pickAt(x, y, false), use: (id, x, y) => this.useDropped(id, x, y) },
      (a, b) => this.combineDropped(a, b));
    this.notes = new NoteBook(() => { this.inventory.relayout(); this.scheduleSave(); }, () => this.inventory.toggleNotes(false));
    this.inventory.attachNotes(this.notes.button, this.notes.panel);

    this.bindInput();
    $('hintBtn').onclick = () => this.openHints();
    onImageLoaded(() => { this.needsRender = true; });
  }

  /**
   * 建立第一個房間並開始遊戲（較耗時，呼叫前先讓載入畫面顯示）；其他房間要進去時才建。
   * save = 接著上次的進度玩（背包、打開過的東西、所在房間、看過的提示、玩了多久）
   */
  start(save?: SaveData | null) {
    const t0 = performance.now();
    this.metalEnv = createMetalEnvironment(this.renderer);
    const savedScene = save?.engine.scene;
    if (save && this.engine.project.scenes.some(sc => sc.id === savedScene)) {
      this.engine.restore(save.engine);
      for (const [k, v] of save.hints ?? []) this.hintsShown.set(k, v);
      this.elapsedBase = save.elapsed || 0;
      // 哪些東西放在道具欄、哪些在包包照上次的排；原本就有的東西不用再飛一次
      this.inventory.setLayout(save.inv);
      this.notes.restore(save.notes, id => {
        const o = this.engine.object(id);
        return o?.kind === 'note' && o.message ? { name: o.name, text: o.message } : undefined;
      });
      this.renderInventory(false);
    } else save = null;
    this.enterScene(this.engine.scene);
    this.panel.setStats(`${LOW ? '低畫質' : '原畫質'}｜貼圖 ${TEX}px｜第一個房間生成耗時 ${Math.round(performance.now() - t0)} ms`);
    this.panel.hideLoading();
    showRotateHint();
    this.startClock();
    if (this.saveKey) this.bindSaving();
    if (save) toast(`接著上次的進度（已經玩了 ${formatDuration(save.elapsed)}）`);
    this.renderer.setAnimationLoop(time => this.frame(time));
  }

  // ---------- 遊玩時間、進度存檔 ----------

  /** 開始計時；畫面被切走（換分頁、手機鎖螢幕）時暫停 */
  private startClock() {
    const visible = () => document.visibilityState === 'visible';
    this.visibleSince = visible() ? performance.now() : null;
    document.addEventListener('visibilitychange', () => {
      if (visible()) { this.visibleSince ??= performance.now(); return; }
      this.elapsedBase = this.elapsed;
      this.visibleSince = null;
      this.saveNow();
    });
  }

  /** 到目前為止玩了多久（毫秒） */
  get elapsed(): number {
    return this.elapsedBase + (this.visibleSince === null ? 0 : performance.now() - this.visibleSince);
  }

  private bindSaving() {
    this.saving = true;
    addEventListener('pagehide', () => this.saveNow());
    const restart = $('btnRestart');
    (restart.closest('.play-restart') as HTMLElement).hidden = false;
    restart.onclick = async () => {
      if (!(await askPlayer({ title: '從頭開始玩？', message: '背包、打開過的東西都會回到一開始的樣子。', yes: '重新開始', no: '取消' }))) return;
      this.stopSaving();
      location.reload();
    };
  }

  /** 有東西變了：等一下再存（連續動作只存一次） */
  private scheduleSave() {
    if (!this.saving) return;
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.saveNow(), SAVE_DELAY);
  }

  private saveNow() {
    if (!this.saving || !this.saveKey) return;
    clearTimeout(this.saveTimer);
    saveProgress(this.saveKey, {
      v: 1, engine: this.engine.snapshot(), hints: [...this.hintsShown], elapsed: this.elapsed, savedAt: Date.now(),
      inv: this.inventory.getLayout(), notes: this.notes.getSave(),
    });
  }

  /** 通關、重新開始：清掉存檔，之後也不再存 */
  private stopSaving() {
    clearTimeout(this.saveTimer);
    this.saving = false;
    if (this.saveKey) clearProgress(this.saveKey);
  }

  // ---------- 場景 ----------

  /**
   * 房間第一次要用時才建立（產生貼圖、模型），建好就一直留著。
   * 一開始只建第一個房間，房間再多打開也很快、顯示卡記憶體也只用在走過的房間。
   * 換房間時是在轉場畫面全黑的時候才建（大約半秒），玩家看不到卡住；
   * 不在背景先建相鄰的房間，因為建的那半秒畫面會停住，玩家正在操作時很明顯
   */
  private ensureScene(id: string): LoadedScene {
    let loaded = this.scenes.get(id);
    if (!loaded) {
      loaded = this.loadScene(this.engine.project.scenes.find(s => s.id === id)!);
      applyMetalEnvironment(loaded.view.scene, this.metalEnv);
      this.scenes.set(id, loaded);
    }
    return loaded;
  }


  private loadScene(def: SceneDef): LoadedScene {
    const view = new RoomView(aspect());
    const room = buildRoom(view.scene, def.room);
    const nodes = new Map(def.objects.map(o => [o.id, buildObject(o, { project: this.engine.project })] as const));
    const roots: THREE.Object3D[] = [];
    for (const o of def.objects) {
      const node = nodes.get(o.id)!;
      const parent = o.parent ? nodes.get(o.parent) : undefined;
      if (parent) attachTarget(parent, o).add(node);
      else { view.scene.add(node); roots.push(node); }
    }
    room.setWindows(def.objects.filter(o => o.kind === 'window' && !o.parent).map(o => ({ x: o.position[0], y: o.position[1] })));
    // 已經收進「紙條」的紙條（接著玩的時候）：房間裡沒有了
    for (const o of def.objects) if (o.kind === 'note' && this.notes.has(o.id)) nodes.get(o.id)!.visible = false;
    this.settle(roots);
    // 光源一開始就放好（亮度 0），打開手電筒時才不會因為多了一盞燈讓畫面卡一下
    let spot: THREE.SpotLight | undefined;
    if (this.hasFlashlight) {
      spot = new THREE.SpotLight(0xfff1d6, 0, 14, 0.2, BEAM_PENUMBRA, 1.2);
      spot.castShadow = false;
      view.scene.add(spot, spot.target);
    }
    return { def, view, room, nodes, roots, spot };
  }

  /**
   * 房間剛建好時直接套用目前的遊戲進度，不播動畫：接著上次的進度玩、或規則在別的房間打開了這裡的門時，
   * 進來就已經是打開的、被拿走的東西已經不見（一般的開始時什麼都不會變）
   */
  private settle(roots: THREE.Object3D[]) {
    const stateOf = (id: string) => this.engine.stateOf(id);
    for (const r of roots) {
      r.traverse(n => {
        const id = n.userData.objectId as string | undefined;
        // 撿起來的動畫直接跳到最後（看不見）
        if (id && stateOf(id) === 'taken' && n.userData.takenAt === undefined) {
          Object.assign(n.userData, { takenAt: -Infinity, baseY: n.position.y, baseRotY: n.rotation.y, baseScale: n.scale.x });
        }
      });
    }
    // 箱蓋、門這些是一步一步轉開的：轉到停下來為止
    for (let i = 0; i < 300 && roots.some(r => syncObjects(r, stateOf)); i++) { /* 繼續轉 */ }
  }

  private enterScene(id: string) {
    this.active = this.ensureScene(id);
    this.active.view.setPan(0);       // 進房間時畫面在正中間
    this.needsRender = this.needsShadow = true;
    this.setTime(this.active.def.time);
    setAmbience(this.active.def.ambience ?? null);
    this.panel.setSceneTitle(this.engine.project.meta.title, sceneLabel(this.engine.project, this.active.def));
    this.refreshNav();
    this.refreshHint();
    this.refreshFlashlight();
    $('hintBtn').hidden = !this.roomHints().length;
    // 第一次畫這個房間要準備繪圖程式，趁現在（轉場還是黑的）先準備好，不要等到畫面亮了才卡一下
    this.renderer.compile(this.active.view.scene, this.active.view.camera);
    // 時鐘停在玩家轉到的時間（接著玩、重新開始也對）
    for (const o of this.active.def.objects) {
      if (isClockKind(o.kind)) setClockHands(this.active.nodes.get(o.id)!, this.engine.clockTime(o.id) ?? o.props?.time ?? '10:10');
    }
    if (this.active.def.dark && !this.flashlightOn) {
      const candles = this.active.def.objects.filter(o => o.kind === 'candle');
      const candleLit = candles.some(o => (o.requires != null ? this.engine.stateOf(o.id) === 'open' : o.props?.lit !== '0'));
      const has = (icon: ItemDef['icon']) => this.engine.inventory.some(i => this.engine.item(i)?.icon === icon);
      const unlit = candles.some(o => o.requires != null && this.engine.stateOf(o.id) === 'locked');
      toast(has('flashlight') ? '好暗…打開手電筒看看吧。'
        : candleLit ? '停電了，只剩燭光…'
          : unlit && has('lighter') ? '停電了…用打火機把蠟燭點起來吧。'
            : '停電了，好暗…什麼都看不清楚。');
    }
  }

  /** 這個房間有設定往左 / 往右轉的話，畫面邊緣顯示箭頭（3D 檢視中不顯示） */
  private refreshNav() {
    const exits = this.active?.def.exits;
    $('navLeft').hidden = !exits?.left || !!this.inspected;
    $('navRight').hidden = !exits?.right || !!this.inspected;
  }

  /** 這個房間寫好的提示（空白的不算） */
  private roomHints(): string[] {
    return (this.active.def.hints ?? []).map(t => t.trim()).filter(Boolean);
  }

  private openHints() {
    const id = this.active.def.id;
    this.hintDialog.open(this.roomHints(), this.hintsShown.get(id) ?? 0, () => {
      this.hintsShown.set(id, (this.hintsShown.get(id) ?? 0) + 1);
      this.scheduleSave();
    });
  }

  private turn(side: 'left' | 'right') {
    const to = this.active.def.exits?.[side];
    if (!to || this.transitioning || this.inspected || this.lockDialog.isOpen || this.hintDialog.isOpen || isPaperOpen()) return;
    if (!this.toolOn) this.selectItem(null);   // 手電筒開著、放大鏡拿著就繼續拿著
    this.engine.goto(to);
  }

  private setTime(key: TimeKey) {
    this.baseExposure = applyTime(this.active.room, key, this.active.def.dark);
    this.refreshMetal();
    this.updateExposure();
    this.panel.setTime(key);
    this.needsRender = this.needsShadow = true;
  }

  /** 停電的房間金屬反光跟著變暗；3D 檢視是攝影棚燈光，照常 */
  private refreshMetal() {
    const dark = !!this.active?.def.dark && !this.inspected;
    setMetalReflection(this.inspected ? this.inspected.node : this.active.view.scene, dark ? DARK : 1);
  }

  private updateExposure() {
    this.renderer.toneMappingExposure = this.baseExposure * this.brightness;
  }

  // ---------- 手電筒 ----------

  /** 背包裡選取的是手電筒 = 手電筒打開 */
  private get flashlightOn(): boolean {
    return !!this.selectedItem && this.engine.item(this.selectedItem)?.icon === 'flashlight';
  }

  /** 背包裡選取的是放大鏡 = 拿著放大鏡（滑鼠的地方出現鏡片） */
  private get magnifierOn(): boolean {
    return !!this.selectedItem && this.engine.item(this.selectedItem)?.icon === 'magnifier';
  }

  /** 手電筒、放大鏡這種「拿著用」的道具：選取時點東西不會用掉、不會取消選取 */
  private get toolOn(): boolean {
    return this.flashlightOn || this.magnifierOn;
  }

  /** 放大鏡鏡片的中心：滑鼠就在滑鼠的地方；手指的話移到手指上面（不然看不到） */
  private lensCenter(): { x: number; y: number } {
    const R = lensRadius();
    const x = Math.max(R, Math.min(innerWidth - R, this.pointer.x));
    const y = this.touching ? this.pointer.y - R - 28 : this.pointer.y;
    return { x, y: Math.max(R, Math.min(innerHeight - R, y)) };
  }

  /** 拿出 / 收起放大鏡 */
  private refreshMagnifier() {
    if (!this.magnifierOn) this.lens.hide();
    this.needsRender = true;
  }

  /** 開關手電筒、換房間、進出 3D 檢視時更新燈光與房間亮度 */
  private refreshFlashlight() {
    const on = this.flashlightOn;
    for (const s of this.scenes.values()) if (s.spot) s.spot.intensity = on && s === this.active && !this.inspected ? FLASHLIGHT_POWER : 0;
    REVEAL.radius.value = this.inspected ? REVEAL_RADIUS.inspect : REVEAL_RADIUS.room;
    this.updateExposure();
    if (on) this.aimFlashlight();
    else REVEAL.point.value.copy(FAR_AWAY);
    this.needsRender = true;
  }

  /** 手電筒照向滑鼠 / 手指的位置：找出那裡的表面，讓光和隱藏的字都對準那一點 */
  private aimFlashlight() {
    if (!this.flashlightOn || !this.active) return;
    const camera = this.inspected ? this.inspectView.camera : this.active.view.camera;
    const root = this.inspected ? this.inspected.node : this.active.view.scene;
    this.ndc.set(this.pointer.x / innerWidth * 2 - 1, -(this.pointer.y / innerHeight) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, camera);
    const hit = this.raycaster.intersectObject(root, true).find(h => (h.object as THREE.Mesh).isMesh && isVisible(h.object));
    REVEAL.point.value.copy(hit ? hit.point : FAR_AWAY);
    const spot = this.active.spot;
    if (spot && !this.inspected) {
      spot.position.copy(camera.position);
      // 依照到的距離調整光的角度，讓牆上的光圈剛好等於隱藏的字會出現的範圍
      if (hit) spot.angle = Math.atan(REVEAL_RADIUS.room / hit.distance);
      spot.target.position.copy(hit ? hit.point : this.raycaster.ray.at(5, new THREE.Vector3()));
      spot.target.updateMatrixWorld();
    }
    this.needsRender = true;
  }

  private frame(time: number) {
    this.trackPerf(time);
    const stateOf = (id: string) => this.engine.stateOf(id);
    let roomMoved = false;
    for (const r of this.active.roots) if (syncObjects(r, stateOf)) roomMoved = true;
    for (const n of this.pressing) {
      if (animateButtonPress(n)) this.needsRender = true;
      if (n.userData.pressedAt === undefined) this.pressing.delete(n);
    }
    // 手電筒跟著滑鼠：每秒最多對準、重畫 30 次（滑鼠每動一下就重畫的話，顯示卡會多做一倍以上）
    if (this.panPendingPx && time - this.lastRender >= 33) {
      if (!this.inspected && this.active.view.panBy(this.panPendingPx, innerWidth)) this.needsRender = true;
      this.panPendingPx = 0;
    }
    if (this.aimPending && time - this.lastRender >= 33) {
      this.aimPending = false;
      this.aimFlashlight();
      if (this.magnifierOn) this.needsRender = true;    // 鏡片跟著滑鼠走
    }
    const fx = this.fx.update(time);
    if (fx.render) this.needsRender = true;
    if (fx.moved) roomMoved = true;
    if (roomMoved) this.needsShadow = true;

    if (this.inspected) {
      const moved = syncObjects(this.inspected.node, stateOf);
      if (this.inspectView.update() || moved) {
        this.needsRender = true;
        // 物件轉動時，手電筒照到的地方也跟著變
        if (this.flashlightOn) this.aimFlashlight();
      }
      if (!this.needsRender) return;
      this.renderer.render(this.inspectView.scene, this.inspectView.camera);
      if (this.magnifierOn) { const c = this.lensCenter(); this.lens.render(this.renderer, this.inspectView.scene, this.inspectView.camera, c.x, c.y); }
    } else {
      if (this.active.view.update(this.parallax)) this.parallaxPending = true;
      if (roomMoved || (this.parallaxPending && time - this.lastRender >= 33)) this.needsRender = true;
      if (!this.needsRender) return;
      if (this.needsShadow) {
        this.renderer.shadowMap.needsUpdate = true;
        this.needsShadow = false;
      }
      this.renderer.render(this.active.view.scene, this.active.view.camera);
      if (this.magnifierOn) { const c = this.lensCenter(); this.lens.render(this.renderer, this.active.view.scene, this.active.view.camera, c.x, c.y); }
      this.parallaxPending = false;
    }
    this.needsRender = false;
    this.lastRender = time;
    this.rendersThisSecond++;
  }

  /** 在設定面板顯示每秒實際重畫幾次（靜止時應該是 0） */
  private trackPerf(time: number) {
    if (time - this.perfWindowStart < 1000) return;
    this.panel.setPerf(`畫面更新：${this.rendersThisSecond} 次/秒`);
    this.rendersThisSecond = 0;
    this.perfWindowStart = time;
  }

  // ---------- 3D 檢視 ----------

  private enterInspect(id: string) {
    this.inspected = { id, node: this.inspectView.open(this.active.nodes.get(id)!) };
    this.refreshNav();
    this.needsRender = true;
    this.refreshInspectPanel();
    this.refreshHint();
    this.refreshFlashlight();
    this.refreshMetal();
  }

  private exitInspect() {
    this.inspected = null;
    this.needsRender = true;
    this.inspectView.close();
    this.panel.setInspecting(false);
    this.refreshNav();
    this.refreshHint();
    this.refreshFlashlight();
    this.refreshMetal();
  }

  private refreshInspectPanel() {
    if (!this.inspected) return;
    const def = this.engine.object(this.inspected.id);
    this.panel.setInspecting(true, !!def?.lock && !this.engine.isSolved(this.inspected.id), def?.name);
  }

  private openLock(id: string) {
    const def = this.engine.object(id);
    // 房間裡可以轉的時鐘：不是鎖，直接轉指針
    if (def?.lock?.type === 'clock' && isClockKind(def.kind)) {
      this.openClock(id);
      return;
    }
    if (def?.lock?.type === 'sequence' && !this.engine.isSolved(id)) {
      toast('鎖住了。好像要照某個順序按下按鈕才會打開…');
      sound.locked();
      this.shakeObject(id);
      return;
    }
    if (def?.lock && !this.engine.isSolved(id)) {
      this.lockDialog.open(def.lock, def.name, input => this.engine.submitLock(id, input));
    }
  }

  /** 轉房間裡的時鐘：每次指針停好就記下時間（存進度）、轉房間裡的時鐘，轉到正確時間就打開設定的東西 */
  private openClock(id: string) {
    const def = this.engine.object(id)!;
    const start = this.engine.clockTime(id) ?? def.props?.time ?? '10:10';
    this.lockDialog.openClock(def.name, start, time => {
      this.engine.setClock(id, time);
      const node = this.active.nodes.get(id);
      if (node && setClockHands(node, time)) this.needsRender = true;
      this.scheduleSave();
      return this.engine.submitLock(id, time);
    });
  }

  // ---------- 背包 ----------

  private selectItem(id: string | null) {
    // 已經選了一個道具、再點背包裡的另一個：試著把兩個組合起來（組不起來就改選新點的那個）
    const held = this.selectedItem;
    if (held && id && id !== held && this.engine.combine(held, id)) {
      const wasOn = this.flashlightOn;
      this.selectedItem = null;
      if (wasOn) sound.switch();
      sound.unlock();
      this.renderInventory();
      this.refreshHint();
      this.refreshFlashlight();
      this.refreshMagnifier();
      return;
    }
    const wasOn = this.flashlightOn;
    this.selectedItem = id === this.selectedItem ? null : id;
    if (wasOn !== this.flashlightOn) sound.switch();
    this.renderInventory();
    this.refreshHint();
    this.refreshFlashlight();
    this.refreshMagnifier();
  }

  /** 更新道具欄；fly = 新拿到的東西從點的地方飛進道具欄（或包包） */
  private renderInventory(fly = true) {
    const items = this.engine.inventory.map(id => this.engine.item(id)).filter((i): i is ItemDef => !!i);
    this.inventory.render(items, this.selectedItem, fly ? this.pointer : null);
  }

  // ---------- 操作 ----------

  private bindInput() {
    const canvas = this.renderer.domElement;
    let downX = 0, downY = 0, downId = -1;
    // 手機直拿看不到整個房間時，手指（或滑鼠）左右拖曳平移畫面；拖超過「點一下」的範圍才開始，點東西時手指抖一下畫面不會跑
    let panning = false, lastX = 0;
    const canPan = () => !this.inspected && !this.toolOn && !this.transitioning && this.active.view.panRange > 0;

    // 滑鼠：視差 + 滑過物件時顯示手指游標（觸控沒有「滑過」，不需要）
    addEventListener('pointermove', e => {
      if (!this.active) return;
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY;
      this.touching = e.pointerType !== 'mouse';
      if (this.toolOn) this.aimPending = true;
      if (e.pointerId === downId && canPan()) {
        if (!panning && Math.abs(e.clientX - downX) > TAP_TOLERANCE[e.pointerType === 'mouse' ? 'mouse' : 'touch']) { panning = true; lastX = e.clientX; }
        if (panning) { this.panPendingPx += e.clientX - lastX; lastX = e.clientX; }
      }
      if (e.pointerType !== 'mouse') return;
      this.parallax.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
      canvas.style.cursor = this.pickAt(e.clientX, e.clientY, false) ? 'pointer' : 'default';
    });

    // 用 pointerdown / pointerup 判斷點擊，直接使用這次點擊的座標（不依賴先前的移動事件）
    canvas.addEventListener('pointerdown', e => {
      if (!e.isPrimary) return;
      resumeAudio();      // 瀏覽器規定點過畫面才能出聲：第一次點的時候讓背景聲開始
      downX = this.pointer.x = e.clientX;
      downY = this.pointer.y = e.clientY;
      downId = e.pointerId;
      panning = false;
      this.touching = e.pointerType !== 'mouse';
      if (this.flashlightOn) this.aimFlashlight();
      if (this.magnifierOn) this.needsRender = true;
    });
    canvas.addEventListener('pointerup', e => {
      // 只接受左鍵 / 手指；切換場景的淡入淡出期間不接受點擊
      if (e.pointerId === downId) panning = false;
      if (e.pointerId !== downId || e.button !== 0 || !this.active || this.lockDialog.isOpen || this.hintDialog.isOpen || isPaperOpen() || this.transitioning) return;
      downId = -1;
      const touch = e.pointerType !== 'mouse';
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > TAP_TOLERANCE[touch ? 'touch' : 'mouse']) return;
      const id = this.pickAt(e.clientX, e.clientY, touch);
      if (id) { tapRing(e.clientX, e.clientY); this.onObjectClicked(id); }
      else if (this.selectedItem && !this.toolOn) this.selectItem(null);
    });

    $('navLeft').onclick = () => this.turn('left');
    $('navRight').onclick = () => this.turn('right');
    addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft') this.turn('left');
      else if (e.key === 'ArrowRight') this.turn('right');
    });

    // 滑鼠右鍵：把拿著的東西放回背包（關掉手電筒、收起放大鏡、放下鑰匙）；不跳出瀏覽器的選單。
    // 按著右鍵拖曳（3D 檢視裡移動）不算
    // 手機長按也會送出「右鍵選單」：只算真的滑鼠右鍵（手機上按住手電筒照東西時不會被關掉）
    let right: { x: number; y: number } | null = null;
    addEventListener('pointerdown', e => { right = e.button === 2 && e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY } : null; }, true);
    addEventListener('contextmenu', e => {
      if (!this.active || (e.target as HTMLElement).closest?.('input, textarea')) return;
      e.preventDefault();
      const r = right;
      right = null;
      if (!r || Math.hypot(e.clientX - r.x, e.clientY - r.y) > TAP_TOLERANCE.mouse) return;
      if (this.selectedItem) this.selectItem(null);
    });

    addEventListener('resize', () => {
      for (const s of this.scenes.values()) s.view.setAspect(aspect());
      this.inspectView.setAspect(aspect());
      this.renderer.setSize(innerWidth, innerHeight);
      this.needsRender = true;
      this.refreshHint();     // 轉成直的 / 橫的：要不要提示「左右拖曳」
    });
    canvas.addEventListener('pointercancel', e => { if (e.pointerId === downId) { downId = -1; panning = false; } });
  }

  /** 找出螢幕座標下方的物件 id；generous 時沒點中會在周圍再找一圈 */
  private pickAt(x: number, y: number, generous: boolean): string | null {
    const hit = this.pickPoint(x, y);
    if (hit || !generous) return hit;
    for (const r of TOUCH_PICK_RADII) {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const id = this.pickPoint(x + Math.cos(a) * r, y + Math.sin(a) * r);
        if (id) return id;
      }
    }
    return null;
  }

  private pickPoint(x: number, y: number): string | null {
    const camera = this.inspected ? this.inspectView.camera : this.active.view.camera;
    const targets = this.inspected ? [this.inspected.node] : this.active.roots;
    this.ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, camera);
    // 擺飾（窗戶、邊桌、線索文字…）不能互動：點到它們時穿過去，看後面（或底下）是什麼
    for (const h of this.raycaster.intersectObjects(targets, true)) {
      if (!isVisible(h.object) || !(h.object as THREE.Mesh).isMesh) continue;
      const id = findObjectId(h.object, true);
      const def = id ? this.engine.object(id) : undefined;
      // 點著的燭台就跟擺飾一樣，點擊穿過去
      if (def && (passesClicks(def) || (def.kind === 'candle' && this.engine.stateOf(def.id) === 'open'))) continue;
      if (!id && findObjectId(h.object)) continue;   // 點到房間裡的擺飾本身
      return id;
    }
    return null;
  }

  /** 現在可以把道具拖進房間裡用嗎（看密碼、提示、紙條、換房間時不行） */
  private canDropAt(): boolean {
    return !!this.active && !this.transitioning && !this.lockDialog.isOpen && !this.hintDialog.isOpen && !isPaperOpen();
  }

  /** 把道具從道具欄拖到房間裡的東西上放下：和「選了道具再點那個東西」一樣，用在那個東西上 */
  private useDropped(item: string, x: number, y: number): boolean {
    if (!this.canDropAt()) return false;
    const target = this.pickAt(x, y, matchMedia('(pointer: coarse)').matches);
    if (!target) return false;
    tapRing(x, y);
    if (this.selectedItem) this.selectItem(null);
    if (!this.engine.trigger({ event: 'item.used', item, target })) { toast('好像沒有作用…'); this.shakeObject(target); }
    return true;
  }

  /** 把一個道具拖到另一個組得起來的道具上放下：組合 */
  private combineDropped(a: string, b: string) {
    const wasOn = this.toolOn;
    this.selectedItem = null;
    if (!this.engine.combine(a, b)) return;
    if (wasOn) sound.switch();
    sound.unlock();
    this.renderInventory();
    this.refreshHint();
    this.refreshFlashlight();
    this.refreshMagnifier();
  }

  private onObjectClicked(id: string) {
    const def = this.engine.object(id);
    if (!def) return;

    // 手電筒開著、拿著放大鏡時照樣可以點東西；有規則用到它們才算「使用」
    if (this.toolOn) {
      if (this.engine.trigger({ event: 'item.used', item: this.selectedItem!, target: id })) return;
    } else if (this.selectedItem) {
      const item = this.selectedItem;
      this.selectItem(null);
      if (!this.engine.trigger({ event: 'item.used', item, target: id })) { toast('好像沒有作用…'); this.shakeObject(id); }
      return;
    }

    // 按鈕：按下去的動畫、聲音，交給引擎判斷順序
    if (def.kind === 'button') {
      const node = this.inspected ? undefined : this.active.nodes.get(id);
      if (node) { pressButton(node); this.pressing.add(node); }
      sound.tick();
      this.engine.press(id);
      this.engine.trigger({ event: 'object.clicked', target: id });
      return;
    }
    if ((def.kind === 'letter' || def.kind === 'note') && def.message) sound.paper();
    this.reading = def.kind === 'note' && def.message ? { id, text: def.message } : null;
    const handled = this.engine.trigger({ event: 'object.clicked', target: id });
    this.reading = null;
    if (handled) return;
    if (isPhoto(def)) {
      // 畫框裡自己的照片：放大看
      sound.paper();
      showPhoto(def.props!.image!, def.name);
    } else if (!this.inspected && def.inspectable) this.enterInspect(id);
    else if (def.lock && !this.engine.isSolved(id)) this.openLock(id);
    else if (isClockKind(def.kind) && def.requires == null && this.engine.stateOf(id) !== 'locked') {
      // 不能轉（或已經轉對了）的時鐘：放大看清楚指針
      this.lockDialog.viewClock(def.name, this.engine.clockTime(id) ?? def.props?.time ?? '10:10');
    }
    else if (def.kind === 'candle' && this.engine.stateOf(id) === 'locked') {
      toast('蠟燭沒點著。要找個東西點火…');
    } else if (def.requires != null && this.engine.stateOf(id) === 'locked') {
      const item = def.requires ? this.engine.item(def.requires) : undefined;
      toast(item ? `鎖住了，需要「${item.name}」。` : '鎖住了。');
      sound.locked();
      this.shakeObject(id);
    } else if (this.engine.stateOf(id) === 'locked') {
      // 由進階規則打開的東西：還沒達成條件
      toast('鎖住了。好像要先完成什麼才會打開…');
      sound.locked();
      this.shakeObject(id);
    }
  }

  /**
   * 讀過的紙條收進「紙條」後，房間裡（和 3D 檢視裡）的那張就拿走了（使用者要求）。
   * 只是畫面上看不到、點不到，遊戲進度不變（紙條不影響謎題，可通關檢查也不用管它）
   */
  private hideNote(id: string) {
    for (const s of this.scenes.values()) { const n = s.nodes.get(id); if (n) n.visible = false; }
    this.inspected?.node.traverse(n => { if (n.userData.objectId === id) n.visible = false; });
    this.needsRender = this.needsShadow = true;
  }

  private onGameEvent(e: GameEvent) {
    switch (e.type) {
      case 'message':
        if (this.reading && e.text === this.reading.text) {
          const id = this.reading.id;
          this.notes.collect(id, this.engine.object(id)?.name ?? '紙條', e.text);
          this.notes.read(id);
          this.hideNote(id);
        }
        else toast(e.text);
        break;
      case 'inventory': this.renderInventory(); this.scheduleSave(); break;
      case 'state': this.refreshInspectPanel(); this.stateSound(e.target, e.state); this.stateEffect(e.target, e.state); this.scheduleSave(); break;
      case 'scene':
        this.scheduleSave();
        this.exitInspect();
        sound.steps();
        this.transitioning = true;
        void fadeTransition(() => this.enterScene(e.scene)).then(() => { this.transitioning = false; });
        break;
      case 'end': {
        this.hintDialog.close();
        // 謎題裡有寫提示才顯示用了幾個
        const hasHints = this.engine.project.scenes.some(s => s.hints?.some(t => t.trim()));
        const time = this.elapsed;
        // 通關後可以選「繼續逛逛」留在遊戲裡（例如回去找彩蛋），所以先照常存檔；按「再玩一次」才清掉存檔
        this.saveNow();
        showEnding(e.text, hasHints ? [...this.hintsShown.values()].reduce((a, b) => a + b, 0) : undefined, time, {
          onContinue: () => {
            setAmbience(this.active.def.ambience ?? null);
            this.needsRender = true;
          },
          onReplay: () => {
            this.stopSaving();      // 從頭玩：下次打開也是從頭開始
            location.reload();
          },
        });
        setAmbience(null);
        sound.win();
        break;
      }
    }
  }

  /** 東西被撿起來、打開時的音效 */
  private stateSound(id: string, state: string) {
    const def = this.engine.object(id);
    if (!def) return;
    if (def.kind === 'hotspot' && state === 'open') { sound.tick(); if (def.gives) sound.pickup(); return; }
    if (state === 'taken') {
      sound.pickup();
      // 在 3D 檢視裡撿的：飄起來的動畫在檢視裡播，房間裡的那一個回去時直接不見，不要再播一次
      const node = this.inspected && this.active.nodes.get(id);
      if (node) Object.assign(node.userData, { takenAt: -Infinity, baseY: node.position.y, baseRotY: node.rotation.y, baseScale: node.scale.x });
    }
    if (state !== 'open') return;
    if (def.kind === 'candle') { sound.ignite(); return; }      // 火焰在下一幀由 syncObjects 打開
    const kind = def.kind === 'chest' || def.kind === 'crate' || def.kind === 'barrel' || def.kind === 'suitcase' ? 'lid'
      : def.kind === 'safe' || def.kind === 'medkit' ? 'metal' : def.kind === 'desk' ? 'drawer' : 'door';
    if (def.lock?.type === 'sequence') { sound.unlock(); sound.open(kind, 0.4); }
    else if (def.lock) sound.open(kind, 0.35);       // 密碼視窗已經播過解鎖聲，接在後面
    else { sound.tick(); sound.open(kind, 0.1); }      // 用鑰匙打開
  }

  /** 畫面上看得到的那個物件：3D 檢視中看檢視裡的複製品，不然看房間裡的 */
  private nodeOf(id: string): THREE.Object3D | undefined {
    if (this.inspected) {
      let found: THREE.Object3D | undefined;
      this.inspected.node.traverse(n => { if (!found && n.userData.objectId === id) found = n; });
      return found;
    }
    return this.active.nodes.get(id);
  }

  private shakeObject(id: string) {
    const node = this.nodeOf(id);
    if (node) this.fx.shake(node);
  }

  /** 打開、點火、撿東西時的光點 */
  private stateEffect(id: string, state: string) {
    const def = this.engine.object(id);
    const node = this.nodeOf(id);
    if (!def || !node || !node.visible) return;
    if (state === 'taken') this.fx.burst(node, 'pickup');
    else if (state === 'open') this.fx.burst(node, def.kind === 'candle' ? 'spark' : 'sparkle');
  }

  private refreshHint() {
    const item = this.selectedItem && this.engine.item(this.selectedItem);
    // 手機畫面窄，提示短一點
    const touch = matchMedia('(pointer: coarse)').matches;
    if (item && item.icon === 'flashlight') this.panel.setHint(touch ? '🔦 手指按住拖曳照照看｜再點一次手電筒關掉' : '🔦 手電筒打開了：移動滑鼠照照看，有些字只有照到才看得到｜按右鍵關掉');
    else if (item && item.icon === 'magnifier') this.panel.setHint(touch ? '🔍 手指按住拖曳，鏡片在手指上面｜再點一次收起來' : '🔍 拿著放大鏡：移動滑鼠看看，很小的字要用放大鏡才看得清楚｜按右鍵收起來');
    else if (item) {
      const canCombine = this.inventory.combinable().size > 0;
      this.panel.setHint(`已選取「${item.name}」— 點擊要使用的物件${canCombine ? '，或點亮起來的道具把兩個組合起來' : ''}${touch ? '' : '｜按右鍵放回去'}`);
    }
    else if (this.inspected) this.panel.setHint(matchMedia('(pointer: coarse)').matches ? '拖曳旋轉、兩指縮放｜點一下互動' : '拖曳旋轉、滾輪縮放｜點擊物件互動');
    else {
      const tap = matchMedia('(pointer: coarse)').matches ? '點一下物件互動' : '點擊物件互動｜移動滑鼠感受景深';
      this.panel.setHint(this.active?.view.panRange > 0 ? `${tap}｜左右拖曳看房間兩側` : tap);
    }
  }
}

const aspect = () => innerWidth / innerHeight;
