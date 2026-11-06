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

/** 貼圖晚一點才準備好（圖片載入完成、手寫字體下載完重畫）時呼叫，讓畫面重畫一次 */
export function notifyTextureChanged() {
  for (const fn of listeners) fn();
}

export function loadImageTexture(url: string): THREE.Texture {
  const tex = new THREE.TextureLoader().load(url, notifyTextureChanged);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
