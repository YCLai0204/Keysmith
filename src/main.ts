import './styles.css';
import { sampleProject } from './data/sampleProject';
import { Player } from './player/player';

const player = new Player(sampleProject);

// 開發模式下開放給自動化測試使用（正式版不會包含）
if (import.meta.env.DEV) (window as unknown as { __pb: Player }).__pb = player;

// 延遲一下讓「生成中」文字先顯示出來，再開始較耗時的素材生成
setTimeout(() => player.start(), 30);
