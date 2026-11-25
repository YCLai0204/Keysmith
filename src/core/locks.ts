import { sha256 } from './hash';
import type { LockDef, LockType, ObjectKind, Project } from './types';

/** 有指針的時鐘（掛鐘、座鐘、落地鐘）：可以設定指針時間、設成玩家可以轉 */
export const isClockKind = (kind: ObjectKind) => kind === 'clock' || kind === 'mantelclock' || kind === 'grandclock';

export const DIGITS = '0123456789'.split('');
export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

/** 顏色轉盤的顏色：代號、名稱、色碼 */
export const COLORS: { code: string; name: string; hex: string }[] = [
  { code: 'R', name: '紅', hex: '#d9483b' },
  { code: 'O', name: '橙', hex: '#e8892c' },
  { code: 'Y', name: '黃', hex: '#f2cf3c' },
  { code: 'G', name: '綠', hex: '#4caf50' },
  { code: 'B', name: '藍', hex: '#3d7fd9' },
  { code: 'P', name: '紫', hex: '#8e5ac8' },
  { code: 'W', name: '白', hex: '#f2efe6' },
  { code: 'K', name: '黑', hex: '#26221e' },
];
/** 符號轉盤的符號（都選不會被瀏覽器畫成彩色表情符號的字） */
export const SYMBOLS = ['★', '●', '▲', '■', '◆', '♥', '♠', '♣', '☾', '✚'];
/** 方向鎖：代號 → 箭頭 */
export const DIRECTIONS: Record<string, string> = { U: '↑', D: '↓', L: '←', R: '→' };

/** 鎖的名稱（編輯器選單、提示文字用） */
export const LOCK_LABEL: Record<LockType, string> = {
  number: '數字密碼',
  date: '日期密碼',
  letters: '字母轉盤',
  text: '文字密碼',
  colors: '顏色密碼',
  symbols: '符號密碼',
  directions: '方向密碼',
  pattern: '手勢密碼',
  dial: '刻度密碼',
  clock: '時鐘時間',
  sequence: '按鈕順序',
};

/** 按鈕順序鎖用到哪些按鈕（匯出後的遊戲靠 buttons，編輯器裡從答案算） */
export function sequenceButtons(lock: LockDef & { type: 'sequence' }): string[] {
  return lock.buttons ?? [...new Set(lock.answer.split(',').filter(Boolean))];
}

/**
 * 九宮格手勢：從 a 連到 b 時，如果正好跨過中間一個點，那個點也會被連上（和手機解鎖一樣）。
 * 點的編號 1~9 從左上往右數；回傳中間那個點，沒有就是 null。
 */
export function patternMid(a: number, b: number): number | null {
  const ra = Math.floor((a - 1) / 3), ca = (a - 1) % 3, rb = Math.floor((b - 1) / 3), cb = (b - 1) % 3;
  if ((ra + rb) % 2 || (ca + cb) % 2) return null;
  const mid = ((ra + rb) / 2) * 3 + (ca + cb) / 2 + 1;
  return mid === a || mid === b ? null : mid;
}

/** 在手勢後面接上一個點（自動補上跨過的中間點）；已經連過的點不能再連 */
export function extendPattern(seq: number[], n: number): number[] {
  if (seq.includes(n)) return seq;
  const last = seq[seq.length - 1];
  const mid = last ? patternMid(last, n) : null;
  return [...seq, ...(mid && !seq.includes(mid) ? [mid] : []), n];
}

/** 轉盤鎖每一格可以轉到哪些字，以及每一段的標題（例如「年 / 月 / 日」）；文字鎖沒有轉盤，回傳 null */
export function drumLayout(lock: LockDef): { faces: string[][]; groups: { size: number; label: string }[] } | null {
  switch (lock.type) {
    case 'number':
      return { faces: Array.from({ length: lock.digits }, () => DIGITS), groups: [] };
    case 'date': {
      const groups = lock.format === 'ymd'
        ? [{ size: 4, label: '年' }, { size: 2, label: '月' }, { size: 2, label: '日' }]
        : [{ size: 2, label: '月' }, { size: 2, label: '日' }];
      return { faces: groups.flatMap(g => Array.from({ length: g.size }, () => DIGITS)), groups };
    }
    case 'letters':
      return { faces: Array.from({ length: lock.length }, () => LETTERS), groups: [] };
    case 'colors':
      return { faces: Array.from({ length: lock.length }, () => COLORS.map(c => c.code)), groups: [] };
    case 'symbols':
      return { faces: Array.from({ length: lock.length }, () => SYMBOLS), groups: [] };
    case 'text':
    case 'directions':
    case 'pattern':
    case 'dial':
    case 'clock':
    case 'sequence':
      return null;
  }
}

/** 答案應該有幾個字（文字鎖不限） */
export function answerLength(lock: LockDef): number | null {
  if (lock.type === 'directions') return lock.length;
  if (lock.type === 'dial') return lock.count;
  if (lock.type === 'sequence') return lock.length;
  const layout = drumLayout(lock);
  return layout ? layout.faces.length : null;
}

/** 比對前先整理：文字鎖不分大小寫、全形半形、空格；字母轉盤不分大小寫 */
export function normalizeAnswer(lock: LockDef, value: string): string {
  const v = value.normalize('NFKC').trim();
  if (lock.type === 'dial') return v.split(/[^0-9]+/).filter(Boolean).map(Number).join('-');
  if (lock.type === 'clock') {
    // 時鐘只有 12 小時：15:30 和 3:30 一樣、0:00 是 12:00
    const m = /^(\d{1,2})\D+(\d{1,2})$/.exec(v);
    if (!m) return v;
    const h = Number(m[1]) % 12 || 12;
    return `${h}:${m[2].padStart(2, '0')}`;
  }
  if (lock.type === 'text') return v.replace(/\s+/g, '').toLowerCase();
  if (lock.type === 'letters' || lock.type === 'colors' || lock.type === 'directions') return v.toUpperCase();
  return v;
}

/** 編輯器檢查答案格式；沒問題回傳 null，有問題回傳要顯示的說明 */
export function answerProblem(lock: LockDef): string | null {
  const a = lock.answer;
  switch (lock.type) {
    case 'number':
      return /^\d+$/.test(a) && a.length === lock.digits ? null : `密碼要是 ${lock.digits} 位數字`;
    case 'letters':
      return /^[A-Za-z]+$/.test(a) && a.length === lock.length ? null : `密碼要是 ${lock.length} 個英文字母`;
    case 'text':
      return normalizeAnswer(lock, a) ? null : '還沒有設定文字密碼';
    case 'colors':
      return a.length === lock.length && [...a].every(ch => COLORS.some(c => c.code === ch)) ? null : `密碼要是 ${lock.length} 個顏色`;
    case 'symbols':
      return [...a].length === lock.length && [...a].every(ch => SYMBOLS.includes(ch)) ? null : `密碼要是 ${lock.length} 個符號`;
    case 'pattern': {
      if (!/^[1-9]*$/.test(a) || new Set(a).size !== a.length) return '手勢的每個點只能連一次';
      if (a.length < 4) return '手勢至少要連 4 個點';
      // 一步一步重畫一次，確認跨過的中間點都已經連過（不然玩家畫不出這個手勢）
      let seq: number[] = [];
      for (const ch of a) seq = extendPattern(seq, Number(ch));
      return seq.join('') === a ? null : '這個手勢畫不出來：中間跨過的點會被自動連上';
    }
    case 'sequence': {
      const ids = a.split(',').filter(Boolean);
      if (ids.length < 2) return '至少要按 2 下';
      return ids.length === lock.length ? null : '按鈕順序的長度不對';
    }
    case 'dial': {
      const parts = normalizeAnswer(lock, a).split('-').filter(Boolean).map(Number);
      if (parts.length !== lock.count) return `要設定 ${lock.count} 個數字`;
      return parts.every(n => n >= 0 && n < lock.ticks) ? null : `數字要在 0 ~ ${lock.ticks - 1} 之間`;
    }
    case 'clock': {
      const m = /^(\d{1,2}):(\d{2})$/.exec(normalizeAnswer(lock, a));
      if (!m || Number(m[1]) > 12 || Number(m[2]) > 59) return '還沒有設定時間';
      return Number(m[2]) % 5 === 0 ? null : '分鐘要是 5 的倍數（玩家轉指針時一次 5 分鐘）';
    }
    case 'directions':
      if (a.length < 3) return '方向密碼至少要按 3 下';
      return /^[UDLR]+$/.test(a) && a.length === lock.length ? null : '方向密碼只能有上下左右';
    case 'date': {
      const ymd = lock.format === 'ymd';
      if (!new RegExp(`^\\d{${ymd ? 8 : 4}}$`).test(a)) return '還沒有設定日期';
      const [y, m, d] = ymd ? [+a.slice(0, 4), +a.slice(4, 6), +a.slice(6, 8)] : [2000, +a.slice(0, 2), +a.slice(2, 4)];
      const date = new Date(y, m - 1, d);
      return date.getMonth() === m - 1 && date.getDate() === d ? null : '日期不存在（例如 2 月 30 日）';
    }
  }
}

/** 給玩家看的答案寫法，例如 1985-06-12、06/12 */
export function formatAnswer(lock: LockDef, value = lock.answer): string {
  if (lock.type === 'colors') return [...value].map(ch => COLORS.find(c => c.code === ch)?.name ?? ch).join('');
  if (lock.type === 'directions') return [...value].map(ch => DIRECTIONS[ch] ?? ch).join('');
  if (lock.type === 'symbols') return [...value].join(' ');
  if (lock.type === 'pattern') return [...value].join('→');
  if (lock.type === 'dial') return normalizeAnswer(lock, value).split('-').join(' → ');
  if (lock.type === 'clock') return normalizeAnswer(lock, value);
  if (lock.type !== 'date') return value;
  return lock.format === 'ymd' ? `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}` : `${value.slice(0, 2)}/${value.slice(2, 4)}`;
}

/** 檢查玩家輸入是否正確；匯出的遊戲裡只有雜湊值，就把輸入算成雜湊值再比對 */
export function checkAnswer(lock: LockDef, input: string): boolean {
  const value = normalizeAnswer(lock, input);
  if (lock.answerHash) return sha256((lock.salt ?? '') + value) === lock.answerHash;
  return value === normalizeAnswer(lock, lock.answer);
}

/** 匯出前把所有密碼換成雜湊值（直接修改傳入的資料，請先複製一份） */
export function hideAnswers(project: Project): Project {
  for (const scene of project.scenes) {
    for (const o of scene.objects) {
      if (!o.lock || o.lock.answerHash) continue;
      if (o.lock.type === 'sequence') o.lock.buttons = sequenceButtons(o.lock);
      const salt = Math.random().toString(36).slice(2, 10);
      o.lock.salt = salt;
      o.lock.answerHash = sha256(salt + normalizeAnswer(o.lock, o.lock.answer));
      o.lock.answer = '';
    }
  }
  return project;
}
