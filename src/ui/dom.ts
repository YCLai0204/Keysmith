/** 依 id 取得頁面元素（index.html 中一定存在的元素） */
export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
