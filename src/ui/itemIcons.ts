import type { ItemDef } from '../core/types';

/**
 * 背包道具的圖示（SVG 文字）。背包欄和零件的 3D 模型都用這裡的圖（小東西的六種樣子和它們的 3D 模型同樣子）：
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
  // ---------- 小東西（objects/trinket.ts）的六種樣子 ----------
  // 懷錶：蓋子闔起來的金色錶殼、一圈細溝、上面是錶冠和掛環，掛著一小段錶鍊
  watch: `<svg viewBox="0 0 64 64" aria-hidden="true">
    <defs><radialGradient id="tkWatch" cx=".38" cy=".35" r=".75">
      <stop offset="0" stop-color="#fff0b8"/><stop offset=".45" stop-color="#d9b04a"/><stop offset="1" stop-color="#7d5b18"/>
    </radialGradient></defs>
    <path d="M32 9 C24 3 14 4 9 9" fill="none" stroke="#b8923c" stroke-width="2" stroke-dasharray="3 2" stroke-linecap="round"/>
    <circle cx="32" cy="9" r="4.5" fill="none" stroke="#c9a14f" stroke-width="2.6"/>
    <rect x="28.5" y="12" width="7" height="6" rx="1.5" fill="#c9a14f" stroke="#7d5b18" stroke-width="1"/>
    <circle cx="32" cy="38" r="21" fill="url(#tkWatch)" stroke="#7d5b18" stroke-width="2"/>
    <circle cx="32" cy="38" r="16.5" fill="none" stroke="#8a6a22" stroke-width="1.2" opacity=".7"/>
    <circle cx="32" cy="38" r="6.5" fill="none" stroke="#8a6a22" stroke-width="1.2" opacity=".7"/>
    <path d="M20 30 A14 14 0 0 1 30 23" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity=".7"/>
  </svg>`,
  // 硬幣：銅色圓片，邊上一圈凸起、中間一個圓
  coin: `<svg viewBox="0 0 64 64" aria-hidden="true">
    <defs><radialGradient id="tkCoin" cx=".38" cy=".35" r=".75">
      <stop offset="0" stop-color="#f6c99a"/><stop offset=".5" stop-color="#b07040"/><stop offset="1" stop-color="#5e3418"/>
    </radialGradient></defs>
    <ellipse cx="33" cy="35" rx="22" ry="21" fill="#5e3418"/>
    <circle cx="31" cy="32" r="22" fill="url(#tkCoin)" stroke="#5e3418" stroke-width="1.5"/>
    <circle cx="31" cy="32" r="17.5" fill="none" stroke="#7a4524" stroke-width="1.6" opacity=".8"/>
    <circle cx="31" cy="32" r="7.5" fill="#c7854f" stroke="#7a4524" stroke-width="1.4"/>
    <path d="M18 26 A14 14 0 0 1 26 18" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity=".6"/>
  </svg>`,
  // 卡片：藍色圓角磁卡，金色晶片、一條白色標籤
  card: `<svg viewBox="0 0 64 64" aria-hidden="true">
    <g transform="rotate(-14 32 32)">
      <rect x="6" y="15" width="52" height="34" rx="4" fill="#2d5f93" stroke="#173a5e" stroke-width="1.5"/>
      <rect x="6" y="15" width="52" height="7" rx="3" fill="#ffffff" opacity=".12"/>
      <rect x="12" y="25" width="10" height="8" rx="1.5" fill="#e3c06a" stroke="#8a6a22" stroke-width="1"/>
      <path d="M17 25 V33 M12 29 H22" stroke="#8a6a22" stroke-width=".8"/>
      <rect x="26" y="38" width="26" height="5" rx="1" fill="#f1ede3"/>
    </g>
  </svg>`,
  // 齒輪：黃銅，12 個齒，中間的軸孔和四個圓孔
  gear: `<svg viewBox="0 0 64 64" aria-hidden="true">
    <defs><linearGradient id="tkGear" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#fbe3a4"/><stop offset=".5" stop-color="#d4a857"/><stop offset="1" stop-color="#8a5d22"/>
    </linearGradient></defs>
    <path d="M32.0 12.5 L33.9 8.1 L37.6 8.7 L38.0 13.5 L41.8 15.1 L45.6 12.2 L48.5 14.6 L46.5 19.0 L48.9 22.2 L53.7 21.7 L55.0 25.2 L51.1 27.9 L51.5 32.0 L55.9 33.9 L55.3 37.6 L50.5 38.0 L48.9 41.8 L51.8 45.6 L49.4 48.5 L45.0 46.5 L41.8 48.9 L42.3 53.7 L38.8 55.0 L36.1 51.1 L32.0 51.5 L30.1 55.9 L26.4 55.3 L26.0 50.5 L22.3 48.9 L18.4 51.8 L15.5 49.4 L17.5 45.0 L15.1 41.8 L10.3 42.3 L9.0 38.8 L12.9 36.1 L12.5 32.0 L8.1 30.1 L8.7 26.4 L13.5 26.0 L15.1 22.2 L12.2 18.4 L14.6 15.5 L19.0 17.5 L22.2 15.1 L21.7 10.3 L25.2 9.0 L27.9 12.9 Z M36.2 32.0 A4.2 4.2 0 1 0 27.8 32.0 A4.2 4.2 0 1 0 36.2 32.0 Z M43.8 40.1 A3.7 3.7 0 1 0 36.4 40.1 A3.7 3.7 0 1 0 43.8 40.1 Z M27.6 40.1 A3.7 3.7 0 1 0 20.2 40.1 A3.7 3.7 0 1 0 27.6 40.1 Z M27.6 23.9 A3.7 3.7 0 1 0 20.2 23.9 A3.7 3.7 0 1 0 27.6 23.9 Z M43.8 23.9 A3.7 3.7 0 1 0 36.4 23.9 A3.7 3.7 0 1 0 43.8 23.9 Z" fill="url(#tkGear)" fill-rule="evenodd" stroke="#7a5418" stroke-width="1.2" stroke-linejoin="round"/>
  </svg>`,
  // 電池：黑色電池身、正極那頭一圈銅色和凸點
  battery: `<svg viewBox="0 0 64 64" aria-hidden="true">
    <g transform="rotate(-35 32 32)">
      <rect x="8" y="23" width="32" height="18" rx="3" fill="#1f1f22" stroke="#4a4a50" stroke-width="1.2"/>
      <rect x="38" y="23" width="16" height="18" rx="2" fill="#c8782e" stroke="#7a4524" stroke-width="1.2"/>
      <rect x="54" y="28" width="4" height="8" rx="1" fill="#c9ccd1" stroke="#8d9198" stroke-width="1"/>
      <rect x="8" y="25" width="46" height="3" rx="1.5" fill="#fff" opacity=".18"/>
      <path d="M44 32 H49 M46.5 29.5 V34.5" stroke="#fff6e8" stroke-width="1.6" stroke-linecap="round"/>
    </g>
  </svg>`,
  // 寶石：紅寶石，上面平的、下面收成尖的，畫出切面
  gem: `<svg viewBox="0 0 64 64" aria-hidden="true">
    <path d="M20 14 H44 L56 26 L32 56 L8 26 Z" fill="#c0162c" stroke="#6e0a18" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M20 14 L26 26 L32 14 L38 26 L44 14 M8 26 H56 M26 26 L32 56 L38 26" fill="none" stroke="#6e0a18" stroke-width="1.1" stroke-linejoin="round" opacity=".8"/>
    <path d="M20 14 L26 26 H8 Z" fill="#e8455a" opacity=".85"/>
    <path d="M26 26 L32 14 L38 26 Z" fill="#f06a7c" opacity=".7"/>
    <path d="M8 26 H26 L32 56 Z" fill="#a30f22" opacity=".6"/>
    <path d="M14 22 L19 17" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".75"/>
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
