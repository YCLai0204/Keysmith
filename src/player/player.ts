import * as THREE from 'three';
import { DEFAULT_BRIGHTNESS, LOW, TEX } from '../config';
import { GameEngine, type GameEvent } from '../core/engine';
import type { ItemDef, Project, SceneDef, TimeKey } from '../core/types';
import { InspectView } from '../inspect3d/inspectView';
import { attachTarget, buildObject, findObjectId, isDecor, isVisible, syncObjects } from '../objects/registry';
import { applyMetalEnvironment, createMetalEnvironment } from '../scene/environment';
import { onImageLoaded } from '../scene/imageTexture';
import { applyTime } from '../scene/lighting';
import { buildRoom, type Room } from '../scene/room';
import { RoomView } from '../scene/roomView';
import { InventoryBar } from '../ui/inventoryBar';
import { LockDialog } from '../ui/lockDialog';
import { fadeTransition, showEnding, showRotateHint, toast } from '../ui/overlays';
import { $ } from '../ui/dom';
import { Panel } from '../ui/panel';

interface LoadedScene {
  def: SceneDef;
  view: RoomView;
  room: Room;
  nodes: Map<string, THREE.Object3D>;   // 物件 id → 3D 模型
  roots: THREE.Object3D[];              // 直接放在場景裡的物件（可被點擊）
}

/** 按下到放開移動超過這個距離（px）視為拖曳，不算點擊；手指比滑鼠寬鬆 */
const TAP_TOLERANCE = { mouse: 6, touch: 14 };
/** 手指點擊沒點中時，往周圍這些半徑（px）再找一次，讓小物件比較好點 */
const TOUCH_PICK_RADII = [16, 32];

/** 播放器：讀取專案資料，建立場景，把玩家操作轉成引擎的觸發，再把結果呈現在畫面上 */
export class Player {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly engine: GameEngine;
  private readonly scenes = new Map<string, LoadedScene>();
  private active!: LoadedScene;
  private readonly inspectView: InspectView;
  private inspected: { id: string; node: THREE.Object3D } | null = null;
  private selectedItem: string | null = null;
  private transitioning = false;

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
  private lastRender = 0;
  private rendersThisSecond = 0;
  private perfWindowStart = 0;

  private readonly panel: Panel;
  private readonly inventory: InventoryBar;
  private readonly lockDialog = new LockDialog();

  constructor(project: Project) {
    this.renderer = new THREE.WebGLRenderer({ antialias: !LOW, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(LOW ? 1 : Math.min(devicePixelRatio, 1.25));
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    document.body.appendChild(this.renderer.domElement);

    this.engine = new GameEngine(project);
    this.engine.on(e => this.onGameEvent(e));
    this.inspectView = new InspectView(this.renderer.domElement, aspect());

    this.panel = new Panel({
      onTime: k => this.setTime(k),
      onBrightness: v => { this.brightness = v; this.updateExposure(); this.needsRender = true; },
      onUnlock: () => this.inspected && this.openLock(this.inspected.id),
      onBack: () => this.exitInspect(),
    }, LOW);
    this.inventory = new InventoryBar(id => this.selectItem(id));

    this.bindInput();
    onImageLoaded(() => { this.needsRender = true; });
  }

  /** 生成所有場景素材並開始遊戲（較耗時，呼叫前先讓載入畫面顯示） */
  start() {
    const t0 = performance.now();
    const metalEnv = createMetalEnvironment(this.renderer);
    for (const def of this.engine.project.scenes) {
      const loaded = this.loadScene(def);
      applyMetalEnvironment(loaded.view.scene, metalEnv);
      this.scenes.set(def.id, loaded);
    }
    this.enterScene(this.engine.scene);
    this.panel.setStats(`${LOW ? '低畫質' : '原畫質'}｜貼圖 ${TEX}px｜生成耗時 ${Math.round(performance.now() - t0)} ms`);
    this.panel.hideLoading();
    showRotateHint();
    this.renderer.setAnimationLoop(time => this.frame(time));
  }

  // ---------- 場景 ----------

  private loadScene(def: SceneDef): LoadedScene {
    const view = new RoomView(aspect());
    const room = buildRoom(view.scene, def.room);
    const nodes = new Map(def.objects.map(o => [o.id, buildObject(o)] as const));
    const roots: THREE.Object3D[] = [];
    for (const o of def.objects) {
      const node = nodes.get(o.id)!;
      const parent = o.parent ? nodes.get(o.parent) : undefined;
      if (parent) attachTarget(parent, o).add(node);
      else { view.scene.add(node); roots.push(node); }
    }
    room.setWindows(def.objects.filter(o => o.kind === 'window' && !o.parent).map(o => ({ x: o.position[0], y: o.position[1] })));
    return { def, view, room, nodes, roots };
  }

  private enterScene(id: string) {
    this.active = this.scenes.get(id)!;
    this.needsRender = this.needsShadow = true;
    this.setTime(this.active.def.time);
    this.panel.setSceneTitle(this.engine.project.meta.title, this.active.def.name);
    this.refreshNav();
    this.refreshHint();
  }

  /** 這個房間有設定往左 / 往右轉的話，畫面邊緣顯示箭頭（3D 檢視中不顯示） */
  private refreshNav() {
    const exits = this.active?.def.exits;
    $('navLeft').hidden = !exits?.left || !!this.inspected;
    $('navRight').hidden = !exits?.right || !!this.inspected;
  }

  private turn(side: 'left' | 'right') {
    const to = this.active.def.exits?.[side];
    if (!to || this.transitioning || this.inspected || this.lockDialog.isOpen) return;
    this.selectItem(null);
    this.engine.goto(to);
  }

  private setTime(key: TimeKey) {
    this.baseExposure = applyTime(this.active.room, key);
    this.updateExposure();
    this.panel.setTime(key);
    this.needsRender = this.needsShadow = true;
  }

  private updateExposure() {
    this.renderer.toneMappingExposure = this.baseExposure * this.brightness;
  }

  private frame(time: number) {
    this.trackPerf(time);
    const stateOf = (id: string) => this.engine.stateOf(id);
    let roomMoved = false;
    for (const r of this.active.roots) if (syncObjects(r, stateOf)) roomMoved = true;
    if (roomMoved) this.needsShadow = true;

    if (this.inspected) {
      const moved = syncObjects(this.inspected.node, stateOf);
      if (this.inspectView.update() || moved) this.needsRender = true;
      if (!this.needsRender) return;
      this.renderer.render(this.inspectView.scene, this.inspectView.camera);
    } else {
      if (this.active.view.update(this.parallax)) this.parallaxPending = true;
      if (roomMoved || (this.parallaxPending && time - this.lastRender >= 33)) this.needsRender = true;
      if (!this.needsRender) return;
      if (this.needsShadow) {
        this.renderer.shadowMap.needsUpdate = true;
        this.needsShadow = false;
      }
      this.renderer.render(this.active.view.scene, this.active.view.camera);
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
  }

  private exitInspect() {
    this.inspected = null;
    this.needsRender = true;
    this.inspectView.close();
    this.panel.setInspecting(false);
    this.refreshNav();
    this.refreshHint();
  }

  private refreshInspectPanel() {
    if (!this.inspected) return;
    const def = this.engine.object(this.inspected.id);
    this.panel.setInspecting(true, !!def?.lock && !this.engine.isSolved(this.inspected.id), def?.name);
  }

  private openLock(id: string) {
    const def = this.engine.object(id);
    if (def?.lock && !this.engine.isSolved(id)) {
      this.lockDialog.open(def.lock, def.name, input => this.engine.submitLock(id, input));
    }
  }

  // ---------- 背包 ----------

  private selectItem(id: string | null) {
    this.selectedItem = id === this.selectedItem ? null : id;
    this.renderInventory();
    this.refreshHint();
  }

  private renderInventory() {
    const items = this.engine.inventory.map(id => this.engine.item(id)).filter((i): i is ItemDef => !!i);
    this.inventory.render(items, this.selectedItem);
  }

  // ---------- 操作 ----------

  private bindInput() {
    const canvas = this.renderer.domElement;
    let downX = 0, downY = 0, downId = -1;

    // 滑鼠：視差 + 滑過物件時顯示手指游標（觸控沒有「滑過」，不需要）
    addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse' || !this.active) return;
      this.parallax.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
      canvas.style.cursor = this.pickAt(e.clientX, e.clientY, false) ? 'pointer' : 'default';
    });

    // 用 pointerdown / pointerup 判斷點擊，直接使用這次點擊的座標（不依賴先前的移動事件）
    canvas.addEventListener('pointerdown', e => {
      if (!e.isPrimary) return;
      downX = e.clientX;
      downY = e.clientY;
      downId = e.pointerId;
    });
    canvas.addEventListener('pointerup', e => {
      // 只接受左鍵 / 手指；切換場景的淡入淡出期間不接受點擊
      if (e.pointerId !== downId || e.button !== 0 || !this.active || this.lockDialog.isOpen || this.transitioning) return;
      downId = -1;
      const touch = e.pointerType !== 'mouse';
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > TAP_TOLERANCE[touch ? 'touch' : 'mouse']) return;
      const id = this.pickAt(e.clientX, e.clientY, touch);
      if (id) this.onObjectClicked(id);
      else if (this.selectedItem) this.selectItem(null);
    });

    $('navLeft').onclick = () => this.turn('left');
    $('navRight').onclick = () => this.turn('right');
    addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft') this.turn('left');
      else if (e.key === 'ArrowRight') this.turn('right');
    });

    addEventListener('resize', () => {
      for (const s of this.scenes.values()) s.view.setAspect(aspect());
      this.inspectView.setAspect(aspect());
      this.renderer.setSize(innerWidth, innerHeight);
      this.needsRender = true;
    });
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
      if (def && isDecor(def.kind)) continue;
      if (!id && findObjectId(h.object)) continue;   // 點到房間裡的擺飾本身
      return id;
    }
    return null;
  }

  private onObjectClicked(id: string) {
    const def = this.engine.object(id);
    if (!def) return;

    if (this.selectedItem) {
      const item = this.selectedItem;
      this.selectItem(null);
      if (!this.engine.trigger({ event: 'item.used', item, target: id })) toast('好像沒有作用…');
      return;
    }

    if (this.engine.trigger({ event: 'object.clicked', target: id })) return;
    if (!this.inspected && def.inspectable) this.enterInspect(id);
    else if (def.lock && !this.engine.isSolved(id)) this.openLock(id);
    else if (def.requires != null && this.engine.stateOf(id) === 'locked') {
      const item = def.requires ? this.engine.item(def.requires) : undefined;
      toast(item ? `鎖住了，需要「${item.name}」。` : '鎖住了。');
    }
  }

  private onGameEvent(e: GameEvent) {
    switch (e.type) {
      case 'message': toast(e.text); break;
      case 'inventory': this.renderInventory(); break;
      case 'state': this.refreshInspectPanel(); break;
      case 'scene':
        this.exitInspect();
        this.transitioning = true;
        void fadeTransition(() => this.enterScene(e.scene)).then(() => { this.transitioning = false; });
        break;
      case 'end': showEnding(e.text); break;
    }
  }

  private refreshHint() {
    const item = this.selectedItem && this.engine.item(this.selectedItem);
    if (item) this.panel.setHint(`已選取「${item.name}」— 點擊要使用的物件`);
    else if (this.inspected) this.panel.setHint(matchMedia('(pointer: coarse)').matches ? '拖曳旋轉、兩指縮放｜點一下互動' : '拖曳旋轉、滾輪縮放｜點擊物件互動');
    else this.panel.setHint(matchMedia('(pointer: coarse)').matches ? '點一下物件互動' : '點擊物件互動｜移動滑鼠感受景深');
  }
}

const aspect = () => innerWidth / innerHeight;
