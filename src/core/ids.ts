/** 產生不會重複的 id，例如 obj_lq3k9a2f */
export function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
