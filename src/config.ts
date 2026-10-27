/** 畫質設定：網址加上 ?q=low 即為低畫質 */
export const LOW = new URLSearchParams(location.search).get('q') === 'low';

/** 程式生成貼圖的基準解析度（px） */
export const TEX = LOW ? 256 : 1024;

/** 陰影貼圖解析度 */
export const SHADOW_MAP = LOW ? 1024 : 2048;

/** 預設亮度（使用者測試後選定 0.8） */
export const DEFAULT_BRIGHTNESS = 0.8;
