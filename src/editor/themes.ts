import type { RoomStyle } from '../core/types';
import { THEMES } from '../data/themes';
import { ceilingOf } from '../scene/room';

export { THEMES, FLOOR_LABEL, WALL_LABEL, CEILING_LABEL, LAMP_LABEL } from '../data/themes';
export type { Theme } from '../data/themes';

/** 目前的房間外觀是不是剛好等於某個主題 */
export function matchTheme(room: RoomStyle): string | null {
  const me = JSON.stringify(normalize(room));
  return THEMES.find(t => JSON.stringify(normalize(t.room)) === me)?.id ?? null;
}

/** 沒填的欄位換成預設值，才能比較兩個房間外觀是否相同 */
function normalize(r: RoomStyle) {
  return {
    wall: r.wall ?? null, wallKind: r.wallKind ?? 'plaster', wainscot: r.wainscot === undefined ? 'default' : r.wainscot,
    floor: r.floor ?? 'wood', floorColor: r.floorColor ?? null, ceiling: ceilingOf(r), lamp: r.lamp ?? 'round',
  };
}
