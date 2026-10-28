import * as THREE from 'three';

/** 提示紙條的大小（公尺）：一張平放的黃色便條紙，右下角折起來 */
export const NOTE_W = 0.2, NOTE_D = 0.2;

let noteTexture: THREE.CanvasTexture | null = null;

/** 黃色便條紙 + 手寫的問號 + 幾條橫線；所有紙條共用同一張貼圖 */
function texture(): THREE.CanvasTexture {
  if (noteTexture) return noteTexture;
  const s = 256;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, s, s);
  grad.addColorStop(0, '#f7e27a');
  grad.addColorStop(1, '#e8c84e');
  g.fillStyle = grad;
  g.fillRect(0, 0, s, s);
  g.strokeStyle = 'rgba(120, 90, 20, .35)';
  g.lineWidth = 3;
  for (const y of [150, 185, 220]) {
    g.beginPath();
    g.moveTo(30, y);
    g.lineTo(s - 30, y);
    g.stroke();
  }
  g.fillStyle = '#3a2a10';
  g.font = 'bold 120px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('?', s / 2, 80);
  // 折角：右下角畫成較深的三角形
  g.fillStyle = '#c9a63a';
  g.beginPath();
  g.moveTo(s, s - 50);
  g.lineTo(s - 50, s);
  g.lineTo(s, s);
  g.fill();
  noteTexture = new THREE.CanvasTexture(c);
  noteTexture.colorSpace = THREE.SRGBColorSpace;
  noteTexture.anisotropy = 4;
  return noteTexture;
}

/** 提示紙條：平放在地上（或箱子裡），問號那一邊朝房間後方 */
export function buildNote(): THREE.Group {
  const mat = new THREE.MeshStandardMaterial({ map: texture(), roughness: 0.85 });
  const paper = new THREE.Mesh(new THREE.BoxGeometry(NOTE_W, 0.004, NOTE_D), mat);
  paper.position.y = 0.002;
  paper.castShadow = true;
  paper.receiveShadow = true;
  const g = new THREE.Group();
  g.add(paper);
  return g;
}
