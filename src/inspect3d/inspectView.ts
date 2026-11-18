import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { fovFor } from '../scene/fov';

/** 拿起來看的東西最長的一邊至少這麼長（公尺）：鏡頭距離固定，太小的東西會只剩一個點 */
const MIN_VIEW_SIZE = 0.55;

/** 3D 物件檢視：把物件放在攝影棚燈光下，可 360° 拖曳旋轉、縮放 */
export class InspectView {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private current: THREE.Object3D | null = null;
  /** 鏡頭在事件裡就已經動過了（滾輪縮放是一次到位，不會等到下一幀的 update 才動） */
  private changed = false;

  constructor(dom: HTMLElement, aspect: number) {
    this.scene.background = vignetteBackground();
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x555555, 2.5));
    const key = new THREE.DirectionalLight(0xfff0dd, 4);
    key.position.set(2, 3, 2);
    const rim = new THREE.DirectionalLight(0xaaccff, 2.5);
    rim.position.set(-2, -1.5, -2);
    const under = new THREE.DirectionalLight(0xffffff, 2);   // 讓物件底部也看得清楚
    under.position.set(0.5, -3, 1);
    this.scene.add(key, rim, under);

    this.camera = new THREE.PerspectiveCamera(40, aspect, 0.05, 20);
    this.setAspect(aspect);
    this.controls = new OrbitControls(this.camera, dom);
    Object.assign(this.controls, {
      // 放開滑鼠後的慣性：0.15 大約 0.3 秒就停（預設 0.05 要滑 1 秒多，像在亂轉）
      enableDamping: true, dampingFactor: 0.15, enablePan: false, enabled: false,
      minDistance: 0.8, maxDistance: 4, minPolarAngle: 0, maxPolarAngle: Math.PI,
    });
    this.controls.addEventListener('change', () => { this.changed = true; });
  }

  /** 複製物件進入檢視，並把它的中心對準畫面正中央；回傳複製出的物件 */
  open(source: THREE.Object3D): THREE.Object3D {
    const obj = source.clone();
    // 很小的東西（鑰匙、零件、打火機）放大到看得清楚；箱子、書桌這些本來就夠大，不變
    obj.position.set(0, 0, 0);
    obj.rotation.set(0, 0, 0);
    obj.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3());
    const longest = Math.max(size.x, size.y, size.z);
    if (longest > 0 && longest < MIN_VIEW_SIZE) obj.scale.multiplyScalar(MIN_VIEW_SIZE / longest);
    this.place(obj);
    this.resetCamera();
    return obj;
  }

  /**
   * 把物件本身（不複製）放進檢視中央；編輯器的特寫模式用。
   * offset 傳入上次算好的置中位移，避免箱蓋開合時物件跳動；回傳這次使用的位移。
   */
  place(obj: THREE.Object3D, offset?: THREE.Vector3): THREE.Vector3 {
    if (this.current && this.current !== obj) this.scene.remove(this.current);
    obj.position.set(0, 0, 0);
    obj.rotation.set(0, 0, 0);
    obj.updateMatrixWorld(true);
    const center = offset ?? new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3());
    obj.position.sub(center);
    this.scene.add(obj);
    this.current = obj;
    return center;
  }

  resetCamera() {
    this.camera.position.set(1.1, 1.3, 1.4);   // 稍微從上往下看，打開的容器能看到裡面
    this.controls.target.set(0, 0, 0);
    this.controls.enabled = true;
    this.controls.update();
  }

  /** 馬上停住（不再慣性滑動）；有給 at 的話鏡頭回到那個位置 */
  freeze(at?: THREE.Vector3) {
    const pos = (at ?? this.camera.position).clone();
    this.controls.enableDamping = false;
    this.controls.update();          // 沒有慣性時，update 會把還沒轉完的量清掉
    this.controls.enableDamping = true;
    this.camera.position.copy(pos);
    this.controls.update();
  }

  /** 拖曳物件上的東西時暫停旋轉 */
  setRotateEnabled(enabled: boolean) {
    this.controls.enabled = enabled;
  }

  close() {
    this.controls.enabled = false;
  }

  /** 回傳鏡頭這一幀是否有移動（拖曳中或慣性滑動中） */
  update(): boolean {
    const moved = this.controls.update() || this.changed;
    this.changed = false;
    return moved;
  }

  setAspect(aspect: number) {
    this.camera.aspect = aspect;
    this.camera.fov = fovFor(aspect, 40, 1, 75);   // 畫面比正方形窄時，物件左右不會被切掉
    this.camera.updateProjectionMatrix();
  }
}

/** 中央偏暖、四周變暗的攝影棚背景 */
function vignetteBackground(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(256, 230, 20, 256, 256, 360);
  grad.addColorStop(0, '#4a3c2d');
  grad.addColorStop(0.55, '#1f1913');
  grad.addColorStop(1, '#080706');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
