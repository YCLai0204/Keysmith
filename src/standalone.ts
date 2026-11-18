import './styles.css';
import { parseProject } from './core/validate';
import { Player } from './player/player';
import { askPlayer, loadProgress, progressKey, takeQuickResume } from './player/progress';
import { formatDuration } from './ui/overlays';
import { loadModels } from './scene/models';
import { $ } from './ui/dom';

/**
 * 匯出的遊戲檔（單一 HTML）的進入點：只有播放器，沒有編輯器。
 * 謎題資料由編輯器匯出時寫進 <script id="keysmith-data">（base64），見 src/editor/exportGame.ts。
 */
const raw = $('keysmith-data')?.textContent?.trim() ?? '';

function readProject() {
  try {
    const bytes = Uint8Array.from(atob(raw), c => c.charCodeAt(0));
    return parseProject(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return null;
  }
}

const project = readProject();
if (!project) {
  document.querySelector('#loading p')!.textContent = '這個遊戲檔已經損壞，請重新匯出。';
} else {
  document.title = project.meta.title;
  document.body.classList.add('mode-play');
  // 進度存在玩家的瀏覽器裡：同一個遊戲檔再打開時問要不要接著玩（切換畫質的重新整理直接接著玩）
  const saveKey = progressKey(raw);
  const player = new Player(project, { saveKey });
  // 自動測試用：網址加上 #keysmith-test 才開放（遊戲裡只有密碼的雜湊值，打開也看不到答案）
  if (import.meta.env.DEV || location.hash === '#keysmith-test') (window as unknown as { __pb: Player }).__pb = player;
  setTimeout(() => {
    void loadModels().then(async () => {
      const save = loadProgress(saveKey);
      const quick = takeQuickResume();
      const resume = !!save && (quick || await askPlayer({
        title: '要接著上次的進度玩嗎？',
        message: `上次已經玩了 ${formatDuration(save.elapsed)}。`,
        yes: '接著玩', no: '從頭開始',
      }));
      player.start(resume ? save : null);
    });
  }, 30);
}
