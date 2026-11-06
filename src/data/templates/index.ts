import type { Project } from '../../core/types';
import { sampleProject } from '../sampleProject';
import { birthdayTemplate } from './birthday';
import midnightStudy from './midnightStudy.json';
import { showcaseTemplate } from './showcase';

/** 「新專案」可以選的起點；make() 每次都回傳一份新的複本 */
export interface Template {
  id: string;
  icon: string;
  name: string;
  desc: string;
  make(): Project;
}

const copy = (p: Project): Project => JSON.parse(JSON.stringify(p)) as Project;

export const TEMPLATES: Template[] = [
  { id: 'sample', icon: '🗝️', name: '第一個謎題', desc: '兩個房間、一把鑰匙，最簡單的範例（約 1 分鐘）', make: () => copy(sampleProject) },
  { id: 'birthday', icon: '🎂', name: '生日驚喜盒', desc: '把日期和卡片改成自己的，就能送給壽星（約 2 分鐘）', make: () => copy(birthdayTemplate) },
  { id: 'midnight', icon: '🕯️', name: '經典密室：午夜書房之謎', desc: '三個房間、四道鎖，有陷阱數字（約 10 分鐘）', make: () => copy(midnightStudy as unknown as Project) },
  { id: 'showcase', icon: '🧪', name: '機關展示館（測試用）', desc: '4 個大關、26 個房間：每間一種機關（含進階規則示範），答案直接寫在牆上；最後一關把每種物件的每個外觀都擺出來；左右箭頭換房間', make: () => copy(showcaseTemplate) },
];
