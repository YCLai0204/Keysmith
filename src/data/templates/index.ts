import type { Project } from '../../core/types';
import { sampleProject } from '../sampleProject';
import { birthdayTemplate } from './birthday';
import midnightStudy from './midnightStudy.json';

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
];
