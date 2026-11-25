import * as THREE from 'three';

/**
 * 時鐘的指針：掛鐘（Poly Haven 的模型，原本大約指著 10:09）、座鐘（原本指著 3:00）、落地鐘（原本大約 10:37）、程式畫的時鐘（12:00）。
 * 每種的時針、分針零件名稱，以及模型原本指的方向（從 12 點順時針轉了幾度，量指針尖端算的，.tmp/e2e/secondhand.mjs）。
 * 指針都繞鐘面中心（z 軸）轉。掛鐘的秒針固定指著 12（原本停在 5 和 6 中間，玩家會以為那也是線索）。
 */
const HANDS: { hour: string; minute: string; second?: string; base: { hour: number; minute: number; second?: number } }[] = [
  { hour: 'wall_clock_hours_hand', minute: 'wall_clock_minute_hand', second: 'wall_clock_second_hand', base: { hour: 302.71, minute: 57, second: 170.53 } },
  { hour: 'mantel_clock_hour_hand', minute: 'mantel_clock_minute_hand', base: { hour: 90, minute: 0 } },
  { hour: 'vintage_grandfather_clock_01_HourHand', minute: 'vintage_grandfather_clock_01_MinuteHand', base: { hour: 312.7, minute: 222.7 } },
  { hour: 'clock_hour_hand', minute: 'clock_minute_hand', base: { hour: 0, minute: 0 } },
];

/** 把時鐘的指針轉到 time（HH:MM）；找到指針回傳 true（畫面要重畫） */
export function setClockHands(root: THREE.Object3D, time: string): boolean {
  const [hh, mm] = time.split(':').map(Number);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return false;
  const deg = THREE.MathUtils.degToRad;
  let found = false;
  for (const h of HANDS) {
    const hour = root.getObjectByName(h.hour), minute = root.getObjectByName(h.minute);
    // 順時針 = 負的角度
    if (hour) { hour.rotation.z = -deg(((hh % 12) + mm / 60) / 12 * 360 - h.base.hour); found = true; }
    if (minute) { minute.rotation.z = -deg(mm / 60 * 360 - h.base.minute); found = true; }
    const second = h.second && root.getObjectByName(h.second);
    if (second) second.rotation.z = deg(h.base.second ?? 0);
  }
  return found;
}
