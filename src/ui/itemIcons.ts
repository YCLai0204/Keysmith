import type { ItemDef } from '../core/types';

/**
 * 背包道具的圖示（SVG 文字）。背包欄和零件的 3D 模型都用這裡的圖：
 * 零件是一片黃銅拼圖，有組合的話中間的圓窗畫著組合後會變成的東西（見 partIcon、emblemBadge）。
 * 這裡只有文字，不碰 DOM，物件的 3D 模型也可以用。
 */

/** 黃銅的漸層（每個用到的圖示都要有一份：背包裡沒有鑰匙時，別的圖示也找得到） */
const BRASS = `<defs><linearGradient id="brassGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fbe3a4"/><stop offset=".5" stop-color="#d4a857"/><stop offset="1" stop-color="#8a5d22"/>
    </linearGradient></defs>`;

const ICONS: Record<Exclude<ItemDef['icon'], 'part'>, string> = {
  key: `<svg viewBox="0 0 64 64" aria-hidden="true">
    <defs><linearGradient id="brassGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fbe3a4"/><stop offset=".5" stop-color="#d4a857"/><stop offset="1" stop-color="#8a5d22"/>
    </linearGradient></defs>
    <g transform="rotate(-35 32 32)" fill="none" stroke="url(#brassGrad)" stroke-linecap="round">
      <circle cx="17" cy="32" r="10" stroke-width="6"/>
      <path d="M27 32h30M49 32v9M56 32v7" stroke-width="6"/>
    </g>
  </svg>`,
  flashlight: `<svg viewBox="0 0 64 64" aria-hidden="true">
    <g transform="rotate(-35 32 32)">
      <rect x="8" y="25" width="30" height="14" rx="3" fill="#2b2826" stroke="#55504a" stroke-width="1.5"/>
      <path d="M38 25 L46 21 H54 V43 H46 L38 39 Z" fill="#c9ccd1" stroke="#8d9198" stroke-width="1.5"/>
      <rect x="54" y="21" width="3" height="22" rx="1" fill="#fff3c4"/>
      <rect x="26" y="22" width="6" height="4" rx="1" fill="#c0392b"/>
    </g>
  </svg>`,
  // 和打火機模型（Poly Haven 的復古打火機）同樣子：金屬外殼、黑色面板加三角形花紋、蓋子往左上打開
  lighter: `<svg viewBox="6 4 54 54" aria-hidden="true">
    <defs><linearGradient id="chromeGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#8d9198"/><stop offset=".35" stop-color="#eef0f3"/><stop offset="1" stop-color="#7a7f86"/>
    </linearGradient></defs>
    <g transform="translate(29 30) rotate(-138)"><rect x="0" y="0" width="22" height="11" rx="2" fill="url(#chromeGrad)" stroke="#6f747b" stroke-width="1.5"/><rect x="2.5" y="2.5" width="17" height="6" rx="1" fill="#5a3a2c" opacity=".55"/></g>
    <rect x="33" y="15" width="15" height="15" rx="1" fill="url(#chromeGrad)" stroke="#6f747b" stroke-width="1.2"/>
    <circle cx="37" cy="20" r="1.6" fill="#3a3836"/><circle cx="43" cy="20" r="1.6" fill="#3a3836"/><circle cx="40" cy="25" r="1.6" fill="#3a3836"/>
    <circle cx="51" cy="20" r="4" fill="#b8bcc2" stroke="#6f747b" stroke-width="1.2"/>
    <rect x="30" y="30" width="24" height="28" rx="2.5" fill="url(#chromeGrad)" stroke="#6f747b" stroke-width="1.5"/>
    <rect x="33" y="33" width="18" height="22" rx="1" fill="#1e1c1a"/>
    <path d="M37 50 L42 38 L47 49 Z" fill="none" stroke="#9ea3aa" stroke-width="1.3" stroke-linejoin="round"/>
    <circle cx="37" cy="50" r="1.6" fill="#1e1c1a" stroke="#9ea3aa" stroke-width="1"/><circle cx="47" cy="49" r="1.6" fill="#1e1c1a" stroke="#9ea3aa" stroke-width="1"/>
  </svg>`,
  // 和放大鏡模型同樣子：黃銅鏡框、淺藍的玻璃（左上一道反光）、深色木頭握把
  magnifier: `<svg viewBox="0 0 64 64" aria-hidden="true">
    <defs><linearGradient id="magBrass" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#fbe3a4"/><stop offset=".5" stop-color="#d4a857"/><stop offset="1" stop-color="#8a5d22"/>
    </linearGradient><radialGradient id="magGlass" cx=".4" cy=".35" r=".7">
      <stop offset="0" stop-color="#eaf6ff" stop-opacity=".9"/><stop offset="1" stop-color="#8fb3c9" stop-opacity=".55"/>
    </radialGradient></defs>
    <path d="M37 37 L55 55" stroke="#3b2417" stroke-width="8" stroke-linecap="round"/>
    <path d="M37 37 L42 42" stroke="url(#magBrass)" stroke-width="7" stroke-linecap="round"/>
    <circle cx="26" cy="26" r="17" fill="url(#magGlass)" stroke="url(#magBrass)" stroke-width="5"/>
    <path d="M16 22 A11 11 0 0 1 24 14" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".85"/>
  </svg>`,
};

/** 拼圖片的輪廓（64 × 64 的格子裡：右邊、上面凸出去，左邊、下面凹進來，和 objects/part.ts 的模型同樣子） */
const PIECE = 'M12 22 H24 A6 6 0 1 1 30 22 H42 V34 A6 6 0 1 1 42 40 V52 H30 A6 6 0 1 0 24 52 H12 V40 A6 6 0 1 0 12 34 Z';

/** 圓窗：深綠色的圓底 + 黃銅邊，裡面是組合後的道具圖示（64 × 64 的格子，圓心在正中間） */
export function emblemBadge(emblem: Exclude<ItemDef['icon'], 'part'>): string {
  const icon = ICONS[emblem].replace('<svg ', '<svg x="5" y="5" width="54" height="54" ');
  return `<circle cx="32" cy="32" r="30" fill="#24423f" stroke="#c9a14f" stroke-width="3"/>${icon}`;
}

/** 零件的圖示：一片黃銅拼圖；emblem = 組合後會變成的東西（畫在中間的圓窗裡），沒有就是空白的拼圖 */
export function partIcon(emblem?: ItemDef['icon']): string {
  const badge = emblem && emblem !== 'part'
    ? `<svg x="12.5" y="22.5" width="29" height="29" viewBox="0 0 64 64">${emblemBadge(emblem)}</svg>`
    : `<path d="M15 25 H22" stroke="#fff6d8" stroke-width="2" stroke-linecap="round" opacity=".7"/>`;
  // 拼圖的範圍大約是 x 12~53、y 11~52，畫面只框住拼圖（比別的圖示放大一點，圓窗裡的圖才看得清楚）
  return `<svg viewBox="8 7 49 49" aria-hidden="true">${BRASS}
    <g transform="rotate(-12 32 32)">
      <path d="${PIECE}" fill="url(#brassGrad)" stroke="#8a5d22" stroke-width="1.5" stroke-linejoin="round"/>
      ${badge}
    </g>
  </svg>`;
}

/** 道具的圖示；零件要另外給組合後的樣子 */
export const itemIcon = (icon: ItemDef['icon'], emblem?: ItemDef['icon']): string =>
  icon === 'part' ? partIcon(emblem) : ICONS[icon];
