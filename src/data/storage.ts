import type { Project } from '../core/types';
import { parseProject } from '../core/validate';

/** 編輯中的專案存在瀏覽器裡（localStorage），重新整理或按「試玩」後都還在 */
const PROJECT_KEY = 'keysmith.project';

export function loadProject(): Project | null {
  try {
    const text = localStorage.getItem(PROJECT_KEY);
    return text ? parseProject(JSON.parse(text)) : null;
  } catch {
    return null;
  }
}

/** 回傳是否儲存成功（無痕模式或空間不足時會失敗） */
export function saveProject(project: Project): boolean {
  try {
    localStorage.setItem(PROJECT_KEY, JSON.stringify(project));
    return true;
  } catch {
    return false;
  }
}
