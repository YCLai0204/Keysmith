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

**分享給別人玩**：按「🌐 匯出遊戲」，選原畫質或低畫質，會下載一個 `.html` 檔。這個檔案就是完整的遊戲，
傳給別人後直接用瀏覽器打開就能玩（電腦、手機都可以），不需要安裝任何東西。密碼只存雜湊值，打開原始碼看不到答案。
「匯出專案」則是存成 `.json`，用來備份或給別人繼續編輯。
編輯中的內容自動存在瀏覽器裡，重新整理也不會不見；「匯出專案」可以存成檔案備份。
「新專案」可以從空白開始，或選模板（第一個謎題、生日驚喜盒、經典密室：午夜書房之謎）。

網址後面加上 `?q=low` 可切換為低畫質。

**用手機測試**：執行 `npm run dev:mobile`，終端機會顯示一個 `Network: http://192.168.x.x:5173` 的網址，手機連同一個 Wi-Fi 後用瀏覽器打開即可。

## 專案結構

```
src/
├─ main.ts               # 進入點：依網址啟動編輯器或播放器（?play）
├─ standalone.ts         # 匯出的遊戲檔的進入點（只有播放器，謎題資料寫在檔案裡）
├─ config.ts             # 畫質、預設亮度等全域設定
├─ styles.css
├─ core/                 # 純邏輯，不依賴畫面（未來編輯器與播放器共用）
│  ├─ types.ts           #   謎題資料格式：場景、物件、道具、鎖、規則
│  ├─ engine.ts          #   規則引擎：當…如果…就…
│  ├─ compile.ts         #   物件設定（鎖、鑰匙、門…）→ 自動產生規則
│  ├─ chapters.ts        #   大關（資料夾）：房間分組、換大關、排順序
│  ├─ references.ts      #   誰用到了誰（規則用到哪些物件、變數），刪除前判斷要不要提醒
│  ├─ validate.ts        #   謎題檢查（會卡關的問題、提醒）、匯入檔案檢查
│  ├─ solver.ts          #   可通關檢查：電腦自己把謎題玩一遍，找出破關步驟或卡關原因
│  ├─ migrate.ts         #   舊版專案自動升級成新格式
│  ├─ ids.ts             #   產生不重複的 id
│  ├─ locks.ts           #   密碼檢查、匯出時把密碼換成雜湊值
│  └─ hash.ts            #   SHA-256 雜湊
├─ assets/              # 現成素材（CC0，來源和授權見 assets/CREDITS.md）
│  ├─ models/            #   壓縮過的 3D 模型（寶箱、盆栽、掛鐘、畫框、邊桌、打火機）
│  └─ textures/          #   照片材質（橡木、胡桃木木皮、烤漆鋼板）
├─ data/
│  ├─ sampleProject.ts   # 範例謎題
│  ├─ templates/         # 「新專案」可以選的模板（生日驚喜盒、午夜書房之謎、機關展示館）
│  └─ storage.ts         # 把編輯中的專案存在瀏覽器裡
├─ editor/               # 編輯器
│  ├─ editor.ts          #   版面、房間 / 物件管理、復原、自動儲存、匯入匯出
│  ├─ stage.ts           #   中間的 3D 畫面：點選、拖曳、特寫模式、貼線索
│  ├─ layout.ts          #   擺放規則：物件不重疊、不超出房間
│  ├─ inspector.ts       #   右側屬性面板
│  ├─ catalog.ts         #   物件庫（分組，可以展開收合）、新物件預設值、顏色預設
│  ├─ history.ts         #   復原 / 重做
│  ├─ exportGame.ts      #   匯出遊戲：把謎題資料填進遊戲檔範本
│  ├─ symbolPicker.ts    #   特殊符號小工具：點一下插進文字欄位或複製
│  ├─ themes.ts          #   6 個房間主題（地板、牆面、時間）
│  ├─ roomMap.ts         #   房間地圖（房間之間怎麼連）
│  ├─ flowMap.ts         #   謎題流程圖（什麼打開什麼、密碼的線索在哪裡）
│  ├─ rulesPanel.ts      #   進階規則視窗（「當…如果…就…」和變數）
│  ├─ modal.ts           #   提醒視窗（確定要刪除嗎、輸入名稱、通知），取代瀏覽器內建的視窗
│  ├─ imageUpload.ts     #   上傳圖片：縮小、裁切成需要的比例
│  └─ editor.css
├─ player/
│  └─ player.ts          # 播放器：把點擊轉成引擎觸發，把結果顯示到畫面
├─ procedural/           # 程式生成素材（不使用外部圖片）
│  ├─ random.ts          #   可重現的亂數
│  ├─ noise.ts           #   雜訊演算法
│  ├─ paint.ts           #   逐像素產生顏色 / 凹凸貼圖
│  ├─ materials.ts       #   木地板、灰泥、木材、地毯、鐵、黃銅…
│  └─ surfaces.ts        #   主題用的地板、牆面：磁磚、石板、金屬板、壁紙…
├─ scene/                # 2.5D 房間場景
│  ├─ room.ts            #   房間結構：地板、牆（依窗戶位置挖洞）、天空、吸頂燈
│  ├─ lighting.ts        #   白天 / 黃昏 / 夜晚 設定
│  ├─ roomView.ts        #   固定鏡頭 + 滑鼠視差
│  ├─ environment.ts     #   金屬反光用的環境（避免金屬發黑）
│  ├─ dispose.ts         #   釋放不用的 3D 模型記憶體
│  ├─ fov.ts             #   手機直拿時把鏡頭視野拉廣
│  ├─ imageTexture.ts    #   上傳的圖片變成貼圖（載入完成時通知重畫）
│  ├─ effects.ts         #   小特效：打開時的光點、點火的火花、撿東西散開的光、鎖住時晃一下
│  ├─ models.ts          #   載入現成的 3D 模型（src/assets/models，CC0），調整大小後給物件使用
│  ├─ tint.ts            #   替照片材質的模型換顏色（只換木頭的部分，金屬不變）
│  └─ helpers.ts         #   建立方塊（邊角削成小斜角）、平面、桌腳、鑲板的小工具
├─ objects/              # 可互動物件的 3D 模型與動畫
│  ├─ registry.ts        #   物件種類 → 建立方式、狀態對應的畫面變化
│  ├─ chest.ts           #   中空木箱（可開蓋）
│  ├─ desk.ts           #   書桌（中間的抽屜可以上鎖，打開時往前拉出來，放進去的東西跟著抽屜動）
│  ├─ containers.ts      #   可以裝東西的物件（木箱、保險箱、櫃子）的內部空間與開口
│  ├─ furniture.ts       #   保險箱、櫃子、書櫃、畫框、時鐘、盆栽、樓梯
│  ├─ key.ts             #   鑰匙（2D 輪廓擠出成 3D）
│  ├─ flashlight.ts      #   手電筒（撿起來打開後，照出「隱藏的字」）
│  ├─ lighter.ts         #   打火機（撿起來後可以點燭台）
│  ├─ button.ts          #   牆上的按鈕（照順序按可以開鎖，有按下去的動畫）
│  ├─ candle.ts          #   燭台（1 或 3 支蠟燭；點著、不點，或讓玩家用打火機點；點著的火焰發光並照亮周圍）
│  ├─ door.ts            #   門（鉸鏈開門）
│  ├─ letter.ts          #   信封（劇情、讀完通關）
│  ├─ note.ts            #   手寫紙條（內容用手寫字體寫在紙上，點了拿起來看）
│  ├─ clue.ts            #   線索文字（可貼在任何表面）
│  ├─ hotspot.ts         #   暗格（貼在任何表面，點開拿到藏的東西；小木板 / 小按鈕 / 看不出來）
│  ├─ skins.ts           #   外觀風格：箱子、櫃子、門、家具、擺飾的顏色與材質
│  ├─ contactShadow.ts    #   家具底下的接觸陰影（淡淡的暗影，看起來是放在地上）
│  ├─ window.ts          #   窗戶
│  ├─ table.ts           #   邊桌檯燈
│  └─ rug.ts             #   地毯
├─ inspect3d/            # 3D 物件檢視
│  └─ inspectView.ts     #   360° 旋轉、自動置中
└─ ui/
   ├─ panel.ts           # 控制面板、提示文字
   ├─ inventoryBar.ts    # 背包欄
   ├─ lockDialog.ts      # 密碼鎖視窗：數字 / 日期 / 字母 / 顏色 / 符號轉盤、文字輸入框、方向鍵
   ├─ hintDialog.ts      # 提示視窗（一次看一個，看過的會留著）
   ├─ patternPad.ts      # 九宮格手勢鎖（拖曳連點）
   ├─ dialPad.ts         # 保險箱刻度轉盤
   ├─ dom.ts             # 取得畫面元素的小工具
   ├─ overlays.ts        # 訊息、轉場、通關畫面
   └─ sound.ts           # 音效（轉盤、解鎖、撿東西、開門、翻紙、腳步、通關）與房間背景聲，全部程式合成；靜音開關

tools/
└─ standalonePlugin.ts   # 產生「遊戲檔範本」（只有播放器、程式和樣式都寫在一個 HTML 裡）
```

## 謎題資料

編輯器產生的是一份 JSON 資料（格式見 [src/core/types.ts](src/core/types.ts)，範例見 [src/data/sampleProject.ts](src/data/sampleProject.ts)）：
- `scenes`：每個房間的外觀與物件
- 擺飾（`window`、`table`、`rug`）和線索文字（`clue`）也是物件，可以移動；線索用 `parent` / `part` / `normal` 記錄貼在哪個物件的哪一面
- 書桌（`desk`）是可以裝東西的物件：放進去的東西掛在抽屜上（`attachTarget` 依 `userData.contents`），抽屜只放扁平的東西（鑰匙、信封、紙條）
- 箱子、櫃子、書桌、門、書櫃、邊桌、樓梯、時鐘、窗框、畫框、盆栽、地毯、燭台的 `props.skin` 是外觀風格（顏色與材質，見 [src/objects/skins.ts](src/objects/skins.ts)）
- 暗格（`hotspot`）和線索一樣貼在表面上，`gives` 是裡面藏的道具、`message` 是打開時顯示的字；一開始是 `closed`，點開後是 `open`；貼在箱子外面時，箱子鎖著也打得開
- 房間的 `hints`：提示（玩家按右上角的 💡 一個一個看，由模糊排到明確）；`time`：白天 / 黃昏 / 夜晚；`ambience`：背景聲（雨、風、壁爐、時鐘）；`dark`：停電（要用手電筒或燭台照）；`exits.left` / `exits.right`：畫面左右轉向箭頭通往的房間；`room` 裡有地板、牆面材質與上傳的後牆圖片
- 物件設定：`lock`（數字 / 日期 / 字母 / 文字 / 顏色 / 符號 / 方向 / 手勢 / 刻度密碼、按鈕順序）、`requires`（需要的鑰匙；燭台的話是點火要用的打火機，`*lighter` = 任何打火機都可以）、`gives`（撿起來得到的道具）、`goto`（門通往的房間）、`message` / `ending`（信件內容 / 讀完通關）
- `items`：可以放進背包的道具（`icon`：鑰匙 / 手電筒 / 打火機；打火機用了不會不見）
- `rules`：進階規則「當（when）… 如果（if）… 就（then）…」，在編輯器的「⚙ 進階規則」設定；一般情況留空，規則會由物件設定自動產生（[src/core/compile.ts](src/core/compile.ts)）。觸發可以是點物件、用道具、物件變成某個狀態、變數改變；條件可以是持有道具、物件狀態、變數比較；動作可以改物件狀態、給 / 拿走道具、顯示文字、換房間、通關、設定 / 增加變數
- `variables`：進階規則用的變數（名稱 + 一開始的值）；物件的 `initialState: 'locked'`（沒有鎖也不用鑰匙）= 由進階規則打開
- `chapters`：大關（資料夾，`id` + 名稱），照順序是第 1 關、第 2 關…；房間的 `chapter` 是它所在的大關；只是整理用，不影響遊戲怎麼走
