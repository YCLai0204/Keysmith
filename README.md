# 鑰匠工坊 Keysmith

讓沒有程式背景的人也能在網頁上做出密室逃脫遊戲的製作工具。完整企劃請見 [PROJECT_PLAN.md](PROJECT_PLAN.md)。

## 執行方式

需要先安裝 [Node.js](https://nodejs.org/)（18 以上）。

```bash
npm install      # 第一次執行前安裝套件
npm run dev      # 啟動開發伺服器，瀏覽器打開 http://localhost:5173
npm run build    # 產出正式版到 dist/
```

打開網址就是**編輯器**；按右上角「▶ 試玩」會切換到遊玩畫面（網址 `?play`），按「✎ 回到編輯」回來。
編輯中的內容自動存在瀏覽器裡，重新整理也不會不見；「匯出」可以存成檔案備份。

網址後面加上 `?q=low` 可切換為低畫質。

**用手機測試**：執行 `npm run dev:mobile`，終端機會顯示一個 `Network: http://192.168.x.x:5173` 的網址，手機連同一個 Wi-Fi 後用瀏覽器打開即可。

## 專案結構

```
src/
├─ main.ts               # 進入點：依網址啟動編輯器或播放器（?play）
├─ config.ts             # 畫質、預設亮度等全域設定
├─ styles.css
├─ core/                 # 純邏輯，不依賴畫面（未來編輯器與播放器共用）
│  ├─ types.ts           #   謎題資料格式：場景、物件、道具、鎖、規則
│  ├─ engine.ts          #   規則引擎：當…如果…就…
│  ├─ compile.ts         #   物件設定（鎖、鑰匙、門…）→ 自動產生規則
│  ├─ validate.ts        #   謎題檢查（會卡關的問題、提醒）、匯入檔案檢查
│  ├─ migrate.ts         #   舊版專案自動升級成新格式
│  ├─ ids.ts             #   產生不重複的 id
│  └─ locks.ts           #   密碼檢查
├─ data/
│  ├─ sampleProject.ts   # 範例謎題
│  └─ storage.ts         # 把編輯中的專案存在瀏覽器裡
├─ editor/               # 編輯器
│  ├─ editor.ts          #   版面、房間 / 物件管理、復原、自動儲存、匯入匯出
│  ├─ stage.ts           #   中間的 3D 畫面：點選、拖曳、特寫模式、貼線索
│  ├─ layout.ts          #   擺放規則：物件不重疊、不超出房間
│  ├─ inspector.ts       #   右側屬性面板
│  ├─ catalog.ts         #   物件庫、新物件預設值、顏色預設
│  ├─ history.ts         #   復原 / 重做
│  └─ editor.css
├─ player/
│  └─ player.ts          # 播放器：把點擊轉成引擎觸發，把結果顯示到畫面
├─ procedural/           # 程式生成素材（不使用外部圖片）
│  ├─ random.ts          #   可重現的亂數
│  ├─ noise.ts           #   雜訊演算法
│  ├─ paint.ts           #   逐像素產生顏色 / 凹凸貼圖
│  └─ materials.ts       #   木地板、灰泥、木材、地毯、鐵、黃銅…
├─ scene/                # 2.5D 房間場景
│  ├─ room.ts            #   房間結構：地板、牆（依窗戶位置挖洞）、天空、吸頂燈
│  ├─ lighting.ts        #   白天 / 黃昏 / 夜晚 設定
│  ├─ roomView.ts        #   固定鏡頭 + 滑鼠視差
│  ├─ environment.ts     #   金屬反光用的環境（避免金屬發黑）
│  ├─ dispose.ts         #   釋放不用的 3D 模型記憶體
│  └─ helpers.ts         #   建立方塊、平面的小工具
├─ objects/              # 可互動物件的 3D 模型與動畫
│  ├─ registry.ts        #   物件種類 → 建立方式、狀態對應的畫面變化
│  ├─ chest.ts           #   中空木箱（可開蓋，箱底可刻線索）
│  ├─ key.ts             #   鑰匙（2D 輪廓擠出成 3D）
│  ├─ door.ts            #   門（鉸鏈開門）
│  ├─ letter.ts          #   信封（劇情、讀完通關）
│  ├─ note.ts            #   提示紙條（給玩家的提示）
│  ├─ clue.ts            #   線索文字（可貼在任何表面）
│  ├─ window.ts          #   窗戶
│  ├─ table.ts           #   邊桌檯燈
│  └─ rug.ts             #   地毯
├─ inspect3d/            # 3D 物件檢視
│  └─ inspectView.ts     #   360° 旋轉、自動置中
└─ ui/
   ├─ panel.ts           # 控制面板、提示文字
   ├─ inventoryBar.ts    # 背包欄
   ├─ numberLockDialog.ts# 數字密碼鎖視窗
   ├─ dom.ts             # 取得畫面元素的小工具
   ├─ overlays.ts        # 訊息、轉場、通關畫面
   └─ sound.ts           # 轉盤、解鎖等音效（程式合成）
```

## 謎題資料

編輯器產生的是一份 JSON 資料（格式見 [src/core/types.ts](src/core/types.ts)，範例見 [src/data/sampleProject.ts](src/data/sampleProject.ts)）：
- `scenes`：每個房間的外觀與物件
- 擺飾（`window`、`table`、`rug`）和線索文字（`clue`）也是物件，可以移動；線索用 `parent` / `part` / `normal` 記錄貼在哪個物件的哪一面
- 物件設定：`lock`（數字密碼）、`requires`（需要的鑰匙）、`gives`（撿起來得到的道具）、`goto`（門通往的房間）、`message` / `ending`（信件內容 / 讀完通關）
- `items`：可以放進背包的道具
- `rules`：進階用的手寫規則「當（when）… 如果（if）… 就（then）…」；一般情況留空，規則會由物件設定自動產生（[src/core/compile.ts](src/core/compile.ts)）
