import './styles.css';
import './editor/editor.css';
import { sampleProject } from './data/sampleProject';
import { loadProject } from './data/storage';
import { Editor } from './editor/editor';
import { Player } from './player/player';
import { loadModels } from './scene/models';
import { $ } from './ui/dom';

/**
 * 網址決定模式：
 *   /         編輯器（自動讀取上次編輯的專案，第一次使用時載入範例）
 *   /?play    試玩編輯中的專案
 */
const params = new URLSearchParams(location.search);
const project = loadProject() ?? structuredClone(sampleProject);

// 先讓載入畫面顯示出來、載入現成的模型，再開始較耗時的素材生成
setTimeout(() => {
  void loadModels().then(() => {
    if (params.has('play')) startPlayer();
    else startEditor();
  });
}, 30);

function startPlayer() {
  document.body.classList.add('mode-play');
  const player = new Player(project);
  const back = $('btnEdit');
  back.hidden = false;
  back.onclick = () => {
    params.delete('play');
    location.search = params.toString();
  };
  if (import.meta.env.DEV) (window as unknown as { __pb: Player }).__pb = player;
  player.start();
}

function startEditor() {
  document.body.classList.add('mode-edit');
  const editor = new Editor($('editor'), project);
  if (import.meta.env.DEV) {
    (window as unknown as { __ed: Editor }).__ed = editor;
    void import('./editor/layout').then(m => { (window as unknown as { __layout: unknown }).__layout = m; });
  }
  const loading = $('loading');
  loading.style.transition = 'opacity .5s';
  loading.style.opacity = '0';
  setTimeout(() => loading.remove(), 500);
}
