/**
 * 畫質設定：網址 ?q=low / ?q=high 優先；沒有的話看匯出遊戲檔時選的預設畫質
 * （寫在 <meta name="keysmith-quality">），都沒有就是原畫質。
 */
const urlQuality = new URLSearchParams(location.search).get('q');
const fileQuality = document.querySelector<HTMLMetaElement>('meta[name="keysmith-quality"]')?.content;
export const LOW = (urlQuality ?? fileQuality) === 'low';

/** 程式生成貼圖的基準解析度（px） */
export const TEX = LOW ? 256 : 1024;

/** 陰影貼圖解析度 */
export const SHADOW_MAP = LOW ? 1024 : 2048;

/** 預設亮度（使用者測試後選定 0.8） */
export const DEFAULT_BRIGHTNESS = 0.8;
