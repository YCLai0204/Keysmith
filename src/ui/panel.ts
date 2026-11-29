import type { TimeKey } from '../core/types';
import { markQuickResume } from '../player/progress';
import { $ } from './dom';
import { sound } from './sound';

const SETTINGS_OPEN_KEY = 'pb.settingsOpen';

function loadSettingsOpen(): boolean {
  try { return localStorage.getItem(SETTINGS_OPEN_KEY) === '1'; } catch { return false; }
}

function saveSettingsOpen(open: boolean) {
  try { localStorage.setItem(SETTINGS_OPEN_KEY, open ? '1' : '0'); } catch { /* 無法儲存時只是不記住 */ }
}

export interface PanelHandlers {
  onTime(key: TimeKey): void;
  onBrightness(value: number): void;
  onUnlock(): void;
  onBack(): void;
}

/** 畫面上的固定介面：左上場景名稱、右上顯示設定、3D 檢視按鈕、底部提示 */
export class Panel {
  private readonly hint = $('hint');
  private readonly unlockButton = $<HTMLButtonElement>('btnUnlock');
  private readonly settings = $('settings');

  constructor(handlers: PanelHandlers, low: boolean) {
    document.querySelectorAll<HTMLButtonElement>('[data-time]').forEach(b => {
      b.onclick = () => handlers.onTime(b.dataset.time as TimeKey);
    });

    document.querySelectorAll<HTMLButtonElement>('[data-q]').forEach(b => {
      b.classList.toggle('on', (b.dataset.q === 'low') === low);
      b.onclick = () => {
        // 保留其他網址參數（例如試玩模式的 ?play）
        const params = new URLSearchParams(location.search);
        // 明確寫 high，才能蓋過遊戲檔預設的低畫質
        params.set('q', b.dataset.q === 'low' ? 'low' : 'high');
        markQuickResume();      // 重新整理後直接接著玩（匯出的遊戲檔才有存進度）
        location.search = params.toString();
      };
    });

    // 聲音開關（記在瀏覽器裡，下次打開還是一樣）
    const soundButtons = document.querySelectorAll<HTMLButtonElement>('[data-sound]');
    const showSound = () => soundButtons.forEach(b => b.classList.toggle('on', (b.dataset.sound === 'off') === sound.muted));
    soundButtons.forEach(b => {
      b.onclick = () => { sound.setMuted(b.dataset.sound === 'off'); showSound(); if (!sound.muted) sound.tick(); };
    });
    showSound();

    // 背景聲、音效的音量拉桿（記在瀏覽器裡）；調音效時「喀」一聲讓玩家聽到多大聲
    for (const kind of ['ambience', 'effects'] as const) {
      const input = $<HTMLInputElement>(`${kind}Vol`), label = $(`${kind}VolVal`);
      const show = () => { label.textContent = `${input.value}%`; };
      input.value = String(Math.round(sound.volume(kind) * 100));
      show();
      input.oninput = () => { sound.setVolume(kind, Number(input.value) / 100); show(); };
      if (kind === 'effects') input.onchange = () => { if (!sound.muted) sound.tick(); };
    }

    const bright = $<HTMLInputElement>('bright'), brightVal = $('brightVal');
    bright.oninput = () => {
      const v = Number(bright.value);
      brightVal.textContent = v.toFixed(1);
      handlers.onBrightness(v);
    };

    // 設定視窗固定顯示，只有再按一次 ⚙ 才關閉；開關狀態記住，重新整理後維持
    this.settings.classList.toggle('open', loadSettingsOpen());
    $('settingsBtn').onclick = () => saveSettingsOpen(this.settings.classList.toggle('open'));

    this.unlockButton.onclick = () => handlers.onUnlock();
    $('btnBack').onclick = () => handlers.onBack();
  }

  setSceneTitle(project: string, scene: string) {
    $('projectTitle').textContent = project;
    $('sceneName').textContent = scene;
  }

  setTime(key: TimeKey) {
    document.querySelectorAll<HTMLButtonElement>('[data-time]').forEach(b => {
      b.classList.toggle('on', b.dataset.time === key);
    });
  }

  /** 切換房間 / 3D 檢視；canUnlock 表示檢視中的物件還有沒解開的鎖 */
  setInspecting(inspecting: boolean, canUnlock = false, name = '') {
    document.body.classList.toggle('inspect', inspecting);
    this.unlockButton.hidden = !canUnlock;
    $('inspectName').textContent = name;
  }

  setHint(text: string) {
    this.hint.textContent = text;
  }

  setStats(text: string) {
    $('stats').textContent = text;
  }

  setPerf(text: string) {
    $('perf').textContent = text;
  }

  hideLoading() {
    const el = $('loading');
    el.style.transition = 'opacity .5s';
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 500);
  }
}
