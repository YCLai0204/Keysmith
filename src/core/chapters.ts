import type { ChapterDef, Project, SceneDef } from './types';

/**
 * 大關（資料夾）：把房間分組，房間自動編號成「1-1、1-2、2-1…」。
 * 只是整理用，不影響遊戲怎麼走（房間還是靠門和左右轉向相通）。
 */

/** 房間的編號，例如第 1 關第 2 間 = 「1-2」；沒有放進大關的房間沒有編號 */
export function sceneNumber(p: Project, s: SceneDef): string {
  const ci = (p.chapters ?? []).findIndex(c => c.id === s.chapter);
  if (ci < 0) return '';
  return `${ci + 1}-${p.scenes.filter(x => x.chapter === s.chapter).indexOf(s) + 1}`;
}

/** 給人看的房間名稱：有編號就加在前面，例如「1-2 書房」 */
export function sceneLabel(p: Project, s: SceneDef): string {
  const n = sceneNumber(p, s);
  const name = s.name || '（未命名）';
  return n ? `${n} ${name}` : name;
}

/** 大關的標題，例如「第 1 關・密碼鎖」 */
export function chapterLabel(p: Project, c: ChapterDef): string {
  const i = (p.chapters ?? []).indexOf(c) + 1;
  return c.name ? `第 ${i} 關・${c.name}` : `第 ${i} 關`;
}

/** 依大關分組（照大關的順序），不在任何大關裡的房間放最後（chapter = null） */
export function groupScenes(p: Project): { chapter: ChapterDef | null; scenes: SceneDef[] }[] {
  const chapters = p.chapters ?? [];
  const ids = new Set(chapters.map(c => c.id));
  const groups: { chapter: ChapterDef | null; scenes: SceneDef[] }[] = chapters.map(c => ({ chapter: c, scenes: p.scenes.filter(s => s.chapter === c.id) }));
  const loose = p.scenes.filter(s => !s.chapter || !ids.has(s.chapter));
  if (loose.length) groups.push({ chapter: null, scenes: loose });
  return groups;
}

/** 把房間移到某個大關（chapterId 空的 = 不分大關），排在那一關的最後面 */
export function moveSceneToChapter(p: Project, sceneId: string, chapterId: string | undefined) {
  const i = p.scenes.findIndex(s => s.id === sceneId);
  if (i < 0) return;
  const [scene] = p.scenes.splice(i, 1);
  if (chapterId) scene.chapter = chapterId; else delete scene.chapter;
  let at = -1;
  p.scenes.forEach((s, j) => { if ((s.chapter ?? '') === (chapterId ?? '')) at = j; });
  p.scenes.splice(at < 0 ? p.scenes.length : at + 1, 0, scene);
}

/** 把房間移到另一個房間的前面（after = false）或後面，並換到那個房間所在的大關（拖曳排順序用） */
export function moveSceneNextTo(p: Project, sceneId: string, targetId: string, after: boolean) {
  if (sceneId === targetId) return;
  const i = p.scenes.findIndex(s => s.id === sceneId);
  const target = p.scenes.find(s => s.id === targetId);
  if (i < 0 || !target) return;
  const [scene] = p.scenes.splice(i, 1);
  if (target.chapter) scene.chapter = target.chapter; else delete scene.chapter;
  p.scenes.splice(p.scenes.indexOf(target) + (after ? 1 : 0), 0, scene);
}

/** 在同一個大關裡往前（-1）或往後（+1）移一格，編號跟著變 */
export function shiftScene(p: Project, sceneId: string, dir: -1 | 1) {
  const scene = p.scenes.find(s => s.id === sceneId);
  if (!scene) return;
  const same = p.scenes.filter(s => (s.chapter ?? '') === (scene.chapter ?? ''));
  const other = same[same.indexOf(scene) + dir];
  if (!other) return;
  const a = p.scenes.indexOf(scene), b = p.scenes.indexOf(other);
  [p.scenes[a], p.scenes[b]] = [p.scenes[b], p.scenes[a]];
}
