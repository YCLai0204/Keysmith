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
    + '<p>橫著玩看得到整個房間，點東西也比較準。</p><button class="ghost">直式繼續玩</button></div>';
  const close = () => { el.remove(); portrait.removeEventListener('change', onChange); };
  const onChange = () => { if (!portrait.matches) close(); };
  el.querySelector('button')!.onclick = close;
  portrait.addEventListener('change', onChange);
  document.body.append(el);
}

const CONFETTI_COLORS = ['#f3d28d', '#d9ae5f', '#c74040', '#f7efdf', '#9fd99a', '#8fb8e8'];

/** 通關畫面：第一行當標題，其餘當內文，並灑下彩帶 */
export function showEnding(text: string) {
  const el = $('ending');
  const [title, ...body] = text.split('\n');
  el.querySelector('h2')!.textContent = title;
  el.querySelector('p')!.textContent = body.join('\n');
  el.querySelector('button')!.onclick = () => location.reload();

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
