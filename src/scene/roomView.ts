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

/** 2.5D 房間視角：固定鏡頭，隨滑鼠微幅平移產生視差景深 */
export class RoomView {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;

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

  /** 手機直拿時視野拉廣，房間左右兩側的東西才看得到 */
  setAspect(aspect: number) {
    this.camera.aspect = aspect;
    this.camera.fov = fovFor(aspect, 55, 1.3, 90);
    this.camera.updateProjectionMatrix();
  }

  /** 視差只平移鏡頭、不轉向，畫面裡的垂直線永遠保持垂直 */
  private applyCamera() {
    this.camera.position.set(CAM.x + this.parallax.x * 0.18, CAM.y + this.parallax.y * 0.08, CAM.z);
    this.camera.rotation.set(0, 0, 0);
  }
}
