import * as THREE from 'three';
import { LOW } from '../config';
import { TINY, TINY_BLUR } from '../objects/clue';
import { setHotspotLensHint } from '../objects/hotspot';

/** 放大幾倍 */
export const MAGNIFY = 4;

/** 鏡片的半徑（像素）：畫面越小鏡片越小，但不小於 70、不大於 130 */
export const lensRadius = () => Math.round(Math.max(70, Math.min(130, Math.min(innerWidth, innerHeight) * 0.16)));

/**
 * 放大鏡：在畫面上的一個圓裡，把底下的東西放大 MAGNIFY 倍。
 * 做法：同一個房間用「只看那一小塊」的鏡頭再畫一次到一張小圖上（鏡片有多大就畫多大，不是整個畫面），
 * 再把小圖用圓形貼回畫面上；黃銅框和握把是蓋在上面的 HTML。
 * 很小的字（線索文字的「很小，要用放大鏡看」）平常畫成模糊的一團，畫鏡片裡面時才是清楚的（objects/clue.ts 的 TINY）；
 * 「看不出來」的暗格在鏡片裡有一圈亮框（objects/hotspot.ts 的 setHotspotLensHint）。
 * 只有畫面要重畫時才跟著畫（滑鼠移動時每秒最多 30 次），靜止時不多花顯示卡。
 */
export class MagnifierLens {
  /** 半浮點數的小圖：還沒調整亮度（色調對應）前的顏色，貼回畫面時再和房間一樣調，亮的地方不會變成一片白 */
  private readonly target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: LOW ? 0 : 4 });
  private readonly camera = new THREE.PerspectiveCamera();
  private readonly overlay = new THREE.Scene();
  private readonly screenCamera = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
  private readonly disk: THREE.Mesh;
  /** 黃銅框和握把（HTML，不擋滑鼠） */
  private readonly frame: HTMLElement;

  constructor() {
    this.disk = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshBasicMaterial({ map: this.target.texture, depthTest: false, depthWrite: false }));
    this.overlay.add(this.disk);
    this.frame = document.createElement('div');
    this.frame.className = 'magnifier-lens';
    this.frame.hidden = true;
    // 放在 body 最前面：之後的按鈕、提示文字、背包都畫在鏡框上面，不會被握把蓋住
    document.body.prepend(this.frame);
  }

  /** 收起來（不是放大鏡模式時） */
  hide() {
    this.frame.hidden = true;
  }

  /**
   * 在鏡片中心 (x, y)（螢幕像素）畫出放大的樣子；要在房間畫好之後呼叫（畫在房間上面）。
   * camera 是房間（或 3D 檢視）的鏡頭；手機平移畫面時的偏移（view offset）也算進去。
   */
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, x: number, y: number) {
    const W = innerWidth, H = innerHeight, R = lensRadius();
    const size = Math.max(1, Math.round(2 * R * renderer.getPixelRatio()));
    if (this.target.width !== size) this.target.setSize(size, size);

    // 鏡頭：位置、方向和房間的一樣，只看鏡片底下那一小塊（寬 2R / MAGNIFY 像素）
    const v = camera.view?.enabled ? camera.view : { fullWidth: 1, fullHeight: 1, offsetX: 0, offsetY: 0, width: 1, height: 1 };
    const fx = v.offsetX + (x / W) * v.width, fy = v.offsetY + (y / H) * v.height;
    const lw = ((2 * R) / MAGNIFY / W) * v.width, lh = ((2 * R) / MAGNIFY / H) * v.height;
    this.camera.copy(camera);
    camera.matrixWorld.decompose(this.camera.position, this.camera.quaternion, this.camera.scale);
    this.camera.setViewOffset(v.fullWidth, v.fullHeight, fx - lw / 2, fy - lh / 2, lw, lh);
    this.camera.aspect = camera.aspect;     // setViewOffset 會把長寬比改掉，設回房間鏡頭的
    this.camera.updateProjectionMatrix();

    const prev = renderer.getRenderTarget();
    TINY.blur.value = 0;                    // 鏡片裡很小的字是清楚的
    setHotspotLensHint(true);               // 「看不出來」的暗格在鏡片裡有亮框
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, this.camera);
    renderer.setRenderTarget(prev);
    TINY.blur.value = TINY_BLUR;
    setHotspotLensHint(false);

    // 貼回畫面：圓形，中心在 (x, y)
    this.screenCamera.right = W;
    this.screenCamera.top = H;
    this.screenCamera.updateProjectionMatrix();
    this.disk.position.set(x, H - y, 0);
    this.disk.scale.set(R, R, 1);
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.render(this.overlay, this.screenCamera);
    renderer.autoClear = autoClear;

    this.frame.hidden = false;
    this.frame.style.width = this.frame.style.height = `${2 * R}px`;
    this.frame.style.transform = `translate(${x - R}px, ${y - R}px)`;
    this.frame.style.setProperty('--r', `${R}px`);
  }
}
