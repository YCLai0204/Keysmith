import type { ItemDef } from '../core/types';
import { $ } from './dom';

const SLOTS = 6;

const ICONS: Record<ItemDef['icon'], string> = {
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
};

/** 畫面底部的背包欄：點一下選取道具，再點物件即可使用 */
export class InventoryBar {
  private readonly el = $('inventory');

  constructor(private readonly onSelect: (itemId: string) => void) {
    this.render([], null);
  }

  render(items: ItemDef[], selected: string | null) {
    const slots: HTMLElement[] = [];
    for (let i = 0; i < SLOTS; i++) {
      const item = items[i];
      const slot = document.createElement('button');
      slot.className = 'slot';
      if (item) {
        slot.innerHTML = ICONS[item.icon];
        slot.title = `${item.name}：${item.description}`;
        slot.classList.toggle('selected', item.id === selected);
        slot.onclick = () => this.onSelect(item.id);
      } else {
        slot.disabled = true;
      }
      slots.push(slot);
    }
    this.el.replaceChildren(...slots);
  }

  /** 新拿到的道具：圖示從 from（點的地方）劃一道弧線飛進第 index 格，格子亮一下 */
  flyIn(index: number, from: { x: number; y: number }) {
    const slot = this.el.children[index] as HTMLElement | undefined;
    if (!slot) return;
    const r = slot.getBoundingClientRect();
    const ghost = document.createElement('div');
    ghost.className = 'inv-fly';
    ghost.innerHTML = slot.innerHTML;
    Object.assign(ghost.style, { left: `${from.x - r.width / 2}px`, top: `${from.y - r.height / 2}px`, width: `${r.width}px`, height: `${r.height}px`, padding: getComputedStyle(slot).padding });
    document.body.append(ghost);
    slot.classList.add('incoming');
    const dx = r.left - (from.x - r.width / 2), dy = r.top - (from.y - r.height / 2);
    const land = () => {
      ghost.remove();
      slot.classList.remove('incoming');
      slot.classList.add('got');
    };
    const anim = ghost.animate([
      { transform: 'translate(0, 0) scale(1.4)', opacity: 0 },
      { transform: `translate(${dx * 0.35}px, ${dy * 0.35 - 90}px) scale(1.25)`, opacity: 1, offset: 0.35 },
      { transform: `translate(${dx}px, ${dy}px) scale(1)`, opacity: 1 },
    ], { duration: 650, easing: 'ease-in-out' });
    anim.onfinish = land;
    anim.oncancel = land;
  }
}
