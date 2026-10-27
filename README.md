# 鑰匠工坊 Keysmith

讓沒有程式背景的人也能在網頁上做出密室逃脫遊戲的製作工具。完整企劃請見 [PROJECT_PLAN.md](PROJECT_PLAN.md)。

## 執行方式

需要先安裝 [Node.js](https://nodejs.org/)（18 以上）。

```bash
npm install      # 第一次執行前安裝套件
npm run dev      # 啟動開發伺服器，瀏覽器打開 http://localhost:5173
npm run build    # 產出正式版到 dist/
```

網址後面加上 `?q=low` 可切換為低畫質。

**用手機測試**：執行 `npm run dev:mobile`，終端機會顯示一個 `Network: http://192.168.x.x:5173` 的網址，手機連同一個 Wi-Fi 後用瀏覽器打開即可。

## 專案結構

```
src/
├─ main.ts               # 進入點：載入範例謎題並啟動播放器
├─ config.ts             # 畫質、預設亮度等全域設定
├─ styles.css
├─ core/                 # 純邏輯，不依賴畫面（未來編輯器與播放器共用）
│  ├─ types.ts           #   謎題資料格式：場景、物件、道具、鎖、規則
│  ├─ engine.ts          #   規則引擎：當…如果…就…
│  └─ locks.ts           #   密碼檢查
├─ data/
│  └─ sampleProject.ts   # Phase 0 範例謎題
├─ player/
│  └─ player.ts          # 播放器：把點擊轉成引擎觸發，把結果顯示到畫面
├─ procedural/           # 程式生成素材（不使用外部圖片）
│  ├─ random.ts          #   可重現的亂數
│  ├─ noise.ts           #   雜訊演算法
│  ├─ paint.ts           #   逐像素產生顏色 / 凹凸貼圖
│  └─ materials.ts       #   木地板、灰泥、木材、地毯、鐵、黃銅…
├─ scene/                # 2.5D 房間場景
│  ├─ room.ts            #   房間結構：牆、窗、家具、燈
│  ├─ lighting.ts        #   白天 / 黃昏 / 夜晚 設定
│  ├─ roomView.ts        #   固定鏡頭 + 滑鼠視差
│  ├─ environment.ts     #   金屬反光用的環境（避免金屬發黑）
│  └─ helpers.ts         #   建立方塊、平面的小工具
├─ objects/              # 可互動物件的 3D 模型與動畫
│  ├─ registry.ts        #   物件種類 → 建立方式、狀態對應的畫面變化
│  ├─ chest.ts           #   中空木箱（可開蓋，箱底可刻線索）
│  ├─ key.ts             #   鑰匙（2D 輪廓擠出成 3D）
│  ├─ door.ts            #   門（鉸鏈開門）
│  └─ letter.ts          #   信封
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

## 新增謎題內容

謎題寫在 [src/data/sampleProject.ts](src/data/sampleProject.ts)：
- `scenes`：每個房間放哪些物件、物件初始狀態、有沒有鎖
- `items`：可以放進背包的道具
- `rules`：「當（when）… 如果（if）… 就（then）…」的互動規則

未來的編輯器就是用介面產生這份資料。
