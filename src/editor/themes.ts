import type { FloorKind, ObjectKind, RoomStyle, TimeKey, WallKind } from '../core/types';

/** 房間主題：一鍵套用地板、牆面、護牆板與時間，以及門窗、家具的外觀；套用後還是可以再個別調整 */
export interface Theme {
  id: string;
  name: string;
  icon: string;
  room: RoomStyle;
  time: TimeKey;
  /** 房間裡各種物件要換成的外觀風格（objects/skins.ts 的 id）；沒寫的種類換回原本的樣子 */
  skins: Partial<Record<ObjectKind, string>>;
}

export const THEMES: Theme[] = [
  { id: 'apartment', name: '現代公寓', icon: '🏙️', time: 'day', room: { wall: [236, 234, 228], wainscot: null, floor: 'lightwood' },
    skins: { chest: 'light', cabinet: 'white', table: 'light', desk: 'light', bookshelf: 'white', stairs: 'light', clock: 'white', door: 'white', safe: 'gray', painting: 'black', plant: 'white', candle: 'silver', rug: 'gray' } },
  { id: 'oldhouse', name: '獨棟老宅', icon: '🏚️', time: 'dusk', room: { wall: [150, 168, 148], wainscot: [70, 45, 30], floor: 'wood' },
    skins: {} },
  { id: 'school', name: '校園', icon: '🏫', time: 'day', room: { wall: [214, 226, 206], wainscot: [150, 110, 70], floor: 'checker', floorColor: [222, 220, 208] },
    skins: { chest: 'light', cabinet: 'light', table: 'light', desk: 'light', bookshelf: 'light', stairs: 'light', clock: 'light', window: 'green', painting: 'wood', rug: 'green' } },
  { id: 'castle', name: '中世紀古堡', icon: '🏰', time: 'night', room: { wallKind: 'stone', wall: [140, 130, 115], wainscot: null, floor: 'stone' },
    skins: { chest: 'walnut', cabinet: 'walnut', table: 'walnut', desk: 'walnut', bookshelf: 'walnut', stairs: 'walnut', clock: 'walnut', door: 'walnut', safe: 'black', window: 'black', candle: 'iron' } },
  { id: 'space', name: '太空站', icon: '🚀', time: 'night', room: { wallKind: 'metal', wall: [150, 160, 172], wainscot: null, floor: 'metal' },
    skins: { chest: 'steel', cabinet: 'steel', table: 'steel', desk: 'steel', bookshelf: 'steel', stairs: 'steel', clock: 'steel', door: 'black', safe: 'gray', window: 'steel', painting: 'silver', plant: 'white', candle: 'silver', rug: 'gray' } },
  { id: 'party', name: '生日派對', icon: '🎉', time: 'dusk', room: { wallKind: 'wallpaper', wall: [240, 206, 214], wainscot: [215, 210, 200], floor: 'carpet', floorColor: [150, 92, 110] },
    skins: { chest: 'red', cabinet: 'white', table: 'white', desk: 'white', bookshelf: 'white', stairs: 'white', clock: 'white', door: 'white', safe: 'red', plant: 'white', candle: 'gold', rug: 'beige' } },
];

/** 目前的房間外觀是不是剛好等於某個主題 */
export function matchTheme(room: RoomStyle): string | null {
  const me = JSON.stringify(normalize(room));
  return THEMES.find(t => JSON.stringify(normalize(t.room)) === me)?.id ?? null;
}

/** 沒填的欄位換成預設值，才能比較兩個房間外觀是否相同 */
function normalize(r: RoomStyle) {
  return {
    wall: r.wall ?? null, wallKind: r.wallKind ?? 'plaster', wainscot: r.wainscot === undefined ? 'default' : r.wainscot,
    floor: r.floor ?? 'wood', floorColor: r.floorColor ?? null,
  };
}

export const FLOOR_LABEL: Record<FloorKind, string> = {
  wood: '深色木地板', lightwood: '淺色木地板', tile: '磁磚', checker: '黑白格磁磚', stone: '石板', metal: '金屬板', carpet: '地毯',
};
export const WALL_LABEL: Record<WallKind, string> = { plaster: '灰泥', stone: '石牆', metal: '金屬板', wallpaper: '壁紙' };
