import * as THREE from 'three';
import { fovFor } from './fov';

/** 鏡頭位置（站在房間前方、眼睛高度） */
const CAM = new THREE.Vector3(0, 1.55, 2.8);
/**
 * 畫面往下移多少（佔半個畫面高度的比例）。
 * 鏡頭本身保持水平、正對後牆，只把取景往下移來多看到地板，
 * 這樣牆角、門框這些垂直線才會是直的（不會像往下拍那樣上寬下窄、整個歪掉）。
 * 0.34 ≈ 以前往下看約 10° 的取景範圍。
 */
const LENS_SHIFT = 0.34;
/** 鏡頭原本的上下視角（度） */
const BASE_FOV = 55;
/** 畫面比這個窄時（手機直拿、很窄的視窗）把視野拉廣；還是看不到的兩側可以左右拖曳過去 */
const NARROW = 1.3;
/**
 * 拖曳平移最遠看到和寬螢幕（16:9）一樣的範圍。只是平移取景框、鏡頭不轉，所以牆角的直線還是直的。
 * 畫面不窄（電腦視窗、手機橫拿）時不能平移：後牆幾乎整面都看得到，可以平移的距離很小，提示反而多餘。
 */
const PAN_SPAN = 16 / 9;

/** 2.5D 房間視角：固定鏡頭，隨滑鼠微幅平移產生視差景深 */
export class RoomView {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  /** 取景框往右平移多少（以「離鏡頭 1 公尺遠的地方往右幾公尺」計） */
  private pan = 0;

  private readonly parallax = new THREE.Vector2();

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(55, aspect, 0.05, 50);
    // 用 view offset 做「鏡頭平移」：取景框往下移，不需要把鏡頭轉向下
    this.camera.setViewOffset(1, 1, 0, LENS_SHIFT / 2, 1, 1);
    this.setAspect(aspect);              // setViewOffset 會把長寬比改成 1:1，要設回來
    this.applyCamera();
  }

  /** pointer 為 -1~1 的滑鼠位置；回傳鏡頭這一幀是否有移動 */
  update(pointer: THREE.Vector2): boolean {
    const dx = (pointer.x - this.parallax.x) * 0.1, dy = (pointer.y - this.parallax.y) * 0.1;
    if (Math.abs(dx) + Math.abs(dy) < 2e-4) return false;
    this.parallax.x += dx;
    this.parallax.y += dy;
    this.applyCamera();
    return true;
  }

  /** 手機直拿時視野拉廣（最多 90 度，再廣會變形），還是看不到的兩側用手指左右拖曳平移過去 */
  setAspect(aspect: number) {
    this.camera.aspect = aspect;
    this.camera.fov = fovFor(aspect, BASE_FOV, NARROW, 90);
    this.applyPan();
  }

  /** 畫面左右各還能平移多少（0 = 整個房間都看得到，不用平移） */
  get panRange(): number {
    if (this.camera.aspect >= NARROW) return 0;
    const want = Math.tan((BASE_FOV * Math.PI) / 360) * PAN_SPAN;
    return Math.max(0, want - this.halfWidth);
  }

  /** 手指往右拖曳 dx 個像素（畫面寬 screenW）：畫面跟著手指走；回傳畫面有沒有動 */
  panBy(dx: number, screenW: number): boolean {
    return this.setPan(this.pan - (dx / screenW) * 2 * this.halfWidth);
  }

  /** 平移回正中間等等；回傳畫面有沒有動 */
  setPan(v: number): boolean {
    const r = this.panRange, next = Math.max(-r, Math.min(r, v));
    if (Math.abs(next - this.pan) < 1e-6) return false;
    this.pan = next;
    this.applyPan();
    return true;
  }

  /** 畫面左右邊緣離正前方的距離（同樣以離鏡頭 1 公尺計） */
  private get halfWidth(): number {
    return Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect;
  }

  /** 用 view offset 平移取景框（和往下移的做法一樣）；畫面變寬時平移量跟著縮回範圍內 */
  private applyPan() {
    const r = this.panRange;
    this.pan = Math.max(-r, Math.min(r, this.pan));
    this.camera.view!.offsetX = this.pan / (2 * this.halfWidth);
    this.camera.updateProjectionMatrix();
  }

  /** 視差只平移鏡頭、不轉向，畫面裡的垂直線永遠保持垂直 */
  private applyCamera() {
    this.camera.position.set(CAM.x + this.parallax.x * 0.18, CAM.y + this.parallax.y * 0.08, CAM.z);
    this.camera.rotation.set(0, 0, 0);
  }
}
