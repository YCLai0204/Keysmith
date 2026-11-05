import * as THREE from 'three';
import type { ObjectDef } from '../core/types';
import { addBox } from '../scene/helpers';
import { skinMaterial } from './skins';

/** 窗戶開口的寬、高（公尺）；房間會在後牆挖出這個大小的洞，陽光從洞照進來 */
export const WINDOW_W = 1.4, WINDOW_H = 1.3;

/** 窗框 + 十字窗櫺 + 窗台；中心在原點，貼在後牆上，面朝 +z；窗框顏色依外觀風格（props.skin） */
export function buildWindow(def: ObjectDef): THREE.Group {
  const g = new THREE.Group();
  const fw = 0.07, w = WINDOW_W, hh = WINDOW_H;
  const frame = skinMaterial(def, 111);
  addBox(g, frame, w + fw, fw, 0.12, 0, -hh / 2, 0);
  addBox(g, frame, w + fw, fw, 0.12, 0, hh / 2, 0);
  addBox(g, frame, fw, hh, 0.12, -w / 2, 0, 0);
  addBox(g, frame, fw, hh, 0.12, w / 2, 0, 0);
  addBox(g, frame, 0.035, hh, 0.05, 0, 0, 0);
  addBox(g, frame, w, 0.035, 0.05, 0, 0, 0);
  addBox(g, frame, w + 0.3, 0.05, 0.22, 0, -hh / 2 - 0.04, 0.08);
  return g;
}
