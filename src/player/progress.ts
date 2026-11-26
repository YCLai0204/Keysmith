import type { InventoryLayout } from '../ui/inventoryBar';
import type { EngineSnapshot } from '../core/engine';
import type { NoteSave } from '../ui/noteBook';
import { $ } from '../ui/dom';

/**
 * 遊戲進度存檔（只有匯出的遊戲檔會存；編輯器的「試玩」每次都從頭開始）。
 * 存在玩家自己的瀏覽器（localStorage），用謎題資料算出的代號當名字：
 * 同一個遊戲檔重新打開會問要不要接著玩；作者改過謎題再匯出，代號不同，就從頭開始（舊進度對不上新謎題）。
 */

export interface SaveData {
  v: 1;
  /** 所在房間、背包、每個物件的狀態、解開的鎖、變數 */
  engine: EngineSnapshot;
  /** 每個房間看過幾個提示 */
  hints: [string, number][];
  /** 已經玩了多久（毫秒，只算畫面開著的時間） */
  elapsed: number;
  savedAt: number;
  /** 哪些道具放在道具欄的哪一格、哪些在包包（舊的存檔沒有：照拿到的順序放） */
  inv?: InventoryLayout;
  /** 收進包包的紙條、貼在畫面上的紙條（舊的存檔沒有） */
  notes?: NoteSave;
}

const PREFIX = 'keysmith.save.';
/** 切換畫質會重新整理頁面：這時直接接著玩，不用再問一次 */
const QUICK_RESUME = 'keysmith.quickResume';

/** 謎題資料 → 存檔的名字（FNV-1a 雜湊，只是用來分辨不同的遊戲檔） */
export function progressKey(data: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < data.length; i++) {
    h ^= data.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return PREFIX + (h >>> 0).toString(16).padStart(8, '0') + data.length.toString(36);
}

export function loadProgress(key: string): SaveData | null {
  try {
    const raw = localStorage.getItem(key);
    const data = raw ? (JSON.parse(raw) as SaveData) : null;
    return data?.v === 1 && data.engine && Array.isArray(data.engine.inventory) ? data : null;
  } catch {
    return null;
  }
}

export function saveProgress(key: string, data: SaveData) {
  try { localStorage.setItem(key, JSON.stringify(data)); } catch { /* 無痕模式或空間不足：只是不存 */ }
}

export function clearProgress(key: string) {
  try { localStorage.removeItem(key); } catch { /* 同上 */ }
}

/** 重新整理之前呼叫：下次打開直接接著玩 */
export function markQuickResume() {
  try { sessionStorage.setItem(QUICK_RESUME, '1'); } catch { /* 同上 */ }
}

/** 這次是不是切換畫質之後重新整理的（讀過就清掉） */
export function takeQuickResume(): boolean {
  try {
    const yes = sessionStorage.getItem(QUICK_RESUME) === '1';
    sessionStorage.removeItem(QUICK_RESUME);
    return yes;
  } catch {
    return false;
  }
}

/** 遊戲畫面上的詢問視窗（兩個按鈕）；回傳按了哪一個（true = 主要的那個） */
export function askPlayer(o: { title: string; message: string; yes: string; no: string }): Promise<boolean> {
  const el = $('askDialog');
  el.querySelector('h3')!.textContent = o.title;
  el.querySelector('p')!.textContent = o.message;
  const yes = el.querySelector<HTMLButtonElement>('.ask-yes')!, no = el.querySelector<HTMLButtonElement>('.ask-no')!;
  yes.textContent = o.yes;
  no.textContent = o.no;
  el.classList.add('show');
  return new Promise(resolve => {
    const done = (v: boolean) => {
      el.classList.remove('show');
      removeEventListener('keydown', onKey, true);
      resolve(v);
    };
    const onKey = (e: KeyboardEvent) => {
      // Enter = 按下目前框起來的按鈕（用 Tab 換到「從頭開始」再按 Enter 就是從頭開始）
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); done(document.activeElement !== no); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); }
    };
    addEventListener('keydown', onKey, true);
    yes.onclick = () => done(true);
    no.onclick = () => done(false);
    requestAnimationFrame(() => yes.focus());
  });
}
