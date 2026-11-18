import type { ItemDef } from '../core/types';
import { $ } from './dom';
import { itemIcon } from './itemIcons';

const SLOTS = 6;

/** 畫面底部的背包欄：點一下選取道具，再點物件即可使用 */
export class InventoryBar {
  private readonly el = $('inventory');

  /**
   * onSelect：點了某個道具；emblemOf：零件組合後會變成什麼（畫在拼圖中間的圓窗裡，見 core/items.ts 的 partEmblem）
   */
  constructor(
    private readonly onSelect: (itemId: string) => void,
    private readonly emblemOf: (itemId: string) => ItemDef['icon'] | undefined = () => undefined,
  ) {
    this.render([], null);
  }

  render(items: ItemDef[], selected: string | null) {
    const slots: HTMLElement[] = [];
    for (let i = 0; i < SLOTS; i++) {
      const item = items[i];
      const slot = document.createElement('button');
      slot.className = 'slot';
      if (item) {
        slot.innerHTML = itemIcon(item.icon, item.icon === 'part' ? this.emblemOf(item.id) : undefined);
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
