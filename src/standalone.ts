import './styles.css';
import { parseProject } from './core/validate';
import { Player } from './player/player';
import { loadModels } from './scene/models';
import { $ } from './ui/dom';

/**
 * 匯出的遊戲檔（單一 HTML）的進入點：只有播放器，沒有編輯器。
 * 謎題資料由編輯器匯出時寫進 <script id="keysmith-data">（base64），見 src/editor/exportGame.ts。
 */
function readProject() {
  try {
    const raw = $('keysmith-data')?.textContent?.trim() ?? '';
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
  const player = new Player(project);
  // 自動測試用：網址加上 #keysmith-test 才開放（遊戲裡只有密碼的雜湊值，打開也看不到答案）
  if (import.meta.env.DEV || location.hash === '#keysmith-test') (window as unknown as { __pb: Player }).__pb = player;
  setTimeout(() => { void loadModels().then(() => player.start()); }, 30);
}
