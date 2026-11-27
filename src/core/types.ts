/**
 * 謎題專案的資料格式。編輯器產生這份資料，播放器讀取並執行。
 * 這裡只有純資料型別，不依賴任何畫面 / 3D 程式。
 */

export type Vec3 = [number, number, number];
export type Color = [r: number, g: number, b: number];

/** 白天、黃昏、夜晚 */
export type TimeKey = 'day' | 'dusk' | 'night';

/**
 * 可互動物件 + 擺飾（窗戶、邊桌、地毯、線索文字）；擺飾也能移動，但玩家點了不會有反應。
 * letter = 信封（劇情、通關），note = 手寫紙條（message 用手寫字寫在紙上，點了拿起來看；給玩家的提示請用房間的 hints），flashlight = 手電筒（撿起來後可以照出隱藏的字），
 * lighter = 打火機（撿起來後可以點燭台），
 * hotspot = 暗格（和線索文字一樣貼在任何表面上；玩家點開後拿到 gives 的道具、看到 message；
 *           props.look = 'panel' 小木板 / 'button' 小按鈕 / 'hidden' 看不出來，props.size = 邊長；一開始是 closed，點開後是 open），
 * desk = 書桌（中間的抽屜可以上鎖，打開時往前拉出來；放進去的東西在抽屜裡，跟著抽屜一起動），
 * 木箱、櫃子、保險箱、門的 props.skin = 外觀風格（見 objects/skins.ts），
 * candle = 燭台（會照亮周圍；props.arms = '1' 或 '3' 支蠟燭；props.lit = '0' 表示沒點火；
 *          有 requires 時一開始沒點火，玩家用那個打火機點了才亮，點著 = 狀態 open）、
 * part = 零件（一片黃銅拼圖，名稱由建造者自己取；撿起來放進背包，可以和別的道具組合（Project.combos），
 *        也可以當成打開東西要用的道具）。
 * armchair 扶手椅、sofa 沙發、coffeetable 圓咖啡桌、vase 花瓶、nightstand 床頭櫃、chair 高背木椅、mantelclock 座鐘、bust 半身像：
 *        現成模型做的擺飾（objects/decor.ts）；咖啡桌、床頭櫃的桌面上可以放小東西（parent = 桌子）。
 * bed 床、tv 老電視、grandclock 落地鐘、oillamp 油燈、basket 藤籃、suitcase 復古皮箱、chalkboard 立式黑板、stool 吧台椅、
 * barrel 酒桶、crate 木條箱：第二批現成模型的擺飾；落地鐘和座鐘一樣可以設定指針時間、設成玩家可以轉，酒桶、木條箱的蓋子上可以放小東西。
 * schooldesk 課桌、schoolchair 課椅、medkit 醫藥箱、screen 屏風、teatable 茶几、lantern 提燈、boombox 手提音響、
 * photoframe 相框、magnifier 放大鏡、ukulele 烏克麗麗：第三批現成模型的擺飾；課桌、茶几上面可以放小東西。
 * trinket 小東西：可以撿起來的道具，樣子可以選懷錶、硬幣、卡片、齒輪、電池、寶石（props.look，見 core/items.ts 的 TRINKETS）。
 */
export type ObjectKind =
  | 'chest' | 'safe' | 'cabinet' | 'desk' | 'key' | 'flashlight' | 'lighter' | 'door' | 'stairs' | 'letter' | 'note'
  | 'window' | 'table' | 'rug' | 'clue' | 'hotspot' | 'bookshelf' | 'painting' | 'clock' | 'plant' | 'button' | 'candle' | 'part'
  | 'armchair' | 'sofa' | 'coffeetable' | 'vase' | 'nightstand' | 'chair' | 'mantelclock' | 'bust'
  | 'bed' | 'tv' | 'grandclock' | 'oillamp' | 'basket' | 'suitcase' | 'chalkboard' | 'stool' | 'barrel' | 'crate'
  | 'schooldesk' | 'schoolchair' | 'medkit' | 'screen' | 'teatable' | 'lantern' | 'boombox' | 'photoframe' | 'magnifier' | 'ukulele' | 'trinket';

/** 「小東西」的樣子（也是撿起來後背包裡的圖示） */
export type TrinketLook = 'watch' | 'coin' | 'card' | 'gear' | 'battery' | 'gem';

/** 所有鎖共用的欄位 */
interface LockBase {
  /** 編輯器裡的答案；匯出遊戲時清空，改存下面的雜湊值（core/locks.ts 的 hideAnswers） */
  answer: string;
  /** SHA-256(salt + 整理過的答案)，匯出的遊戲才有 */
  answerHash?: string;
  salt?: string;
  wrongMessage?: string;
}

/** 數字轉盤（3~6 位） */
export interface NumberLock extends LockBase { type: 'number'; digits: number }
/** 日期轉盤：md = 月日（4 位，例如生日 0315），ymd = 年月日（8 位）；answer 只存數字 */
export interface DateLock extends LockBase { type: 'date'; format: 'md' | 'ymd' }
/** 字母轉盤（A~Z，2~8 個字母） */
export interface LetterLock extends LockBase { type: 'letters'; length: number }
/** 文字密碼：玩家自己打字（不分大小寫、全形半形、空格） */
export interface TextLock extends LockBase { type: 'text'; placeholder?: string }
/** 顏色轉盤（每格是色塊，2~6 格）；answer 存顏色代號，例如 RGBY（見 core/locks.ts 的 COLORS） */
export interface ColorLock extends LockBase { type: 'colors'; length: number }
/** 符號轉盤（★ ● ▲ ■…，2~6 格）；answer 直接存符號 */
export interface SymbolLock extends LockBase { type: 'symbols'; length: number }
/** 方向鎖：依序按上下左右（3~10 下）；answer 存 U / D / L / R，length 要和答案一樣長（匯出後答案被藏起來，靠它決定要按幾下） */
export interface DirectionLock extends LockBase { type: 'directions'; length: number }

/** 九宮格手勢（像手機解鎖）：answer 是依序連到的點，1~9 從左上往右數，例如 14789；同一個點不能連兩次 */
export interface PatternLock extends LockBase { type: 'pattern' }
/** 保險箱的刻度轉盤：依序轉到 count 個數字（0 ~ ticks-1）；answer 用「-」隔開，例如 30-12-5 */
export interface DialLock extends LockBase { type: 'dial'; count: number; ticks: number }
/** 時鐘鎖：玩家轉時針、分針，調到正確的時間；answer 是 12 小時制的「H:MM」（例如 7:45），分鐘 0 ~ 59（玩家一次轉 1 分鐘） */
export interface ClockLock extends LockBase { type: 'clock' }

/**
 * 按鈕順序：依序按下房間裡的按鈕（button 物件）就會打開，不用輸入密碼；
 * 可以一直按下去，最近按的 length 下剛好是答案就打開（按錯不用重來，所以沒有 wrongMessage）。
 * answer 是按鈕的 id 用「,」隔開（可以重複，例如 紅,藍,紅）；length = 要按幾下；
 * buttons = 用到哪些按鈕（不含順序；匯出後答案被藏起來，靠它知道哪些按鈕算數）
 */
export interface SequenceLock extends LockBase { type: 'sequence'; length: number; buttons?: string[] }

export type LockDef = NumberLock | DateLock | LetterLock | TextLock | ColorLock | SymbolLock | DirectionLock | PatternLock | DialLock | ClockLock | SequenceLock;
export type LockType = LockDef['type'];

export interface ItemDef {
  id: string;
  name: string;
  description: string;
  /**
   * 背包裡的圖示；flashlight 的道具選取時會變成「打開手電筒」；magnifier 選取時滑鼠的地方出現放大鏡（很小的字要用它看）；
   * lighter 用了不會消失（可以點很多個燭台），card 也是（門禁卡可以刷很多道門）；part = 零件（拼圖片）；
   * watch、coin、card、gear、battery、gem = 「小東西」的六種樣子（只是樣子不同，用法和鑰匙一樣）
   */
  icon: 'key' | 'flashlight' | 'lighter' | 'part' | 'magnifier' | TrinketLook;
}

/**
 * 道具組合：玩家在背包選了 a 再點 b（或反過來），兩個都不見、換成 result。
 * result 是 project.items 裡的道具，不用放在房間裡（組合出來才拿得到）。
 */
export interface ComboDef {
  id: string;
  a: string;
  b: string;
  result: string;
  /** 組合成功時顯示的字；沒寫就是「組合成功！獲得：…」 */
  message?: string;
}

export interface ObjectDef {
  id: string;
  kind: ObjectKind;
  name: string;
  position: Vec3;
  rotationY?: number;
  /** 放在另一個物件裡（例如鑰匙在箱子裡），position 會變成相對於該物件 */
  parent?: string;
  /** 放在 parent 的「上面」（書桌、櫃子、保險箱這些也能裝東西的家具的頂端），不是裡面：箱子鎖著也拿得到。
   *  只能放上面的家具（桌子、咖啡桌、床頭櫃、書櫃）不用寫 */
  onTop?: boolean;
  /** 掛鐘、座鐘設成玩家可以轉（lock.type = 'clock'）時：轉到正確時間會打開這個物件（它的 id） */
  opens?: string;
  /** 貼在父物件的會動的部分上（例如箱蓋 lidPivot、門板 doorLeaf），跟著一起動 */
  part?: string;
  /** 線索文字貼在表面上時，表面朝外的方向（相對於父物件）；rotationY 則是文字在表面上的旋轉 */
  normal?: Vec3;
  /** 一般不用填，會依下面的設定自動決定（有鎖 → locked，否則 open），見 core/compile.ts；設成 locked 而沒有鎖 = 由進階規則打開 */
  initialState?: string;
  /** 點擊後進入 3D 檢視 */
  inspectable?: boolean;
  /** 數字密碼鎖 */
  lock?: LockDef;
  /**
   * 需要先對它使用這個道具才能打開（燭台：用打火機點火）；空字串表示「要鑰匙但還沒選哪一把」；
   * '*lighter' 表示任何一個打火機都可以（見 core/compile.ts 的 ANY_LIGHTER）
   */
  requires?: string;
  /** 打開時顯示的訊息 */
  openMessage?: string;
  /** 點擊後拿到這個道具，物件本身消失（鑰匙） */
  gives?: string;
  /** 打開後點擊，前往這個場景（門） */
  goto?: string;
  /** 打開後點擊時顯示的文字（信） */
  message?: string;
  /** 點擊後通關，message 當作通關畫面的內容 */
  ending?: boolean;
  /** 物件專屬設定，例如線索文字的內容（hidden: 'light' = 只有手電筒照到才看得到，'tiny' = 字很小，要用放大鏡才看得清楚）；手寫紙條的 mount: 'wall' 代表貼在後牆上；畫框的 image 是上傳的照片 */
  props?: Record<string, string>;
}

/** 地板材質：木地板（深 / 淺）、磁磚、棋盤格磁磚、石板、金屬、地毯 */
export type FloorKind = 'wood' | 'lightwood' | 'tile' | 'checker' | 'stone' | 'metal' | 'carpet' | 'tatami' | 'parquet' | 'terrazzo';
/** 牆面材質：灰泥、石牆、金屬板、壁紙、紅磚、清水模、白磁磚、木牆板、橫木板、和室牆（土牆 + 木柱） */
export type WallKind = 'plaster' | 'stone' | 'metal' | 'wallpaper' | 'brick' | 'concrete' | 'tile' | 'wood' | 'planks' | 'washitsu';
/** 天花板：灰泥、木樑、輕鋼架、木板、紅磚、金屬板、石頭 */
export type CeilingKind = 'plaster' | 'beams' | 'grid' | 'wood' | 'brick' | 'metal' | 'stone';
/** 天花板的燈（scene/ceiling.ts） */
export type LampKind =
  | 'round' | 'pendant' | 'chandelier' | 'ring' | 'panel' | 'tubes' | 'lantern' | 'bulbs' | 'cage' | 'strip' | 'garland' | 'fan';

export interface RoomStyle {
  wall?: Color;
  /** 牆面材質，沒有就是灰泥 */
  wallKind?: WallKind;
  /** 護牆板顏色；null 表示不要護牆板 */
  wainscot?: Color | null;
  /** 地板材質，沒有就是深色木地板 */
  floor?: FloorKind;
  /** 磁磚、地毯、磨石子的顏色 */
  floorColor?: Color;
  /** 天花板，沒有就照牆面（石牆 → 石頭、金屬牆 → 金屬板、其他 → 灰泥） */
  ceiling?: CeilingKind;
  /** 天花板的燈，沒有就是圓形吸頂燈 */
  lamp?: LampKind;
  /** 使用者上傳的後牆圖片（data URL），整面鋪滿，像壁畫一樣 */
  backImage?: string;
}

export interface SceneDef {
  id: string;
  name: string;
  time: TimeKey;
  room: RoomStyle;
  objects: ObjectDef[];
  /** 停電：房間裡的燈都不亮，幾乎什麼都看不到，要用手電筒照 */
  dark?: boolean;
  /** 畫面左右邊的箭頭：往左轉 / 往右轉會到哪個房間（例如同一個房間的另一面牆） */
  exits?: { left?: string; right?: string };
  /** 房間的背景聲，沒有就是安靜 */
  ambience?: Ambience;
  /** 放在哪個大關（資料夾）裡；沒有就是不分大關 */
  chapter?: string;
  /** 這個房間的提示：玩家卡關時按 💡 一個一個看，由模糊排到明確 */
  hints?: string[];
}

/** 大關（資料夾）：把房間分組，只是整理用，不影響遊戲怎麼走 */
export interface ChapterDef {
  id: string;
  /** 可以留空，顯示成「第 1 關」 */
  name: string;
}

/** 背景聲：雨聲、風聲、壁爐的火、時鐘滴答（程式合成，見 ui/sound.ts） */
export type Ambience = 'rain' | 'wind' | 'fire' | 'clock';

/** 當…（觸發）；object.state = 物件變成某個狀態（打開、點著、被拿走…），variable.changed = 變數的值變了 */
export type Trigger =
  | { event: 'object.clicked'; target: string }
  | { event: 'item.used'; item: string; target: string }
  | { event: 'lock.solved'; target: string }
  | { event: 'object.state'; target: string; state: string }
  | { event: 'variable.changed'; name: string }
  /** 把兩個道具組合在一起：a、b 照 id 排序（見 core/compile.ts 的 comboTrigger），誰先選都一樣 */
  | { event: 'items.combined'; a: string; b: string };

/** 變數的比較方式：等於、大於等於、小於等於 */
export type CompareOp = '=' | '>=' | '<=';

/** 如果…（條件） */
export type Condition =
  | { type: 'hasItem'; item: string }
  | { type: 'objectState'; target: string; state: string }
  | { type: 'variable'; name: string; op: CompareOp; value: number };

/** 就…（動作） */
export type Action =
  | { action: 'object.setState'; target: string; state: string }
  | { action: 'inventory.add'; item: string }
  | { action: 'inventory.remove'; item: string }
  | { action: 'ui.message'; text: string }
  | { action: 'scene.goto'; scene: string }
  | { action: 'game.end'; text: string }
  | { action: 'variable.set'; name: string; value: number }
  | { action: 'variable.add'; name: string; value: number };

/** 變數：記一個數字（例如點亮了幾個燭台），一開始是 initial */
export interface VariableDef {
  name: string;
  initial: number;
}

export interface Rule {
  id: string;
  when: Trigger;
  if?: Condition[];
  then: Action[];
}

export interface Project {
  /** version：資料格式版本，舊版專案讀取時會自動升級（core/migrate.ts） */
  meta: {
    title: string;
    startScene: string;
    version?: number;
    /** 編輯器裡按過「知道了」、不再顯示的提醒（提醒的 key） */
    dismissedIssues?: string[];
  };
  items: ItemDef[];
  scenes: SceneDef[];
  /** 進階規則（編輯器的「⚙ 進階規則」），和物件設定自動產生的規則一起執行 */
  rules: Rule[];
  /** 進階規則用的變數；沒有就是沒用到 */
  variables?: VariableDef[];
  /** 大關（資料夾），照順序是第 1 關、第 2 關…；沒有就是房間不分大關 */
  chapters?: ChapterDef[];
  /** 道具組合（例如鑰匙柄 + 鑰匙齒 = 鑰匙）；沒有就是沒用到 */
  combos?: ComboDef[];
}
