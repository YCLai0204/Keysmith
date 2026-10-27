import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/** 3D 物件檢視：把物件放在攝影棚燈光下，可 360° 拖曳旋轉、縮放 */
export class InspectView {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private current: THREE.Object3D | null = null;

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
    this.controls = new OrbitControls(this.camera, dom);
    Object.assign(this.controls, {
      enableDamping: true, enablePan: false, enabled: false,
      minDistance: 0.8, maxDistance: 4, minPolarAngle: 0, maxPolarAngle: Math.PI,
    });
  }

  /** 複製物件進入檢視，並把它的中心對準畫面正中央；回傳複製出的物件 */
  open(source: THREE.Object3D): THREE.Object3D {
    if (this.current) this.scene.remove(this.current);
    const obj = source.clone();
    obj.position.set(0, 0, 0);
    obj.rotation.set(0, 0, 0);
    obj.updateMatrixWorld(true);
    obj.position.sub(new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3()));
    this.scene.add(obj);
    this.current = obj;

    this.camera.position.set(1.1, 1.3, 1.4);   // 稍微從上往下看，打開的容器能看到裡面
    this.controls.target.set(0, 0, 0);
    this.controls.enabled = true;
    this.controls.update();
    return obj;
  }

  close() {
    this.controls.enabled = false;
  }

  /** 回傳鏡頭這一幀是否有移動（拖曳中或慣性滑動中） */
  update(): boolean {
    return this.controls.update();
  }

  setAspect(aspect: number) {
    this.camera.aspect = aspect;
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
