import { migrateProject } from '../../core/migrate';
import type { Project } from '../../core/types';
import { classroomTemplate } from './classroom';
import { clockShopTemplate } from './clockShop';
import { confessionTemplate } from './confession';
import midnightStudy from './midnightStudy.json';
import { museumTemplate } from './museum';
import { showcaseTemplate } from './showcase';

/** 「新專案」可以選的起點；make() 每次都回傳一份新的複本 */
export interface Template {
  id: string;
  icon: string;
  name: string;
  desc: string;
  make(): Project;
}

/** 複製一份，並升級成目前的資料格式（模板寫的是當時的版本，例如 v5 才把箱子裡的東西放到底板上） */
const copy = (p: Project): Project => migrateProject(JSON.parse(JSON.stringify(p)) as Project);

export const TEMPLATES: Template[] = [
  { id: 'confession', icon: '💌', name: '告白密室', desc: '兩個房間：把合照、日期、名字和信改成你們的，拼好愛心鑰匙才能讀到告白（約 5 分鐘）', make: () => copy(confessionTemplate) },
  { id: 'classroom', icon: '🏫', name: '課堂闖關', desc: '三關三道題（數學、國語、自然），老師把題目和答案換成自己的就能上課用（約 5 分鐘）', make: () => copy(classroomTemplate) },
  { id: 'clockshop', icon: '🕰️', name: '老鐘錶店', desc: '店面和工作室各兩面牆＋停電的閣樓：放大鏡找小字、轉時鐘、照價錢排順序、拼鑰匙和手電筒、點燭台，最後湊齊四張修理單打開保管箱，還藏著一個彩蛋（約 20～40 分鐘）', make: () => copy(clockShopTemplate) },
  { id: 'museum', icon: '🏛️', name: '深夜博物館', desc: '大廳兩面牆、展廳兩面牆、警衛室＋停電的天象廳：算門票錢、照年代排文物、放大鏡找畫家簽名、照巡邏路線走方向鎖、手電筒照星座，最後湊齊三個齒輪讓天文鐘轉起來，把夜之星放回展示櫃，還藏著一個彩蛋（約 25～35 分鐘）', make: () => copy(museumTemplate) },
  { id: 'midnight', icon: '🕯️', name: '經典密室：午夜書房之謎', desc: '三個房間、四道鎖，有陷阱數字（約 10 分鐘）', make: () => copy(midnightStudy as unknown as Project) },
  { id: 'showcase', icon: '🧪', name: '機關展示館（測試用）', desc: '7 個大關、53 個房間（另有目錄）：每間一種機關（含道具組合、進階規則示範），答案直接寫在牆上；物件和家具展示把每種外觀都擺出來，最後一關每個主題一間；左右箭頭換房間', make: () => copy(showcaseTemplate) },
];
