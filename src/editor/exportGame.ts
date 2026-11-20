import { hideAnswers } from '../core/locks';
import type { Project } from '../core/types';
import { MODEL_DECOR, isModelDecor } from '../objects/decor';

/** 遊戲檔範本的位置與佔位文字（和 tools/standalonePlugin.ts 一致） */
const TEMPLATE_URL = './__keysmith/player.html';
const PLACEHOLDER = { data: '__KEYSMITH_DATA__', quality: '__KEYSMITH_QUALITY__' };

export type ExportQuality = 'low' | 'high';

/**
 * 產生可以直接打開玩的遊戲檔（單一 HTML）：
 * 播放器範本 + 謎題資料（密碼換成雜湊值、整份資料編碼，打開原始碼也不會直接看到內容）。
 */
export async function buildGameHtml(project: Project, quality: ExportQuality): Promise<string> {
  const res = await fetch(TEMPLATE_URL, { cache: 'no-store' });
  if (!res.ok) throw new Error(`無法取得遊戲範本（${res.status}）`);
  const template = await res.text();
  if (!template.includes(PLACEHOLDER.data)) throw new Error('遊戲範本格式不對');

  const data: Project = hideAnswers(JSON.parse(JSON.stringify(project)) as Project);
  delete data.meta.dismissedIssues;     // 編輯器自己用的資料，玩家不需要
  const json = JSON.stringify(data);
  const base64 = toBase64(new TextEncoder().encode(json));

  // 現成模型的家具（沙發、花瓶…）只放這個謎題有用到的，遊戲檔小很多；其他模型（木箱、盆栽、背包裡的打火機…）都留著
  const decorModels = new Set<string>(Object.values(MODEL_DECOR).map(m => m.model));
  const used = new Set<string>(project.scenes.flatMap(s => s.objects).filter(o => isModelDecor(o.kind)).map(o => MODEL_DECOR[o.kind as keyof typeof MODEL_DECOR].model));
  const stripped = template.replace(/<script type="application\/octet-stream" data-keysmith-model="([\w-]+)">[^<]*<\/script>\n?/g,
    (block, name: string) => (decorModels.has(name) && !used.has(name) ? '' : block));

  return stripped
    .replace(PLACEHOLDER.data, () => base64)
    .replace(PLACEHOLDER.quality, quality)
    .replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(project.meta.title || '謎題')}</title>`);
}

/** 讓瀏覽器下載文字檔 */
export function download(filename: string, text: string, type: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** 檔名不能有的字元換成底線 */
export const safeFileName = (name: string) => (name.trim() || '謎題').replace(/[\\/:*?"<>|]/g, '_');

/** 中文要先轉成位元組再編碼；分段處理，資料很大時也不會出錯 */
function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
