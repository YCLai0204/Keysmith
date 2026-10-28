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
}
