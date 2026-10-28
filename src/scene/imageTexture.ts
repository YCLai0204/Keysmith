import * as THREE from 'three';

/**
 * 使用者上傳的圖片（存成 data URL）轉成貼圖。圖片要等一下才會載入完成，
 * 但畫面平常不重畫（省電），所以載入完成時通知編輯器 / 播放器重畫一次。
 */
const listeners = new Set<() => void>();

export function onImageLoaded(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function loadImageTexture(url: string): THREE.Texture {
  const tex = new THREE.TextureLoader().load(url, () => { for (const fn of listeners) fn(); });
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
