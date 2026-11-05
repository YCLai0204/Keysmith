import { h } from '../ui/dom';

/**
 * 編輯器自己的提醒視窗（取代瀏覽器內建的 confirm / prompt / alert，樣式和其他視窗一致）。
 * Enter = 確定、Esc 或點視窗外面 = 取消；確定鍵預設被選取，直接按 Enter 就好。
 */

interface ModalOptions {
  title: string;
  /** 內文：一行一段；「・」開頭的行顯示成條列 */
  message?: string | string[];
  /** 最下面的灰色小字（例如「可以按復原救回來」） */
  hint?: string;
  ok?: string;
  /** null = 沒有取消鍵（只是通知） */
  cancel?: string | null;
  /** 確定鍵用紅色（刪除之類的） */
  danger?: boolean;
  input?: { value: string; placeholder?: string; maxLength?: number };
}

export const UNDO_HINT = '刪錯了可以按上面的「復原」救回來。';
export const UNDO_HINT_RULES = '刪錯了可以關掉這個視窗後，按上面的「復原」救回來。';

let openCount = 0;
/** 有提醒視窗開著時，編輯器的快捷鍵（Delete、Ctrl+Z…）先不要動作 */
export const isModalOpen = () => openCount > 0;

/** 打開視窗；按確定回傳輸入的文字（沒有輸入框就是 ''），取消回傳 null */
function openModal(o: ModalOptions): Promise<string | null> {
  return new Promise(resolve => {
    const lines = o.message === undefined ? [] : Array.isArray(o.message) ? o.message : o.message.split('\n');
    const bullets = lines.filter(l => l.startsWith('・')).map(l => h('li', {}, l.slice(1)));
    const input = o.input && h('input', { type: 'text', className: 'ed-modal-input', value: o.input.value, placeholder: o.input.placeholder ?? '', maxLength: o.input.maxLength ?? 40 });
    const okBtn = h('button', { className: o.danger ? 'danger solid' : 'primary', textContent: o.ok ?? '確定' });
    const cancelBtn = o.cancel === null ? null : h('button', { className: 'ghost', textContent: o.cancel ?? '取消' });
    const card = h('div', { className: 'ed-export-card ed-modal-card', role: 'alertdialog' },
      h('h3', {}, o.title),
      ...lines.filter(l => l && !l.startsWith('・')).map(l => h('p', {}, l)),
      bullets.length ? h('ul', {}, ...bullets) : null,
      input ?? null,
      o.hint ? h('small', { className: 'help' }, o.hint) : null,
      h('div', { className: 'ed-row ed-export-actions' }, cancelBtn, okBtn));
    const dialog = h('div', { className: 'dialog ed-modal' }, card);

    let done = false;
    const finish = (value: string | null) => {
      if (done) return;
      done = true;
      openCount--;
      removeEventListener('keydown', onKey, true);
      dialog.classList.remove('show');
      setTimeout(() => dialog.remove(), 250);
      resolve(value);
    };
    const ok = () => finish(input ? input.value : '');
    const cancel = () => finish(o.cancel === null ? '' : null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel(); }
      else if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); ok(); }
    };
    okBtn.onclick = ok;
    if (cancelBtn) cancelBtn.onclick = cancel;
    dialog.addEventListener('pointerdown', e => { if (e.target === dialog) cancel(); });
    addEventListener('keydown', onKey, true);
    openCount++;
    document.body.append(dialog);
    requestAnimationFrame(() => {
      dialog.classList.add('show');
      if (input) { input.focus(); input.select(); } else okBtn.focus();
    });
  });
}

/** 問「確定要…嗎？」；按確定回傳 true */
export const askConfirm = (o: ModalOptions) => openModal(o).then(v => v !== null);

/** 請使用者輸入一段文字；取消回傳 null */
export const askText = (o: ModalOptions & { input: NonNullable<ModalOptions['input']> }) => openModal(o);

/** 只是通知一下（只有「知道了」一個鍵） */
export const showNotice = (title: string, message?: string) => openModal({ title, message, ok: '知道了', cancel: null }).then(() => undefined);
