import * as THREE from 'three';
import { DEFAULT_BRIGHTNESS, LOW } from '../config';
import { initialStateOf } from '../core/compile';
import type { ObjectDef, Project, SceneDef, Vec3 } from '../core/types';
import { partEmblem } from '../core/items';
import { InspectView } from '../inspect3d/inspectView';
import { CONTAINERS, holderFor, isContainer, onTopOf } from '../objects/containers';
import { CLUE_LIFT, REVEAL, baseUp } from '../objects/clue';
import { setHotspotGhost } from '../objects/hotspot';
import { isOnSurface } from '../core/compile';
import { MOVING_PARTS, applyTransform, attachTarget, buildObject, findObjectId, isVisible, syncObjects } from '../objects/registry';
import { disposeTree } from '../scene/dispose';
import { applyMetalEnvironment, createMetalEnvironment } from '../scene/environment';
import { onImageLoaded } from '../scene/imageTexture';
import { applyTime } from '../scene/lighting';
import { buildRoom, type Room, type RoomColorPart } from '../scene/room';
import { RoomView } from '../scene/roomView';
import type { Placement } from './catalog';
import { DOOR_Z, FOOTPRINT, clampPosition, isOnWall, overlapping } from './layout';

/** 按下後移動超過這個距離（px）才算拖曳 */
const DRAG_THRESHOLD = 4;

export interface StageHandlers {
  onSelect(id: string | null): void;
  /** 開始拖曳（編輯器在這時記錄復原點） */
  onDragStart(id: string): void;
  /** 一般物件拖曳到新位置（已經處理過碰撞與範圍） */
  onDrag(id: string, position: Vec3): void;
  /** 線索文字拖曳到另一個表面 */
  onSurfaceDrag(id: string, placement: Placement): void;
  onDragEnd(id: string): void;
  /** 「貼上線索」模式下點了某個表面 */
  onPlace(placement: Placement): void;
}

/** 拖曳中兩張畫面之間至少隔幾毫秒（每秒 30 張） */
const DRAG_FRAME_MS = 33;

type DragMode =
  | { kind: 'plane'; plane: THREE.Plane; offset: THREE.Vector3; parent: THREE.Object3D | null }
  | { kind: 'surface' };

/** 編輯器中間的 3D 畫面：顯示目前房間，點選、拖曳物件；也可以切到單一物件的特寫 */
export class Stage {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly env: THREE.Texture;
  private view: RoomView;
  private room: Room | null = null;
  private roomKey = '';
  private windowsKey = '';
  private readonly nodes = new Map<string, THREE.Object3D>();
  private readonly nodeKeys = new Map<string, string>();
  private scene: SceneDef | null = null;
  private defs = new Map<string, ObjectDef>();
  private selected: string | null = null;
  /** 選取外框：一個 1×1×1 的方框，依物件的碰撞箱縮放、跟著物件旋轉 */
  private readonly selectionHelper = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
    new THREE.LineBasicMaterial({ color: 0xf3d28d }),
  );
  /** 從左側清單拖曳時，可以放進去的目標物件顯示綠框 */
  private readonly dropHelper = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
    new THREE.LineBasicMaterial({ color: 0x3dff6e, depthTest: false, toneMapped: false }),   // 不被其他東西擋住，一定看得到
  );
  private dropTarget: string | null = null;

  /** 特寫模式：把物件放進攝影棚，可以旋轉查看、在任何一面貼線索 */
  private readonly focusView: InspectView;
  private focusId: string | null = null;
  private focusOffset: THREE.Vector3 | undefined;
  private placing = false;

  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private needsRender = true;
  private needsShadow = true;
  /** 正在拖曳物件：每秒最多畫 30 張（滑鼠每秒會送 60 次以上的移動，張張都畫顯示卡負擔很重；試玩的視差也是每秒 30 張） */
  private dragging = false;
  private lastRender = 0;

  constructor(private readonly container: HTMLElement, private readonly handlers: StageHandlers) {
    this.renderer = new THREE.WebGLRenderer({ antialias: !LOW, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(LOW ? 1 : Math.min(devicePixelRatio, 1.25));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(this.renderer.domElement);
    this.env = createMetalEnvironment(this.renderer);
    this.view = new RoomView(1);
    this.focusView = new InspectView(this.renderer.domElement, 1);
    this.focusView.close();
    this.selectionHelper.visible = false;
    this.selectionHelper.matrixAutoUpdate = false;
    this.dropHelper.visible = false;
    this.dropHelper.matrixAutoUpdate = false;
    this.dropHelper.renderOrder = 10;

    onImageLoaded(() => { this.needsRender = true; });
    REVEAL.base.value = 0.5;   // 隱藏的字在編輯器裡顯示成半透明
    setHotspotGhost(true);      // 看不出來的暗格在編輯器裡顯示成半透明的框
    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
    this.bindInput();
    this.renderer.setAnimationLoop(time => this.frame(time));
  }

  /** 目前的專案（show 時給的） */
  private project?: Project;

  get focused() { return this.focusId; }

  /** 把資料套到畫面上：房間外觀改了才重建房間，物件只重建有變的（project：零件要知道組合後變成什麼；沒給就用上次的） */
  show(scene: SceneDef, selected: string | null, project = this.project) {
    this.project = project;
    const roomKey = scene.id + JSON.stringify(scene.room);
    if (roomKey !== this.roomKey) this.rebuildRoom(scene, roomKey);
    this.scene = scene;
    this.defs = new Map(scene.objects.map(o => [o.id, o]));

    // 先把所有物件從父層拿下來，避免釋放箱子時連裡面的東西一起釋放
    for (const node of this.nodes.values()) node.removeFromParent();
    for (const [id, node] of this.nodes) {
      if (this.defs.has(id)) continue;
      disposeTree(node);
      this.nodes.delete(id);
      this.nodeKeys.delete(id);
    }
    for (const def of scene.objects) {
      const key = visualKey(def, project);
      let node = this.nodes.get(def.id);
      if (!node || this.nodeKeys.get(def.id) !== key) {
        if (node) disposeTree(node);
        node = buildObject(def, { project });
        applyMetalEnvironment(node, this.env);
        this.nodes.set(def.id, node);
        this.nodeKeys.set(def.id, key);
      }
      applyTransform(node, def);
    }
    for (const def of scene.objects) {
      const parent = def.parent ? this.nodes.get(def.parent) : undefined;
      (parent ? attachTarget(parent, def) : this.view.scene).add(this.nodes.get(def.id)!);
    }
    this.updateWindows();
    // 檯燈是物件，物件放好之後才套用時間光線
    this.renderer.toneMappingExposure = applyTime(this.room!, scene.time) * DEFAULT_BRIGHTNESS;

    if (this.focusId && !this.nodes.has(this.focusId)) this.focusId = null;
    if (this.focusId) this.focusOffset = this.focusView.place(this.nodes.get(this.focusId)!, this.focusOffset);

    this.selected = selected && this.defs.has(selected) ? selected : null;
    this.updateSelectionBox();
    this.needsRender = this.needsShadow = true;
  }

  /** 拖曳中只改位置，不重建 */
  moveNode(id: string, position: Vec3) {
    const node = this.nodes.get(id), def = this.defs.get(id);
    if (!node || !def) return;
    node.position.set(...position);
    if (def.kind === 'window') this.updateWindows();
    this.updateSelectionBox();
    this.needsRender = this.needsShadow = true;
  }

  /** 進入 / 離開物件特寫 */
  focus(id: string | null) {
    if (id === this.focusId) return;
    this.focusId = id;
    this.focusOffset = undefined;
    if (id && this.scene) {
      this.show(this.scene, this.selected);
      this.focusView.resetCamera();
    } else {
      this.focusView.close();
      if (this.scene) this.show(this.scene, this.selected);
    }
  }

  /** 「貼上線索」模式：下一次點擊表面就貼上 */
  setPlacing(on: boolean) {
    this.placing = on;
    if (on && this.focusId) this.focusView.freeze();     // 還在慣性滑動的話先停住，才點得準
    this.renderer.domElement.style.cursor = on ? 'crosshair' : 'default';
  }

  /** 選色時的即時預覽（不重建房間，選好後 show 會照新顏色重建） */
  previewRoomColor(part: RoomColorPart, from: [number, number, number], to: [number, number, number]) {
    if (!this.room) return;
    this.room.previewColor(part, from, to);
    this.needsRender = true;
  }

  private rebuildRoom(scene: SceneDef, roomKey: string) {
    for (const node of this.nodes.values()) node.removeFromParent();
    disposeTree(this.view.scene);
    for (const node of this.nodes.values()) disposeTree(node);
    this.nodes.clear();
    this.nodeKeys.clear();

    this.view = new RoomView(this.aspect());
    this.room = buildRoom(this.view.scene, scene.room);
    applyMetalEnvironment(this.view.scene, this.env);
    this.roomKey = roomKey;
    this.windowsKey = '';
  }

  /** 後牆依窗戶位置挖洞 */
  private updateWindows() {
    if (!this.room) return;
    const centers = [...this.defs.values()]
      .filter(d => d.kind === 'window' && !d.parent)
      .map(d => {
        const p = this.nodes.get(d.id)?.position;
        return { x: p?.x ?? d.position[0], y: p?.y ?? d.position[1] };
      });
    const key = JSON.stringify(centers);
    if (key === this.windowsKey) return;
    this.windowsKey = key;
    this.room.setWindows(centers);
  }

  private get activeScene(): THREE.Scene {
    return this.focusId ? this.focusView.scene : this.view.scene;
  }

  private get activeCamera(): THREE.Camera {
    return this.focusId ? this.focusView.camera : this.view.camera;
  }

  private updateSelectionBox() {
    const node = this.selected ? this.nodes.get(this.selected) : undefined;
    // 特寫模式中選到的是特寫物件本身時不畫外框，方便看清楚
    const show = !!node && !(this.focusId && this.selected === this.focusId);
    this.selectionHelper.visible = show;
    if (this.selectionHelper.parent !== this.activeScene) this.activeScene.add(this.selectionHelper);
    if (node && show) {
      const def = this.defs.get(this.selected!)!;
      this.fitBox(this.selectionHelper, node, def);
      const overlap = !!this.scene && overlapping(this.scene, def).length > 0;
      (this.selectionHelper.material as THREE.LineBasicMaterial).color.setHex(overlap ? 0xff5a4a : 0xf3d28d);
    }
    const target = this.dropTarget ? this.nodes.get(this.dropTarget) : undefined;
    this.dropHelper.visible = !!target;
    if (this.dropHelper.parent !== this.activeScene) this.activeScene.add(this.dropHelper);
    if (target) this.fitBox(this.dropHelper, target, this.defs.get(this.dropTarget!)!, 0.06);
    this.needsRender = true;
  }

  /** 從左側清單拖曳物件經過可以放進去的目標時，標示那個目標（null = 取消） */
  setDropTarget(id: string | null) {
    if (id === this.dropTarget) return;
    this.dropTarget = id;
    this.updateSelectionBox();
  }

  /** 把外框對齊物件的碰撞箱（和碰撞判定用的是同一份尺寸，見 layout.ts 的 FOOTPRINT） */
  private fitBox(helper: THREE.LineSegments, node: THREE.Object3D, def: ObjectDef, pad = 0.02) {
    let size: THREE.Vector3, center: THREE.Vector3;
    const fp = FOOTPRINT[def.kind];
    if (fp) {
      size = new THREE.Vector3(...fp.size);
      center = new THREE.Vector3(...fp.center);
    } else {
      // 線索文字：用文字平面本身的大小
      const mesh = node.children[0] as THREE.Mesh;
      mesh.geometry.computeBoundingBox();
      const box = mesh.geometry.boundingBox!;
      size = box.getSize(new THREE.Vector3()).setZ(0.01);
      center = box.getCenter(new THREE.Vector3());
    }
    size.addScalar(pad);    // 外框比物件大一點點，才不會和表面重疊看不到
    node.updateWorldMatrix(true, false);
    helper.matrix.copy(node.matrixWorld)
      .multiply(new THREE.Matrix4().makeTranslation(center.x, center.y, center.z))
      .multiply(new THREE.Matrix4().makeScale(size.x, size.y, size.z));
    helper.matrixWorldNeedsUpdate = true;
  }

  /** 編輯時顯示物件的初始狀態；選到箱子或箱子裡的東西時把箱子打開，方便看到裡面 */
  private stateOf = (id: string): string => {
    const def = this.defs.get(id);
    if (!def) return '';
    const sel = this.selected ? this.defs.get(this.selected) : undefined;
    if (isContainer(def.kind) && (this.selected === id || (sel?.parent === id && !sel.onTop))) return 'open';
    return initialStateOf(def);
  };

  private frame(time: number) {
    let moved = false;
    for (const node of this.nodes.values()) if (!node.parent?.userData.objectId && syncObjects(node, this.stateOf)) moved = true;
    if (moved) {
      this.updateSelectionBox();
      this.needsShadow = true;
    }
    if (this.focusId && this.focusView.update()) this.needsRender = true;
    if (!this.needsRender) return;
    if (this.dragging && time - this.lastRender < DRAG_FRAME_MS) return;    // 拖曳中：這張先不畫，下一張再一起畫
    if (this.needsShadow && !this.focusId) {
      this.renderer.shadowMap.needsUpdate = true;
      this.needsShadow = false;
    }
    this.renderer.render(this.activeScene, this.activeCamera);
    this.needsRender = false;
    this.lastRender = time;
  }

  private resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.view.setAspect(w / h);
    this.focusView.setAspect(w / h);
    this.needsRender = true;
  }

  private aspect() {
    return (this.container.clientWidth || 1) / (this.container.clientHeight || 1);
  }

  // ---------- 點選與拖曳 ----------

  private bindInput() {
    const canvas = this.renderer.domElement;
    let drag: { id: string; pointer: number; startX: number; startY: number; mode: DragMode; started: boolean } | null = null;
    let tap: { x: number; y: number; pointer: number; camera: THREE.Vector3 } | null = null;

    // capture：比特寫模式的旋轉控制先收到事件，按在可拖曳的東西上時先暫停旋轉
    canvas.addEventListener('pointerdown', e => {
      if (e.button !== 0 || !e.isPrimary) return;
      tap = { x: e.clientX, y: e.clientY, pointer: e.pointerId, camera: this.focusView.camera.position.clone() };
      if (this.placing) return;
      const id = this.pick(e);
      if (id || !this.focusId) this.handlers.onSelect(id);
      const mode = id ? this.dragMode(id, e) : null;
      if (!id || !mode) return;
      drag = { id, pointer: e.pointerId, startX: e.clientX, startY: e.clientY, mode, started: false };
      this.focusView.setRotateEnabled(false);
      canvas.setPointerCapture(e.pointerId);
    }, { capture: true });

    canvas.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.pointer) {
        if (e.pointerType === 'mouse' && !this.placing) canvas.style.cursor = this.pick(e) ? 'grab' : 'default';
        return;
      }
      if (!drag.started) {
        if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < DRAG_THRESHOLD) return;
        drag.started = true;
        this.dragging = true;
        this.handlers.onDragStart(drag.id);
      }
      canvas.style.cursor = 'grabbing';
      this.dragTo(drag.id, drag.mode, e);
    });

    const end = (e: PointerEvent) => {
      const wasTap = tap && e.pointerId === tap.pointer && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < DRAG_THRESHOLD;
      // 特寫時點一下（不是拖曳）：手抖造成的一點點轉動不算，鏡頭回到按下去時的位置
      if (wasTap && this.focusId) this.focusView.freeze(tap!.camera);
      tap = null;
      if (this.placing && wasTap && e.type === 'pointerup') {
        const placement = this.surfaceAt(e);
        if (placement) this.handlers.onPlace(placement);
      }
      if (!drag || e.pointerId !== drag.pointer) return;
      if (drag.started) this.handlers.onDragEnd(drag.id);
      drag = null;
      this.dragging = false;
      this.needsRender = true;
      if (this.focusId) this.focusView.setRotateEnabled(true);
      canvas.style.cursor = 'grab';
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  /** 決定這個物件怎麼拖：線索貼著表面、門窗沿著牆、箱子裡的東西在托盤上、其他在地板上 */
  private dragMode(id: string, e: PointerEvent): DragMode | null {
    const def = this.defs.get(id), node = this.nodes.get(id);
    if (!def || !node) return null;
    if (isOnSurface(def)) return { kind: 'surface' };
    if (this.focusId === id) return null;             // 特寫中的物件本身用來旋轉，不拖曳

    let plane: THREE.Plane, parent: THREE.Object3D | null = null;
    if (def.parent) {
      parent = node.parent;
      const containerKind = this.defs.get(def.parent)?.kind;
      const spec = holderFor(def, containerKind);
      if (!parent || !spec) return null;
      // 托盤平面（桌面也一樣）：箱子座標的 y = 托盤高度，轉成畫面上的世界座標
      parent.updateWorldMatrix(true, false);
      const origin = parent.localToWorld(new THREE.Vector3(0, spec.shelfY, 0));
      const up = new THREE.Vector3(0, 1, 0).transformDirection(parent.matrixWorld);
      plane = new THREE.Plane().setFromNormalAndCoplanarPoint(up, origin);
    } else if (this.focusId) {
      return null;
    } else if (isOnWall(def)) {
      plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -(def.kind === 'door' ? DOOR_Z : def.position[2]));
    } else {
      // 用「按下去那一點」的高度當拖曳平面：按在檯燈上方就用檯燈的高度，
      // 按住的那一點才會一直跟著滑鼠（用地板高度的話，越高的地方偏得越多）
      this.setRay(e);
      const grabbed = this.raycaster.intersectObject(node, true).find(h => isVisible(h.object) && (h.object as THREE.Mesh).isMesh);
      plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(grabbed?.point.y ?? 0));
    }
    const hit = this.hitPlane(e, plane);
    if (!hit) return null;
    const here = parent ? parent.worldToLocal(hit.clone()) : hit;
    return { kind: 'plane', plane, parent, offset: new THREE.Vector3(...def.position).sub(here) };
  }

  private dragTo(id: string, mode: DragMode, e: PointerEvent) {
    const def = this.defs.get(id);
    if (!def || !this.scene) return;
    if (mode.kind === 'surface') {
      const placement = this.surfaceAt(e);
      if (placement) this.handlers.onSurfaceDrag(id, placement);
      return;
    }
    const hit = this.hitPlane(e, mode.plane);
    let local = hit && (mode.parent ? mode.parent.worldToLocal(hit) : hit).add(mode.offset);
    if (!mode.parent && !isOnWall(def)) {
      // 地上的東西已經靠到最裡面的牆、滑鼠還往上移時，地板平面的交點會跑到牆後面很遠的地方
      // （越接近地平線越遠，左右也被放大很多倍，東西就左右亂跑）；滑鼠指到牆後面時，
      // 改用「靠牆那一排」的直立平面算左右位置，東西就沿著牆跟著滑鼠走
      const backZ = clampPosition(def, [def.position[0], def.position[1], -100], this.scene)[2];
      if (!local || local.z < backZ) {
        const along = this.hitPlane(e, new THREE.Plane(new THREE.Vector3(0, 0, 1), -(backZ - mode.offset.z)));
        if (along) local = along.add(mode.offset).setZ(backZ);
      }
    }
    if (!local) return;
    // 牆上的東西（門以外）可以上下左右移動；地上的東西在地板上移動
    const wanted: Vec3 = isOnWall(def) && def.kind !== 'door'
      ? [local.x, local.y, def.position[2]]
      : [local.x, def.position[1], local.z];
    // 不會被其他物件擋住（疊在一起時外框變紅、檢查結果會提醒），只限制在房間 / 托盤範圍內
    this.handlers.onDrag(id, clampPosition(def, wanted, this.scene));
  }

  private setRay(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.ndc.set((e.clientX - rect.left) / rect.width * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.activeCamera);
  }

  private pickRoots(): THREE.Object3D[] {
    if (this.focusId) return [this.nodes.get(this.focusId)!];
    return [...this.nodes.values()].filter(n => n.parent === this.view.scene);
  }

  /**
   * 點到的物件：
   * 1. 已經選取的物件優先（就算被箱壁擋住一部分，按在它附近也是拖它）。
   * 2. 打開的箱子裡的小東西優先於箱子本身：按在箱子裡鑰匙附近就是抓鑰匙。
   * 3. 其他照前後順序，最前面的那個。
   * 小東西（鑰匙很薄）另外用放大的「抓取範圍」判定，不用剛好按在模型上。
   */
  private pick(e: PointerEvent): string | null {
    this.setRay(e);
    const meshHits = this.raycaster.intersectObjects(this.pickRoots(), true)
      .filter(h => isVisible(h.object) && (h.object as THREE.Mesh).isMesh)
      .map(h => ({ id: findObjectId(h.object), distance: h.distance }))
      // 被擋在後面的箱內物品，只有從箱口看進去時才算點到（最前面直接點到的不受限制）
      .filter((h, i) => {
        const d = i > 0 && h.id ? this.defs.get(h.id) : undefined;
        const parent = d?.parent;
        return !parent || !!d?.onTop || !isContainer(this.defs.get(parent)?.kind) || this.throughOpening(parent);
      });
    const grabHits = this.grabZoneHits();
    const all = [...meshHits, ...grabHits];

    const first = meshHits[0];
    // 直接點到貼在 / 放在選取物件上的東西（例如箱底的線索），選它而不是選取中的物件
    if (first?.id && this.selected && this.defs.get(first.id)?.parent === this.selected) return first.id;
    // 打開的箱子裡、滑鼠附近的小東西（箱子是最前面點到的，或是目前選取的）
    const inner = grabHits.find(h => {
      const d = this.defs.get(h.id), parent = d?.parent;
      return parent && (parent === first?.id || parent === this.selected) && (this.stateOf(parent) === 'open' || onTopOf(d!, this.defs.get(parent)?.kind));
    });
    if (inner) return inner.id;
    if (this.selected && all.some(h => h.id === this.selected)) return this.selected;
    const nearestGrab = grabHits.find(h => !this.defs.get(h.id)?.parent && (!first || h.distance < first.distance));
    return nearestGrab?.id ?? first?.id ?? null;
  }

  /** 滑鼠的射線是不是從開口看進這個容器（箱子從上面、保險箱 / 櫃子從正面；開口旁邊留一點寬容） */
  private throughOpening(containerId: string): boolean {
    const node = this.nodes.get(containerId);
    const spec = CONTAINERS[this.defs.get(containerId)?.kind ?? 'chest'];
    if (!node || !spec) return false;
    node.updateWorldMatrix(true, false);
    const ray = this.raycaster.ray.clone().applyMatrix4(node.matrixWorld.clone().invert());
    const MARGIN = 0.14;
    if (spec.opening === 'top') {
      // 箱口在上面：要由上往下看
      if (ray.direction.y >= 0) return false;
      const t = (spec.h - ray.origin.y) / ray.direction.y;
      if (t < 0) return false;
      const p = ray.at(t, new THREE.Vector3());
      // 抽屜打開時開口跟著往前
      const cz = (spec.cz ?? 0) + (spec.slide && this.stateOf(containerId) === 'open' ? spec.slide : 0);
      return Math.abs(p.x - (spec.cx ?? 0)) < spec.w / 2 + MARGIN && Math.abs(p.z - cz) < spec.d / 2 + MARGIN;
    }
    // 門在正面：要從前面往裡面看
    if (ray.direction.z >= 0) return false;
    const t = (spec.d / 2 - ray.origin.z) / ray.direction.z;
    if (t < 0) return false;
    const p = ray.at(t, new THREE.Vector3());
    return Math.abs(p.x) < spec.w / 2 + MARGIN && p.y > spec.y0 - MARGIN && p.y < spec.h + MARGIN;
  }

  /** 小東西的抓取範圍：碰撞箱每邊至少放大到 GRAB_MIN；回傳射線碰到的（由近到遠） */
  private grabZoneHits(): { id: string; distance: number }[] {
    const GRAB_MIN = 0.12, GRAB_MAX = 0.5;
    const hits: { id: string; distance: number }[] = [];
    const roots = this.pickRoots();
    const ray = new THREE.Ray(), point = new THREE.Vector3();
    for (const [id, node] of this.nodes) {
      const fp = FOOTPRINT[this.defs.get(id)?.kind ?? 'clue'];
      // 只給「又薄又小」的東西（鑰匙、信封、紙條）；地毯雖然薄但很大，給了會蓋住放在上面的東西
      if (!fp || Math.min(...fp.size) >= GRAB_MIN || Math.max(...fp.size) > GRAB_MAX || !isVisible(node)) continue;
      if (!roots.some(r => r === node || isDescendant(node, r))) continue;
      // 箱子裡的東西只有箱子打開時才抓得到
      const parent = this.defs.get(id)?.parent;
      if (parent && this.stateOf(parent) !== 'open') continue;
      // 而且要從箱口看進去：從箱底、側面看時抓取範圍會穿過箱壁，點箱底不應該點到裡面的東西
      if (parent && !this.throughOpening(parent)) continue;
      node.updateWorldMatrix(true, false);
      const inv = node.matrixWorld.clone().invert();
      ray.copy(this.raycaster.ray).applyMatrix4(inv);
      const size = new THREE.Vector3(...fp.size).max(new THREE.Vector3(GRAB_MIN, GRAB_MIN, GRAB_MIN));
      const box = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...fp.center), size);
      if (!ray.intersectBox(box, point)) continue;
      hits.push({ id, distance: point.applyMatrix4(node.matrixWorld).distanceTo(this.raycaster.ray.origin) });
    }
    return hits.sort((a, b) => a.distance - b.distance);
  }

  private hitPlane(e: PointerEvent, plane: THREE.Plane): THREE.Vector3 | null {
    this.setRay(e);
    return this.raycaster.ray.intersectPlane(plane, new THREE.Vector3());
  }

  /**
   * 文字要轉幾度才會「從目前的鏡頭看是正的」：每 5° 試一次，把文字的上方投影到畫面上，
   * 挑最接近畫面正上方的那個角度（斜著看的表面也準，因為比的是真正看到的樣子）。
   * worldBaseUp = 文字沒旋轉時的上方（世界座標）；point = 貼上去的位置（世界座標）。
   */
  private uprightSpin(normal: THREE.Vector3, worldBaseUp: THREE.Vector3, point: THREE.Vector3): number {
    const n = normal.clone().normalize();
    const base = worldBaseUp.clone().normalize();
    const side = new THREE.Vector3().crossVectors(n, base);
    const cam = this.activeCamera;
    const aspect = this.aspect();
    const p0 = point.clone().project(cam);
    const dir = new THREE.Vector3(), p1 = new THREE.Vector3();
    const step = Math.PI / 36;
    let best = 0, bestErr = Infinity;
    for (let k = 0; k < 72; k++) {
      const a = k * step;
      // 繞表面方向轉 a 之後，文字的上方 = cos(a)·base + sin(a)·(n × base)
      dir.copy(base).multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a));
      p1.copy(point).addScaledVector(dir, 0.05).project(cam);
      const err = Math.abs(Math.atan2((p1.x - p0.x) * aspect, p1.y - p0.y));   // 0 = 畫面正上方
      if (err < bestErr) { bestErr = err; best = a; }
    }
    return best;
  }

  /**
   * 找出滑鼠下的表面，算出線索要貼的位置：
   * 點到物件就貼在物件上（跟著物件移動），點到牆或地板就貼在房間裡。
   */
  private surfaceAt(e: PointerEvent): Placement | null {
    this.setRay(e);
    const root = this.focusId ? this.nodes.get(this.focusId)! : this.view.scene;
    for (const h of this.raycaster.intersectObject(root, true)) {
      const mesh = h.object as THREE.Mesh;
      if (!mesh.isMesh || !h.face || !isVisible(mesh) || mesh.userData.noPlace) continue;
      const ownerId = findObjectId(mesh);
      const owner = ownerId ? this.defs.get(ownerId) : undefined;
      if (owner && (isOnSurface(owner) || owner.kind === 'key' || owner.kind === 'part' || owner.kind === 'flashlight' || owner.kind === 'lighter')) continue;

      const normal = h.face.normal.clone().transformDirection(mesh.matrixWorld);
      if (normal.dot(this.raycaster.ray.direction) > 0) normal.negate();   // 雙面材質（燈罩）的背面
      const point = h.point.clone().addScaledVector(normal, CLUE_LIFT);

      if (!ownerId) return { position: round(point), normal: round(normal), rotationY: this.uprightSpin(normal, baseUp(normal), point) };
      const ownerNode = this.nodes.get(ownerId)!;
      let attach: THREE.Object3D = ownerNode, part: string | undefined;
      for (let p = mesh.parent; p && p !== ownerNode; p = p.parent) {
        if (MOVING_PARTS.includes(p.name)) { attach = p; part = p.name; break; }
      }
      attach.updateWorldMatrix(true, false);
      const inv = attach.matrixWorld.clone().invert();
      const localNormal = normal.clone().transformDirection(inv);
      // 文字的基準方向是用「貼上去那個物件自己的」座標算的，轉到畫面上再比較
      const worldBaseUp = baseUp(localNormal).transformDirection(attach.matrixWorld);
      const rotationY = this.uprightSpin(normal, worldBaseUp, point);
      return { parent: ownerId, part, position: round(point.applyMatrix4(inv)), normal: round(localNormal), rotationY };
    }
    return null;
  }
}

const round = (v: THREE.Vector3): Vec3 => [v.x, v.y, v.z].map(n => Math.round(n * 10000) / 10000) as Vec3;

/** 會影響 3D 外觀的設定（位置、名稱這些改了不用重建模型） */
/** 物件的外觀有沒有變（變了才重建模型）：props，加上手寫紙條寫在紙上的字 */
function visualKey(def: ObjectDef, project: Project | undefined): string {
  return def.kind + JSON.stringify(def.props ?? {}) + (def.kind === 'note' ? def.message ?? '' : '')
    + (def.kind === 'part' && project ? partEmblem(project, def.gives) ?? '' : '');
}

function isDescendant(node: THREE.Object3D, ancestor: THREE.Object3D): boolean {
  for (let n = node.parent; n; n = n.parent) if (n === ancestor) return true;
  return false;
}
