/**
 * 畫面很窄（手機直拿）時把鏡頭視野拉廣：
 * 一般鏡頭的視野是固定「上下」的角度，畫面越窄左右看到的就越少，房間兩側的東西會跑到畫面外。
 * 這裡讓左右至少看到 minWidthAt 長寬比時的範圍，但上下最多到 maxFov 度，避免變形太嚴重。
 */
export function fovFor(aspect: number, baseFov: number, minWidthAt: number, maxFov: number): number {
  if (aspect >= minWidthAt) return baseFov;
  const half = Math.atan(Math.tan((baseFov * Math.PI) / 360) * (minWidthAt / aspect));
  return Math.min(maxFov, (half * 360) / Math.PI);
}
