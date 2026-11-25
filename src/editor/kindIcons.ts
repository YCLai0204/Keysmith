import type { ObjectKind } from '../core/types';
import { h } from '../ui/dom';

/**
 * 物件的圖示：每種物件真正的 3D 模型拍成的小照片（src/assets/icons/<種類>.webp），
 * 圖示看起來就是放進房間的那個東西（以前用相關的表情符號，例如吧台椅用酒杯，容易看錯）。
 * 新增物件種類或改了模型的樣子後，用 .tmp/e2e/makeicons.mjs 重新拍。只有編輯器用，不會放進匯出的遊戲檔。
 */
const URLS = import.meta.glob<string>('../assets/icons/*.webp', { eager: true, query: '?url', import: 'default' });

export function kindIconUrl(kind: ObjectKind): string | undefined {
  return URLS[`../assets/icons/${kind}.webp`];
}

/** 物件的圖示（img）；className 決定大小 */
export function kindIcon(kind: ObjectKind, className = 'kind-icon'): HTMLElement {
  const src = kindIconUrl(kind);
  return src
    ? h('img', { className, src, alt: '', draggable: false, decoding: 'async' })
    : h('span', { className });
}
