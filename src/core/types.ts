/**
 * 謎題專案的資料格式。編輯器產生這份資料，播放器讀取並執行。
 * 這裡只有純資料型別，不依賴任何畫面 / 3D 程式。
 */

export type Vec3 = [number, number, number];
export type Color = [r: number, g: number, b: number];

export type TimeKey = 'day' | 'dusk' | 'night';

/**
 * 可互動物件 + 擺飾（窗戶、邊桌、地毯、線索文字）；擺飾也能移動，但玩家點了不會有反應。
 * letter = 信封（劇情、通關），note = 提示紙條（給玩家的提示）。
 */
export type ObjectKind = 'chest' | 'key' | 'door' | 'letter' | 'note' | 'window' | 'table' | 'rug' | 'clue';

export interface NumberLock {
  type: 'number';
  digits: number;
  answer: string;            // TODO: 匯出 HTML 時改存 hash，避免從原始碼看到答案
  wrongMessage?: string;
}

export type LockDef = NumberLock;

export interface ItemDef {
  id: string;
  name: string;
  description: string;
  icon: 'key';
}

export interface ObjectDef {
  id: string;
  kind: ObjectKind;
  name: string;
  position: Vec3;
  rotationY?: number;
  /** 放在另一個物件裡（例如鑰匙在箱子裡），position 會變成相對於該物件 */
  parent?: string;
  /** 貼在父物件的會動的部分上（例如箱蓋 lidPivot、門板 doorLeaf），跟著一起動 */
  part?: string;
  /** 線索文字貼在表面上時，表面朝外的方向（相對於父物件）；rotationY 則是文字在表面上的旋轉 */
  normal?: Vec3;
  /** 一般不用填，會依下面的設定自動決定（有鎖 → locked，否則 open），見 core/compile.ts */
  initialState?: string;
  /** 點擊後進入 3D 檢視 */
  inspectable?: boolean;
  /** 數字密碼鎖 */
  lock?: LockDef;
  /** 需要先對它使用這個道具才能打開；空字串表示「要鑰匙但還沒選哪一把」 */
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
  /** 物件專屬設定，例如線索文字的內容；提示紙條的 mount: 'wall' 代表貼在後牆上 */
  props?: Record<string, string>;
}

export interface RoomStyle {
  wall?: Color;
  /** 護牆板顏色；null 表示不要護牆板 */
  wainscot?: Color | null;
}

export interface SceneDef {
  id: string;
  name: string;
  time: TimeKey;
  room: RoomStyle;
  objects: ObjectDef[];
}

/** 當…（觸發） */
export type Trigger =
  | { event: 'object.clicked'; target: string }
  | { event: 'item.used'; item: string; target: string }
  | { event: 'lock.solved'; target: string };

/** 如果…（條件） */
export type Condition =
  | { type: 'hasItem'; item: string }
  | { type: 'objectState'; target: string; state: string };

/** 就…（動作） */
export type Action =
  | { action: 'object.setState'; target: string; state: string }
  | { action: 'inventory.add'; item: string }
  | { action: 'inventory.remove'; item: string }
  | { action: 'ui.message'; text: string }
  | { action: 'scene.goto'; scene: string }
  | { action: 'game.end'; text: string };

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
  rules: Rule[];
}
