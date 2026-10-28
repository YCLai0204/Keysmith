import * as THREE from 'three';

/** 手電筒的大小（公尺）：橫躺在地上，頭朝 +x */
export const FLASHLIGHT = { LENGTH: 0.21, HEAD_R: 0.032, BODY_R: 0.022 };

const rubber = new THREE.MeshStandardMaterial({ color: 0x23211f, roughness: 0.75 });
const chrome = new THREE.MeshStandardMaterial({ color: 0xc9ccd1, metalness: 1, roughness: 0.25 });
const lens = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0x6b5a2a, roughness: 0.1 });
const button = new THREE.MeshStandardMaterial({ color: 0xb33a2c, roughness: 0.5 });

/** 手電筒：黑色握把 + 金屬燈頭 + 鏡片 + 紅色開關；底部貼在地上（y = 0） */
export function buildFlashlight(): THREE.Group {
  const { LENGTH, HEAD_R, BODY_R } = FLASHLIGHT;
  const shape = new THREE.Group();
  const bodyLen = 0.15, neckLen = 0.02, headLen = LENGTH - bodyLen - neckLen;
  const along = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.rotation.z = -Math.PI / 2;           // 圓柱的軸從 y 轉到 x
    m.position.x = x;
    m.castShadow = true;
    shape.add(m);
    return m;
  };
  const x0 = -LENGTH / 2;
  along(new THREE.CylinderGeometry(BODY_R, BODY_R, bodyLen, 20), rubber, x0 + bodyLen / 2);
  along(new THREE.CylinderGeometry(HEAD_R * 0.92, BODY_R, neckLen, 20), chrome, x0 + bodyLen + neckLen / 2);
  along(new THREE.CylinderGeometry(HEAD_R, HEAD_R, headLen, 24), chrome, x0 + bodyLen + neckLen + headLen / 2);
  along(new THREE.CircleGeometry(HEAD_R * 0.82, 24), lens, LENGTH / 2 + 0.0005).rotation.set(0, Math.PI / 2, 0);
  // 握把上的防滑環
  for (const k of [0.25, 0.45, 0.65]) along(new THREE.TorusGeometry(BODY_R, 0.0025, 6, 20), rubber, x0 + bodyLen * k).rotation.set(0, Math.PI / 2, 0);
  const sw = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.008, 0.012), button);
  sw.position.set(x0 + bodyLen * 0.85, BODY_R + 0.002, 0);
  shape.add(sw);
  shape.position.y = HEAD_R;               // 燈頭最粗，讓它碰到地板
  const g = new THREE.Group();
  g.add(shape);
  return g;
}
