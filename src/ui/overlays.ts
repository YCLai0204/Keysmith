import { $ } from './dom';

let toastTimer = 0;

/** 畫面上方短暫顯示的訊息 */
export function toast(text: string) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove('show'), 2800);
}

/** 點到可以互動的東西時，在點的地方擴散一圈光環 */
export function tapRing(x: number, y: number) {
  const el = document.createElement('div');
  el.className = 'tap-ring';
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.addEventListener('animationend', () => el.remove());
  document.body.append(el);
}

/**
 * 手寫紙條拿起來看：放大的便條紙，點一下或按 Esc 放回去。
 * pin = 這張紙條收在「紙條」裡：下面多一個「貼在畫面上 / 從畫面上拿下來」的按鈕
 */
export function showPaper(text: string, pin?: { pinned: boolean; onToggle: () => void }, photo?: string) {
  const el = $('paperView');
  el.querySelector('p')!.textContent = text;
  const img = el.querySelector<HTMLImageElement>('.paper-photo')!;
  img.hidden = !photo;
  if (photo) img.src = photo; else img.removeAttribute('src');
  el.classList.toggle('photo', !!photo);
  const btn = el.querySelector<HTMLButtonElement>('.paper-pin')!;
  btn.hidden = !pin;
  btn.textContent = pin?.pinned ? '從畫面上拿下來' : '📌 貼在畫面上';
  el.querySelector('small')!.textContent = pin ? '已經收進「紙條」・點一下放回去' : '點一下放回去';
  const close = () => {
    el.classList.remove('show');
    removeEventListener('keydown', onKey);
  };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') close(); };
  el.onpointerdown = close;
  btn.onpointerdown = e => {
    e.stopPropagation();
    close();
    pin?.onToggle();
  };
  addEventListener('keydown', onKey);
  el.classList.add('show');
}

/** 放大看畫框裡的照片（和紙條同一個視窗，所以遊戲裡「有紙條打開時不能點別的」的判斷照樣有效） */
export function showPhoto(image: string, caption: string) {
  showPaper(caption, undefined, image);
}

export const isPaperOpen = () => $('paperView').classList.contains('show');

/** 淡出 → 切換場景 → 淡入 */
export async function fadeTransition(swap: () => void) {
  const el = $('fade');
  el.classList.add('on');
  await new Promise(r => setTimeout(r, 350));
  swap();
  el.classList.remove('on');
}

/**
 * 手機直拿時建議轉成橫的（畫面比較寬，看得到整個房間）；可以按「直式繼續玩」關掉。
 * 轉成橫的之後自動消失。
 */
export function showRotateHint() {
  const portrait = matchMedia('(orientation: portrait) and (pointer: coarse)');
  if (!portrait.matches) return;
  const el = document.createElement('div');
  el.className = 'rotate-hint';
  el.innerHTML = '<div class="rotate-card"><div class="rotate-icon">📱↻</div><h3>把手機轉成橫的</h3>'
    + '<p>橫著玩看得到整個房間，點東西也比較準。直著玩的話，用手指左右拖曳畫面看房間兩側。</p><button class="ghost">直式繼續玩</button></div>';
  const close = () => { el.remove(); portrait.removeEventListener('change', onChange); };
  const onChange = () => { if (!portrait.matches) close(); };
  el.querySelector('button')!.onclick = close;
  portrait.addEventListener('change', onChange);
  document.body.append(el);
}

const CONFETTI_COLORS = ['#f3d28d', '#d9ae5f', '#c74040', '#f7efdf', '#9fd99a', '#8fb8e8'];

/** 「12 分 5 秒」這種寫法（通關畫面、接著玩的提示） */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  return h ? `${h} 小時 ${m} 分 ${s} 秒` : m ? `${m} 分 ${s} 秒` : `${s} 秒`;
}

/** 通關畫面的兩個按鈕：繼續逛逛（關掉通關畫面、留在遊戲裡）、再玩一次 */
export interface EndingActions {
  onContinue: () => void;
  onReplay: () => void;
}

/**
 * 通關畫面：第一行當標題，其餘當內文，並灑下彩帶；
 * hintsUsed = 用了幾個提示（謎題沒有寫提示就不顯示），elapsed = 玩了多久（毫秒）
 */
export function showEnding(text: string, hintsUsed: number | undefined, elapsed: number | undefined, actions: EndingActions) {
  const el = $('ending');
  const [title, ...body] = text.split('\n');
  el.querySelector('h2')!.textContent = title;
  el.querySelector('p')!.textContent = body.join('\n');
  const hints = el.querySelector<HTMLElement>('.ending-hints')!;
  hints.hidden = hintsUsed === undefined;
  hints.textContent = hintsUsed ? `這次用了 ${hintsUsed} 個提示` : '一個提示都沒用，太厲害了！';
  const time = el.querySelector<HTMLElement>('.ending-time')!;
  time.hidden = elapsed === undefined;
  time.textContent = elapsed === undefined ? '' : `⏱ 花了 ${formatDuration(elapsed)}`;
  el.querySelector<HTMLButtonElement>('.ending-replay')!.onclick = actions.onReplay;
  el.querySelector<HTMLButtonElement>('.ending-continue')!.onclick = () => {
    el.classList.remove('show');
    actions.onContinue();
  };

  const confetti = el.querySelector('.confetti')!;
  confetti.replaceChildren(...Array.from({ length: 80 }, () => {
    const piece = document.createElement('i');
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.background = CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)];
    piece.style.animationDuration = `${2.5 + Math.random() * 2.5}s`;
    piece.style.animationDelay = `${Math.random() * 1.2}s`;
    piece.style.transform = `rotate(${Math.random() * 360}deg)`;
    return piece;
  }));
  el.classList.add('show');
}
