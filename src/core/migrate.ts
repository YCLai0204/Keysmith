import type { ObjectDef, ObjectKind, Project } from './types';
import { newId } from './ids';
import { OLD_PART_ICONS } from './items';

/** 目前的資料格式版本 */
export const PROJECT_VERSION = 4;

/** v4 酒桶的蓋子抬高了多少（0.84 → 0.866） */
const BARREL_LID_RAISE = 0.026;

/** 目前認得的物件種類（新增種類時這裡也要加，少了會編譯錯誤） */
const KNOWN_KINDS: Record<ObjectKind, true> = {
  chest: true, safe: true, cabinet: true, desk: true, key: true, flashlight: true, lighter: true, door: true, stairs: true, letter: true, note: true,
  window: true, table: true, rug: true, clue: true, hotspot: true, bookshelf: true, painting: true, clock: true, plant: true, button: true, candle: true, part: true,
  armchair: true, sofa: true, coffeetable: true, vase: true, nightstand: true, chair: true, mantelclock: true, bust: true,
  bed: true, tv: true, grandclock: true, oillamp: true, basket: true, suitcase: true, chalkboard: true, stool: true, barrel: true, crate: true,
  schooldesk: true, schoolchair: true, medkit: true, screen: true, teatable: true, lantern: true, boombox: true, photoframe: true, magnifier: true, ukulele: true,
};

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
 * v2 → v3：零件從四種樣子（鑰匙柄、鑰匙齒、齒輪、寶石）改成同一個樣子（拼圖片），名稱不變。
 * v3 → v4：木條箱、酒桶變成可以裝東西（以前只能放在蓋子上）；原本放在上面的東西標上 onTop，才不會跑到箱子裡面。
 *          酒桶的蓋子從 0.84 移到和桶口一樣高（0.866），上面的東西跟著抬高。
 * 不分版本：曾經短暫有過「燭光」時段，改成「夜晚 + 停電」（燭台照樣會亮）；
 *          已經拿掉的物件種類（例如試做過的圖片貼紙）連同貼在它上面的東西一起移除，不然畫面會壞掉。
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
  if (version < 3) {
    for (const item of p.items) if (OLD_PART_ICONS.includes(item.icon)) item.icon = 'part';
    for (const scene of p.scenes) for (const o of scene.objects) if (o.kind === 'part' && o.props?.look) delete o.props.look;
  }
  if (version < 4) {
    for (const scene of p.scenes) {
      const lids = new Map(scene.objects.filter(o => o.kind === 'crate' || o.kind === 'barrel').map(o => [o.id, o.kind]));
      for (const o of scene.objects) {
        if (!o.parent || !lids.has(o.parent) || o.kind === 'clue' || o.kind === 'hotspot') continue;
        o.onTop = true;
        if (lids.get(o.parent) === 'barrel') o.position = [o.position[0], o.position[1] + BARREL_LID_RAISE, o.position[2]];
      }
    }
  }
  for (const scene of p.scenes) {
    if ((scene.time as string) === 'candle') { scene.time = 'night'; scene.dark = true; }
    const removed = new Set(scene.objects.filter(o => !KNOWN_KINDS[o.kind]).map(o => o.id));
    // 放在被移除的物件裡（或貼在上面）的東西也一起移除，一層一層往下找
    for (let grew = removed.size > 0; grew;) {
      grew = false;
      for (const o of scene.objects) if (o.parent && removed.has(o.parent) && !removed.has(o.id)) { removed.add(o.id); grew = true; }
    }
    if (removed.size) scene.objects = scene.objects.filter(o => !removed.has(o.id));
  }
  p.meta.version = PROJECT_VERSION;
  return p;
}
