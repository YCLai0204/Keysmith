import * as THREE from 'three';
import { LOW } from '../config';
import type { ObjectDef } from '../core/types';
import { notifyTextureChanged } from '../scene/imageTexture';

/** 手寫紙條的大小（公尺）：一張平放的黃色便條紙，右下角折起來 */
export const NOTE_W = 0.2, NOTE_D = 0.2;

/** 手寫字體（Google Fonts 的霞鶩文楷）；沒網路時退回一般的字 */
export const HAND_FONT = '"LXGW WenKai TC", "Noto Serif TC", "Microsoft JhengHei", serif';

/** 把紙條上的字一行一行排好：遇到換行就換行，太長的自動折行 */
function wrap(g: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const ch of para) {
      if (line && g.measureText(line + ch).width > width) { lines.push(line); line = ch; } else line += ch;
    }
    lines.push(line);
  }
  return lines;
}

/** 黃色便條紙 + 橫線 + 手寫的字（字太多就縮小，最小還放不下就截斷加「…」）+ 右下角折角 */
function draw(canvas: HTMLCanvasElement, text: string) {
  const s = canvas.width, g = canvas.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, s, s);
  grad.addColorStop(0, '#f7e27a');
  grad.addColorStop(1, '#e8c84e');
  g.fillStyle = grad;
  g.fillRect(0, 0, s, s);
  const pad = s * 0.1, width = s - pad * 2, height = s - pad * 2 - s * 0.08;
  let size = s * 0.16, lines: string[] = [];
  for (; size >= s * 0.06; size *= 0.9) {
    g.font = `${size}px ${HAND_FONT}`;
    lines = wrap(g, text, width);
    if (lines.length * size * 1.35 <= height) break;
  }
  const lineH = size * 1.35, max = Math.max(1, Math.floor(height / lineH));
  if (lines.length > max) lines = [...lines.slice(0, max - 1), `${lines[max - 1].slice(0, -1)}…`];
  // 橫線跟著字的行距畫
  g.strokeStyle = 'rgba(120, 90, 20, .3)';
  g.lineWidth = s / 160;
  for (let y = pad + lineH; y < s - pad * 0.5; y += lineH) {
    g.beginPath();
    g.moveTo(pad * 0.6, y);
    g.lineTo(s - pad * 0.6, y);
    g.stroke();
  }
  g.fillStyle = '#2a1d0c';
  g.textBaseline = 'alphabetic';
  lines.forEach((line, i) => g.fillText(line, pad, pad + lineH * (i + 1) - lineH * 0.22));
  // 折角：右下角畫成較深的三角形
  g.fillStyle = '#c9a63a';
  g.beginPath();
  g.moveTo(s, s - s * 0.2);
  g.lineTo(s - s * 0.2, s);
  g.lineTo(s, s);
  g.fill();
}

/** 紙條上的字畫成貼圖；手寫字體還沒下載好的話先用一般的字，下載好再重畫一次 */
function texture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = LOW ? 256 : 512;
  draw(canvas, text);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (!document.fonts.check(`20px "LXGW WenKai TC"`, text)) {
    void document.fonts.load(`20px "LXGW WenKai TC"`, text).then(fonts => {
      if (!fonts.length) return;
      draw(canvas, text);
      tex.needsUpdate = true;
      notifyTextureChanged();
    });
  }
  return tex;
}

/** 手寫紙條：平放在地上（或箱子裡），字的上緣朝房間後方；貼在牆上時字是正的 */
export function buildNote(def: ObjectDef): THREE.Group {
  const mat = new THREE.MeshStandardMaterial({ map: texture(def.message?.trim() || '……'), roughness: 0.85 });
  const paper = new THREE.Mesh(new THREE.BoxGeometry(NOTE_W, 0.004, NOTE_D), mat);
  paper.position.y = 0.002;
  paper.castShadow = true;
  paper.receiveShadow = true;
  const g = new THREE.Group();
  g.add(paper);
  return g;
}
