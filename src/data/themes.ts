import type { CeilingKind, FloorKind, LampKind, ObjectKind, RoomStyle, TimeKey, WallKind } from '../core/types';

// 主題是純資料（編輯器的「套用主題」和模板「機關展示館」的主題房間共用）；比較房間是不是某個主題在 editor/themes.ts

/** 房間主題：一鍵套用地板、牆面、護牆板、天花板、燈與時間，以及門窗、家具的外觀；套用後還是可以再個別調整 */
export interface Theme {
  id: string;
  name: string;
  icon: string;
  room: RoomStyle;
  time: TimeKey;
  /** 房間裡各種物件要換成的外觀風格（objects/skins.ts 的 id）；沒寫的種類換回原本的樣子 */
  skins: Partial<Record<ObjectKind, string>>;
}

/** 每個主題都有自己的牆、地板、天花板和燈，不只是換顏色 */
export const THEMES: Theme[] = [
  // 清水模牆、淺色木地板、三盞黑色吊燈，沒有護牆板和線板
  { id: 'apartment', name: '現代公寓', icon: '🏙️', time: 'day',
    room: { wallKind: 'concrete', wall: [196, 194, 188], wainscot: null, floor: 'lightwood', ceiling: 'plaster', lamp: 'pendant' },
    skins: { chest: 'light', cabinet: 'white', table: 'light', desk: 'light', bookshelf: 'white', stairs: 'light', door: 'white', safe: 'gray', painting: 'black', plant: 'white', candle: 'silver', rug: 'gray',
      sofa: 'gray', armchair: 'gray', chair: 'white', nightstand: 'white', vase: 'white',
      grandclock: 'white', oillamp: 'silver', basket: 'white', suitcase: 'black', chalkboard: 'white', stool: 'black', barrel: 'light', crate: 'white',
      schooldesk: 'white', schoolchair: 'gray', teatable: 'black', lantern: 'black', boombox: 'black' } },
  // 原本的樣子：灰泥牆、深色護牆板、木地板、圓形吸頂燈
  { id: 'oldhouse', name: '獨棟老宅', icon: '🏚️', time: 'dusk', room: { wall: [150, 168, 148], wainscot: [70, 45, 30], floor: 'wood' },
    skins: {} },
  // 磨石子地板、吊下來的日光燈管
  { id: 'school', name: '校園', icon: '🏫', time: 'day',
    room: { wall: [214, 226, 206], wainscot: [150, 110, 70], floor: 'terrazzo', ceiling: 'plaster', lamp: 'tubes' },
    skins: { chest: 'light', cabinet: 'light', table: 'light', desk: 'light', bookshelf: 'light', stairs: 'light', window: 'green', painting: 'wood', rug: 'green',
      sofa: 'green', armchair: 'green', chair: 'light', nightstand: 'light', vase: 'green',
      grandclock: 'light', suitcase: 'brown', chalkboard: 'light', stool: 'light', barrel: 'light',
      schooldesk: 'light', teatable: 'light', lantern: 'walnut' } },
  // 石牆、石板地、木樑、鐵圈蠟燭吊燈
  { id: 'castle', name: '中世紀古堡', icon: '🏰', time: 'night',
    room: { wallKind: 'stone', wall: [140, 130, 115], wainscot: null, floor: 'stone', ceiling: 'beams', lamp: 'ring' },
    skins: { chest: 'walnut', cabinet: 'walnut', table: 'walnut', desk: 'walnut', bookshelf: 'walnut', stairs: 'walnut', clock: 'black', door: 'walnut', safe: 'black', window: 'black', candle: 'iron',
      sofa: 'red', armchair: 'red', vase: 'terracotta',
      oillamp: 'iron', basket: 'dark', suitcase: 'brown', chalkboard: 'walnut', stool: 'walnut', barrel: 'walnut', crate: 'walnut',
      schooldesk: 'walnut', teatable: 'black', lantern: 'black', boombox: 'black' } },
  // 金屬牆、金屬地板、LED 燈條
  { id: 'space', name: '太空站', icon: '🚀', time: 'night',
    room: { wallKind: 'metal', wall: [150, 160, 172], wainscot: null, floor: 'metal', ceiling: 'metal', lamp: 'strip' },
    skins: { chest: 'steel', cabinet: 'steel', table: 'steel', desk: 'steel', bookshelf: 'steel', stairs: 'steel', door: 'black', safe: 'gray', window: 'steel', painting: 'silver', plant: 'white', candle: 'silver', rug: 'gray',
      sofa: 'gray', armchair: 'gray', chair: 'black', nightstand: 'white', vase: 'white', bust: 'black',
      grandclock: 'black', oillamp: 'silver', basket: 'black', suitcase: 'black', chalkboard: 'black', stool: 'black', barrel: 'black', crate: 'black',
      schooldesk: 'black', schoolchair: 'gray', teatable: 'black', lantern: 'black', boombox: 'white' } },
  // 條紋壁紙、地毯、彩旗燈串
  { id: 'party', name: '生日派對', icon: '🎉', time: 'dusk',
    room: { wallKind: 'wallpaper', wall: [240, 206, 214], wainscot: [215, 210, 200], floor: 'carpet', floorColor: [150, 92, 110], ceiling: 'plaster', lamp: 'garland' },
    skins: { chest: 'red', cabinet: 'white', table: 'white', desk: 'white', bookshelf: 'white', stairs: 'white', door: 'white', safe: 'red', plant: 'white', candle: 'gold', rug: 'beige', clock: 'gold',
      sofa: 'red', armchair: 'mustard', chair: 'white', nightstand: 'white', vase: 'blue',
      grandclock: 'white', basket: 'white', suitcase: 'red', chalkboard: 'white', stool: 'white', barrel: 'light', crate: 'white',
      schooldesk: 'white', schoolchair: 'yellow', teatable: 'red', lantern: 'red', boombox: 'red' } },
  // 整面木牆板、人字拼木地板、黃銅古典吊燈
  { id: 'library', name: '圖書館', icon: '📚', time: 'dusk',
    room: { wallKind: 'wood', wall: [104, 66, 40], wainscot: null, floor: 'parquet', ceiling: 'plaster', lamp: 'chandelier' },
    skins: { chest: 'walnut', cabinet: 'walnut', table: 'walnut', desk: 'walnut', bookshelf: 'walnut', stairs: 'walnut', door: 'walnut', window: 'wood', painting: 'gold', clock: 'gold',
      candle: 'brass', rug: 'green', sofa: 'green', armchair: 'green', chair: 'walnut', vase: 'green',
      basket: 'dark', suitcase: 'brown', chalkboard: 'walnut', stool: 'walnut', barrel: 'walnut', crate: 'walnut',
      schooldesk: 'walnut', schoolchair: 'green', lantern: 'walnut' } },
  // 白磁磚牆（一排藍綠色磁磚）、亮面地磚、輕鋼架天花板、平板燈
  { id: 'hospital', name: '醫院', icon: '🏥', time: 'day',
    room: { wallKind: 'tile', wall: [232, 238, 236], wainscot: null, floor: 'tile', floorColor: [200, 208, 210], ceiling: 'grid', lamp: 'panel' },
    skins: { chest: 'white', cabinet: 'white', table: 'white', desk: 'white', bookshelf: 'white', stairs: 'white', door: 'white', safe: 'gray', window: 'white', painting: 'silver',
      plant: 'white', candle: 'silver', rug: 'gray', sofa: 'blue', armchair: 'blue', chair: 'white', nightstand: 'white',
      grandclock: 'white', oillamp: 'silver', basket: 'white', suitcase: 'blue', chalkboard: 'white', stool: 'white', barrel: 'light', crate: 'white',
      schooldesk: 'white', schoolchair: 'gray', teatable: 'light', boombox: 'white' } },
  // 暗紅磚牆、紅磚天花板、石板地、鐵網工作燈
  { id: 'cellar', name: '地下酒窖', icon: '🍷', time: 'night',
    room: { wallKind: 'brick', wall: [118, 72, 54], wainscot: null, floor: 'stone', floorColor: [110, 104, 96], ceiling: 'brick', lamp: 'cage' },
    skins: { chest: 'walnut', cabinet: 'walnut', table: 'walnut', desk: 'walnut', bookshelf: 'walnut', stairs: 'walnut', door: 'walnut', safe: 'black', window: 'black', clock: 'black',
      painting: 'wood', candle: 'iron', rug: 'red', sofa: 'red', armchair: 'red', chair: 'walnut', vase: 'terracotta', bust: 'black',
      oillamp: 'iron', basket: 'dark', suitcase: 'brown', chalkboard: 'walnut', stool: 'walnut', crate: 'walnut',
      schooldesk: 'walnut', teatable: 'black', lantern: 'black', boombox: 'black' } },
  // 淺藍色橫木板牆、木板天花板、吊扇燈
  { id: 'beach', name: '海邊小屋', icon: '🏖️', time: 'day',
    room: { wallKind: 'planks', wall: [200, 222, 230], wainscot: null, floor: 'lightwood', ceiling: 'wood', lamp: 'fan' },
    skins: { chest: 'white', cabinet: 'white', table: 'white', desk: 'white', bookshelf: 'white', stairs: 'light', door: 'blue', window: 'white', painting: 'wood', candle: 'silver',
      plant: 'white', rug: 'beige', sofa: 'blue', armchair: 'blue', chair: 'white', nightstand: 'white', vase: 'blue',
      grandclock: 'white', oillamp: 'silver', suitcase: 'blue', chalkboard: 'white', stool: 'white', barrel: 'light', crate: 'white',
      schooldesk: 'white', schoolchair: 'yellow', teatable: 'light', boombox: 'blue' } },
  // 砂土牆配木柱、榻榻米、木板天花板、紙燈籠
  { id: 'japanese', name: '和風小屋', icon: '🏯', time: 'dusk',
    room: { wallKind: 'washitsu', wall: [222, 204, 170], wainscot: null, floor: 'tatami', ceiling: 'wood', lamp: 'lantern' },
    skins: { chest: 'light', cabinet: 'light', table: 'light', desk: 'light', bookshelf: 'light', stairs: 'light', door: 'wood', window: 'wood', painting: 'black', clock: 'black',
      candle: 'iron', plant: 'black', rug: 'beige', armchair: 'mustard', chair: 'light', nightstand: 'light', vase: 'black',
      grandclock: 'light', oillamp: 'iron', suitcase: 'brown', chalkboard: 'light', stool: 'light', barrel: 'light',
      schooldesk: 'light' } },
  // 紅磚牆、黑白格地磚、復古燈泡
  { id: 'cafe', name: '咖啡廳', icon: '☕', time: 'dusk',
    room: { wallKind: 'brick', wall: [168, 86, 60], wainscot: null, floor: 'checker', floorColor: [226, 218, 200], ceiling: 'plaster', lamp: 'bulbs' },
    skins: { chest: 'walnut', cabinet: 'black', table: 'black', desk: 'walnut', bookshelf: 'black', stairs: 'walnut', door: 'black', window: 'black', painting: 'black', clock: 'copper',
      candle: 'brass', rug: 'red', sofa: 'red', armchair: 'mustard', chair: 'black', vase: 'green',
      grandclock: 'black', oillamp: 'copper', basket: 'dark', suitcase: 'brown', chalkboard: 'black', stool: 'black', barrel: 'walnut', crate: 'walnut',
      schooldesk: 'walnut', schoolchair: 'red', teatable: 'black', lantern: 'black', boombox: 'red' } },
];

export const FLOOR_LABEL: Record<FloorKind, string> = {
  wood: '深色木地板', lightwood: '淺色木地板', parquet: '人字拼木地板', tile: '磁磚', checker: '黑白格磁磚', terrazzo: '磨石子',
  tatami: '榻榻米', stone: '石板', metal: '金屬板', carpet: '地毯',
};
export const WALL_LABEL: Record<WallKind, string> = {
  plaster: '灰泥', wallpaper: '條紋壁紙', concrete: '清水模', brick: '紅磚', stone: '石牆', tile: '白磁磚',
  wood: '木牆板', planks: '橫木板', washitsu: '和室牆（土牆配木柱）', metal: '金屬板',
};
export const CEILING_LABEL: Record<CeilingKind, string> = {
  plaster: '灰泥', beams: '灰泥加木樑', wood: '木板', grid: '輕鋼架（辦公室那種方格）', brick: '紅磚', stone: '石頭', metal: '金屬板',
};
export const LAMP_LABEL: Record<LampKind, string> = {
  round: '圓形吸頂燈', pendant: '黑色吊燈（三盞）', chandelier: '黃銅古典吊燈', ring: '鐵圈蠟燭吊燈', panel: '平板燈（白天也亮）',
  tubes: '日光燈管（白天也亮）', lantern: '紙燈籠', bulbs: '復古燈泡', cage: '鐵網工作燈', strip: 'LED 燈條（白天也亮）',
  garland: '派對彩旗燈串', fan: '吊扇燈',
};
