import type { ObjectDef, Project } from './types';
import { newId } from './ids';

/** 目前的資料格式版本 */
export const PROJECT_VERSION = 2;

/** 新房間預設的擺飾：窗戶、邊桌檯燈、地毯（位置和以前固定在房間裡時相同） */
export function defaultDecor(): ObjectDef[] {
  return [
    { id: newId('obj'), kind: 'window', name: '窗戶', position: [-1.2, 1.6, -3] },
    { id: newId('obj'), kind: 'table', name: '邊桌檯燈', position: [2.9, 0, -2.3] },
    { id: newId('obj'), kind: 'rug', name: '地毯', position: [0.2, 0.004, -0.7] },
  ];
}

/**
 * 把舊版專案升級成目前的格式（直接修改並回傳同一份資料）：
 * v1 → v2：窗戶、邊桌、地毯從「固定在房間裡」改成可以移動的物件；
 *          箱底刻字（props.clue）改成可以貼在任何地方的線索物件。
 * 不分版本：曾經短暫有過「燭光」時段，改成「夜晚 + 停電」（燭台照樣會亮）。
 */
export function migrateProject(p: Project): Project {
  const version = p.meta.version ?? 1;
  if (version < 2) {
    for (const scene of p.scenes) {
      const clues: ObjectDef[] = [];
      for (const o of scene.objects) {
        const text = o.props?.clue;
        if (!text) continue;
        delete o.props!.clue;
        clues.push({
          id: newId('obj'), kind: 'clue', name: `線索 ${text}`, parent: o.id,
          position: [0, -0.002, 0], normal: [0, -1, 0], props: { text, size: '0.14' },
        });
      }
      scene.objects.unshift(...defaultDecor());
      scene.objects.push(...clues);
    }
  }
  for (const scene of p.scenes) {
    if ((scene.time as string) === 'candle') { scene.time = 'night'; scene.dark = true; }
  }
  p.meta.version = PROJECT_VERSION;
  return p;
}
