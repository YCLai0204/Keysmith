import { defineConfig } from 'vite';

export default defineConfig({
  // 使用相對路徑，讓 build 出來的檔案可以直接放在任何資料夾開啟
  base: './',
  server: {
    // .tmp 放測試腳本、截圖、測試用瀏覽器的資料，不需要監看；
    // 監看到被瀏覽器鎖住的檔案會讓開發伺服器直接當掉
    watch: { ignored: ['**/.tmp/**'] },
  },
});
