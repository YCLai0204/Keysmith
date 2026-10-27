import * as THREE from 'three';

/** 2.5D 房間視角：固定鏡頭，隨滑鼠微幅移動產生視差景深 */
export class RoomView {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;

  private readonly camBase = new THREE.Vector3(0, 1.55, 2.8);
  private readonly camTarget = new THREE.Vector3(0.2, 0.8, -1.5);
  private readonly parallax = new THREE.Vector2();

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(55, aspect, 0.05, 50);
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

  setAspect(aspect: number) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  private applyCamera() {
    this.camera.position.set(
      this.camBase.x + this.parallax.x * 0.18,
      this.camBase.y + this.parallax.y * 0.08,
      this.camBase.z,
    );
    this.camera.lookAt(this.camTarget);
  }
}
