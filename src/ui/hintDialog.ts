import { $, h } from './dom';
import { sound } from './sound';

/**
 * 提示視窗：一次看一個提示（作者寫的時候由模糊排到明確），看過的會留著，關掉再打開還在。
 * 打開時不會直接顯示，要按「看第 1 個提示」才出現，避免玩家不小心被劇透。
 */
export class HintDialog {
  private readonly el = $('hintDialog');
  private readonly list = this.el.querySelector<HTMLElement>('.hint-list')!;
  private readonly next = this.el.querySelector<HTMLButtonElement>('.hint-next')!;
  private readonly count = this.el.querySelector<HTMLElement>('.hint-count')!;

  constructor() {
    this.el.querySelector<HTMLButtonElement>('.hint-close')!.onclick = () => this.close();
    this.el.addEventListener('pointerdown', e => { if (e.target === this.el) this.close(); });
    addEventListener('keydown', e => { if (e.key === 'Escape' && this.isOpen) this.close(); });
  }

  get isOpen() { return this.el.classList.contains('show'); }

  /** hints = 這個房間的提示；shown = 已經看過幾個；onReveal 在多看一個時呼叫（記錄用） */
  open(hints: string[], shown: number, onReveal: () => void) {
    const render = () => {
      this.list.replaceChildren(...hints.slice(0, shown).map((text, i) => h('li', {}, h('b', {}, `提示 ${i + 1}`), h('span', {}, text))));
      if (!shown) this.list.append(h('li', { className: 'hint-empty' }, h('span', {}, '卡關了嗎？提示會一個一個出現，先從比較模糊的開始。')));
      this.count.textContent = `這個房間有 ${hints.length} 個提示，看過 ${shown} 個`;
      const done = shown >= hints.length;
      this.next.disabled = done;
      this.next.textContent = done ? '沒有更多提示了' : `看第 ${shown + 1} 個提示`;
    };
    this.next.onclick = () => {
      if (shown >= hints.length) return;
      shown++;
      onReveal();
      sound.paper();
      render();
      this.list.lastElementChild?.scrollIntoView({ block: 'nearest' });
    };
    render();
    this.el.classList.add('show');
  }

  close() { this.el.classList.remove('show'); }
}
