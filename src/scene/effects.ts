import * as THREE from 'three';
import { LOW } from '../config';

/**
 * 播放器的小特效：打開東西時冒出的光點、點火的火花、撿東西時散開的光、鎖住時物件晃一下。
 * 全部都是短短一下（1 秒內）就結束，播完不再重畫，靜止時畫面更新維持 0 次/秒。
 */

/** sparkle = 打開箱子、門、暗格；spark = 點火；pickup = 撿東西 */
export type BurstKind = 'sparkle' | 'spark' | 'pickup';

interface BurstStyle {
  count: number;
  color: number;
  /** 光點大小（公尺） */
  size: number;
  /** 多久消失（毫秒） */
  life: number;
  /** 往外飛的速度、往上飄的速度（公尺 / 秒） */
  speed: number;
  rise: number;
  /** 往下掉的加速度（負的 = 越飄越快） */
  gravity: number;
}

const STYLES: Record<BurstKind, BurstStyle> = {
  sparkle: { count: 40, color: 0xffe2a0, size: 0.14, life: 1100, speed: 0.45, rise: 0.5, gravity: 0.2 },
  spark: { count: 30, color: 0xffa64a, size: 0.08, life: 750, speed: 0.25, rise: 0.7, gravity: 1.2 },
  pickup: { count: 30, color: 0xfff4d0, size: 0.1, life: 800, speed: 0.8, rise: 0.2, gravity: -0.2 },
};

/** 鎖住時晃多久（毫秒）、晃多大（弧度） */
const SHAKE_MS = 420, SHAKE_ANGLE = 0.06;

interface Burst {
  points: THREE.Points;
  /** 每個光點的起點、速度 */
  start: Float32Array;
  velocity: Float32Array;
  born: number;
  style: BurstStyle;
}

interface Shake {
  at: number;
  base: THREE.Quaternion;
}

const FRONT = new THREE.Vector3(0, 0, 1);
const tmpQ = new THREE.Quaternion();

export class Effects {
  private readonly bursts: Burst[] = [];
  private readonly shakes = new Map<THREE.Object3D, Shake>();

  /** 在物件的位置冒出一團光點（加在物件所在的場景裡，房間或 3D 檢視都可以） */
  burst(node: THREE.Object3D, kind: BurstKind) {
    let scene: THREE.Object3D = node;
    while (scene.parent) scene = scene.parent;
    // 物件本身的範圍（不算底下的接觸陰影）
    const box = new THREE.Box3();
    node.updateWorldMatrix(true, true);
    node.traverse(m => { if ((m as THREE.Mesh).isMesh && !m.userData.contactShadow) box.expandByObject(m, false); });
    if (box.isEmpty()) return;
    const style = STYLES[kind];
    const count = LOW ? Math.ceil(style.count / 2) : style.count;
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const pos = new Float32Array(count * 3);
    const velocity = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random());
      const dx = Math.cos(a), dz = Math.sin(a);
      // 開箱的光點從物件上半部冒出來；火花從頂端（火焰的位置，燭台有好幾支就左右散開）噴出；撿東西從中心散開成一圈
      if (kind === 'sparkle') pos.set([center.x + dx * r * size.x * 0.45, box.min.y + size.y * (0.5 + Math.random() * 0.5), center.z + dz * r * size.z * 0.45], i * 3);
      else if (kind === 'spark') pos.set([center.x + (Math.random() - 0.5) * size.x * 0.9, box.max.y, center.z], i * 3);
      else pos.set([center.x, center.y, center.z], i * 3);
      const speed = style.speed * (0.4 + Math.random() * 0.6);
      velocity.set([dx * speed, style.rise * (0.5 + Math.random()), dz * speed], i * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const material = new THREE.PointsMaterial({
      map: glowTexture(), color: style.color, size: style.size, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.renderOrder = 10;
    scene.add(points);
    this.bursts.push({ points, start: pos.slice(), velocity, born: performance.now(), style });
  }

  /** 物件左右晃一下（例如鎖住了、道具用錯地方） */
  shake(node: THREE.Object3D) {
    const old = this.shakes.get(node);
    this.shakes.set(node, { at: performance.now(), base: old?.base ?? node.quaternion.clone() });
  }

  /** 每一幀推進特效；moved = 有物件在晃（陰影要更新），render = 畫面要重畫 */
  update(now: number): { render: boolean; moved: boolean } {
    let render = false, moved = false;
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      const t = (now - b.born) / b.style.life;
      if (t >= 1) {
        b.points.removeFromParent();
        b.points.geometry.dispose();
        (b.points.material as THREE.Material).dispose();
        this.bursts.splice(i, 1);
        render = true;
        continue;
      }
      const age = Math.max(0, now - b.born) / 1000;
      const attr = b.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      const { start } = b;
      for (let k = 0; k < attr.count; k++) {
        // 越飛越慢（像有空氣阻力），再加上往下掉 / 往上飄
        const drag = 1 - Math.exp(-age * 2.5);
        attr.setXYZ(k,
          start[k * 3] + b.velocity[k * 3] * drag / 2.5,
          start[k * 3 + 1] + b.velocity[k * 3 + 1] * drag / 2.5 - 0.5 * b.style.gravity * age * age,
          start[k * 3 + 2] + b.velocity[k * 3 + 2] * drag / 2.5);
      }
      attr.needsUpdate = true;
      const m = b.points.material as THREE.PointsMaterial;
      m.opacity = 1 - t * t;
      m.size = b.style.size * (1 - 0.5 * t);
      render = true;
    }
    for (const [node, s] of this.shakes) {
      const t = (now - s.at) / SHAKE_MS;
      if (t >= 1) {
        node.quaternion.copy(s.base);
        this.shakes.delete(node);
      } else {
        // 晃動越來越小；繞物件的前後軸轉（箱子左右搖，牆上的東西在牆面上轉）
        const angle = SHAKE_ANGLE * Math.sin(Math.max(0, t) * Math.PI * 6) * (1 - t);
        node.quaternion.copy(s.base).multiply(tmpQ.setFromAxisAngle(FRONT, angle));
      }
      render = moved = true;
    }
    return { render, moved };
  }
}

let glow: THREE.Texture | null = null;

/** 光點的樣子：中間亮、往外淡出，加上一點十字星芒（只畫一次，大家共用） */
function glowTexture(): THREE.Texture {
  if (glow) return glow;
  const S = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const g = canvas.getContext('2d')!;
  const radial = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  radial.addColorStop(0, 'rgba(255,255,255,1)');
  radial.addColorStop(0.2, 'rgba(255,255,255,0.8)');
  radial.addColorStop(0.5, 'rgba(255,255,255,0.15)');
  radial.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = radial;
  g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = 'lighter';
  for (const [w, h] of [[S, 3], [3, S]]) {
    const line = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    line.addColorStop(0, 'rgba(255,255,255,0.7)');
    line.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = line;
    g.fillRect((S - w) / 2, (S - h) / 2, w, h);
  }
  glow = new THREE.CanvasTexture(canvas);
  glow.colorSpace = THREE.SRGBColorSpace;
  return glow;
}
