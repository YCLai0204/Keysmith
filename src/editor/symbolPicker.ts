import { h } from '../ui/dom';
import { toast } from '../ui/overlays';

/** 常用在謎題裡的特殊符號，依種類分組 */
export const SYMBOL_GROUPS: { name: string; chars: string }[] = [
  { name: '箭頭', chars: '←↑→↓↖↗↘↙↔↕⇐⇑⇒⇓↺↻' },
  { name: '圖形', chars: '★☆●○◆◇■□▲△▼▽♥♡♠♣♦♧✚✕☾☀✿❀◎◉' },
  { name: '圈圈數字', chars: '①②③④⑤⑥⑦⑧⑨⑩⑪⑫❶❷❸❹❺❻❼❽❾❿' },
  { name: '羅馬數字', chars: 'ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ' },
  { name: '中文數字', chars: '〇一二三四五六七八九十壹貳參肆伍陸柒捌玖拾佰仟' },
  { name: '天干地支', chars: '甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥' },
  { name: '注音', chars: 'ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙㄧㄨㄩㄚㄛㄜㄝㄞㄟㄠㄡㄢㄣㄤㄥㄦˊˇˋ˙' },
  { name: '希臘字母', chars: 'αβγδεζηθλμπσφψωΔΣΦΨΩ' },
  { name: '星座', chars: '♈♉♊♋♌♍♎♏♐♑♒♓' },
  { name: '數學', chars: '＋－×÷＝≠≈±√∞∑∫°％‰∴∵' },
  { name: '其他', chars: '♪♫♩♬☎✉⚑☂☯✓✗※§¶†‡№' },
];

type TextField = HTMLInputElement | HTMLTextAreaElement;
const isTextField = (el: EventTarget | null): el is TextField =>
  el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && el.type === 'text');

/**
 * 特殊符號小工具：點符號就插進「最後點過的文字欄位」（例如線索文字），
 * 沒有點過欄位（或那個欄位已經不在畫面上）時改成複製，讓使用者自己貼上。
 */
export class SymbolPicker {
  readonly panel = h('div', { className: 'ed-symbols' });
  private field: TextField | null = null;
  private readonly target = h('small', { className: 'ed-symbols-target' });

  constructor(root: HTMLElement) {
    root.addEventListener('focusin', e => {
      if (isTextField(e.target) && !this.panel.contains(e.target)) { this.field = e.target; this.showTarget(); }
    });
    this.panel.append(
      h('div', { className: 'ed-symbols-head' },
        h('h4', {}, '特殊符號'),
        h('button', { className: 'ghost small', textContent: '✕', title: '關閉', onclick: () => this.toggle(false) })),
      h('small', { className: 'help' }, '先點一下要輸入的文字欄位（例如線索文字），再點符號就會插進去；沒有選欄位時會複製起來，可以用 Ctrl+V 貼上。'),
      this.target,
      ...SYMBOL_GROUPS.flatMap(g => [
        h('h5', { className: 'ed-group' }, g.name),
        h('div', { className: 'ed-symbol-grid' }, ...[...g.chars].map(ch => {
          const b = h('button', { className: 'ed-symbol', textContent: ch, title: ch, onclick: () => this.use(ch) });
          // 按下去時不要讓文字欄位失去焦點，游標位置才會留著
          b.addEventListener('pointerdown', e => e.preventDefault());
          return b;
        })),
      ]),
    );
  }

  get isOpen() {
    return this.panel.classList.contains('open');
  }

  toggle(open = !this.isOpen) {
    this.panel.classList.toggle('open', open);
    if (open) this.showTarget();
  }

  /** 目前會插進哪一欄（用欄位上方的標題說明） */
  private showTarget() {
    const f = this.liveField();
    const label = f?.closest('.ed-field')?.querySelector('label')?.textContent;
    this.target.textContent = f ? `👉 會插入到：${label ? `「${label}」` : '剛才點的'}欄位` : '👉 還沒選欄位：點符號會複製起來';
  }

  private liveField(): TextField | null {
    return this.field && this.field.isConnected && !this.field.disabled ? this.field : null;
  }

  private use(ch: string) {
    const f = this.liveField();
    if (!f) {
      void navigator.clipboard?.writeText(ch).then(() => toast(`已複製「${ch}」，到要用的地方按 Ctrl+V 貼上`), () => toast(`複製失敗，請手動選取「${ch}」`));
      this.showTarget();
      return;
    }
    const start = f.selectionStart ?? f.value.length, end = f.selectionEnd ?? start;
    if (f.maxLength > 0 && [...f.value].length - (end - start) + 1 > f.maxLength) {
      toast(`這一欄最多 ${f.maxLength} 個字`);
      return;
    }
    f.focus();
    f.setRangeText(ch, start, end, 'end');
    // 讓欄位自己的「打字時存檔」照常運作
    f.dispatchEvent(new Event('input', { bubbles: true }));
  }
}
