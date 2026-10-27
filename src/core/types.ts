/**
 * 謎題專案的資料格式。編輯器產生這份資料，播放器讀取並執行。
 * 這裡只有純資料型別，不依賴任何畫面 / 3D 程式。
 */

export type Vec3 = [number, number, number];
export type Color = [r: number, g: number, b: number];

export type TimeKey = 'day' | 'dusk' | 'night';

export type ObjectKind = 'chest' | 'key' | 'door' | 'letter';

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
  initialState: string;
  /** 點擊後進入 3D 檢視 */
  inspectable?: boolean;
  lock?: LockDef;
  /** 物件專屬設定，例如箱底刻的線索文字 */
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
  meta: { title: string; startScene: string };
  items: ItemDef[];
  scenes: SceneDef[];
  rules: Rule[];
}
