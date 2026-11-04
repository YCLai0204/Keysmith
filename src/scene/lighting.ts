import type * as THREE from 'three';
import type { TimeKey } from '../core/types';
import { CANDLE_POWER } from '../objects/candle';
import type { Room } from './room';

interface TimePreset {
  sky: [top: string, bottom: string];
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemi: number;
  lamp: number;
  ceil: number;
  exposure: number;
}

export const TIMES: Record<TimeKey, TimePreset> = {
  day: {
    sky: ['#6fa3d8', '#cfe3f2'], sunColor: 0xfff2dd, sunIntensity: 6, sunPos: [-2.6, 4.6, -7],
    hemi: 2.6, lamp: 0, ceil: 0, exposure: 1.3,
  },
  dusk: {
    sky: ['#3b2d5c', '#f39a5b'], sunColor: 0xff9a52, sunIntensity: 4.5, sunPos: [-3.5, 2.6, -7],
    hemi: 1.4, lamp: 7, ceil: 10, exposure: 1.35,
  },
  night: {
    sky: ['#05070f', '#1b2440'], sunColor: 0x8fa8ff, sunIntensity: 0.6, sunPos: [-2, 5, -7],
    hemi: 0.5, lamp: 10, ceil: 17, exposure: 1.4,
  },
};

/** 停電時房間裡的燈剩下幾成（留一點點，才看得出房間的輪廓） */
export const DARK = 0.1;

/** 一個房間最多幾盞燭台的燈會亮（其他的只有火焰發光），太多盞燈內顯會變慢 */
export const MAX_CANDLE_LIGHTS = 4;

/** 套用時間設定，回傳該時段的基準曝光值；房間裡的物件（檯燈）有增減時要重新呼叫；dark = 停電 */
export function applyTime(room: Room, key: TimeKey, dark = false): number {
  const base = TIMES[key];
  const t = dark ? { ...base, sunIntensity: base.sunIntensity * DARK, hemi: base.hemi * DARK, lamp: 0, ceil: 0 } : base;

  const g = room.skyCanvas.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, room.skyCanvas.height);
  grad.addColorStop(0, t.sky[0]);
  grad.addColorStop(1, t.sky[1]);
  g.fillStyle = grad;
  g.fillRect(0, 0, room.skyCanvas.width, room.skyCanvas.height);
  room.skyTexture.needsUpdate = true;

  room.sun.color.setHex(t.sunColor);
  room.sun.intensity = t.sunIntensity;
  room.sun.position.set(...t.sunPos);
  room.hemi.intensity = t.hemi;
  // 檯燈是可移動的物件，可能有好幾盞：找出房間裡所有標記為 lamp 的燈泡與燈罩。
  // 燭台的火是真的火，停電也照樣亮；超過上限的燭台把燈藏起來（藏起來的燈不算進畫面的計算）；
  // 還沒被玩家點著的燭台，燈先留著但亮度 0
  let candles = 0;
  room.root.traverse(n => {
    if (n.userData.lamp === 'light') (n as THREE.PointLight).intensity = t.lamp;
    if (n.userData.lamp === 'shade') ((n as THREE.Mesh).material as THREE.MeshStandardMaterial).emissiveIntensity = t.lamp ? 0.8 : 0;
    if (n.userData.candle === 'light') {
      n.visible = candles++ < MAX_CANDLE_LIGHTS;
      (n as THREE.PointLight).intensity = n.userData.lit === false ? 0 : CANDLE_POWER;
    }
  });
  room.ceilLight.intensity = t.ceil;
  room.ceilFixture.emissiveIntensity = t.ceil ? 1.2 : 0;

  return t.exposure;
}
