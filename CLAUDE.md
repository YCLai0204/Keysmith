## 語言

- 回覆、程式裡的 UI 文字、註解、README、commit 訊息一律使用**繁體中文**。
- 使用者不是工程背景：回覆時避免術語，非用不可時用一句白話解釋（例如「貼圖 = 包在 3D 物件表面的圖片」）。

## 修改範圍

- **所有改動只能在這個專案資料夾（`Keysmith/`，專案名稱為「鑰匠工坊 Keysmith」）裡面。** 不要建立、修改或刪除專案外的檔案。
- 暫存檔、測試腳本、截圖等放在專案內的 `.tmp/`（已被 git 忽略），不要放到系統暫存目錄或其他地方。
- 安裝或移除軟體、修改登錄檔、改全域 git 設定、改系統設定這類專案外的變更，**一律先詢問**。
- 新增 npm 套件（`dependencies` / `devDependencies`）前先說明用途並詢問；只在 `.tmp/` 裡為測試安裝的工具不用問。
- 不要手動修改 `dist/`、`node_modules/`、`package-lock.json`。
- 例外：Claude 的記憶檔（`~/.claude/projects/<此專案>/memory/`）可以新增與更新。

## 架構規則

- `src/core/` 是純邏輯（規則引擎、資料格式），**不可以 import three.js 或碰 DOM**，未來編輯器與播放器會共用。
- 謎題內容一律是資料（`Project` JSON：場景、物件、道具、規則），不要把特定謎題的流程寫死在播放器裡。
- 新的物件種類要在 `src/objects/registry.ts` 註冊，並在 `src/core/types.ts` 補上型別。
- 素材（貼圖、模型）可以用程式生成，也可以用**免費可商用（CC0）**的現成素材（例如 Poly Haven、ambientCG）：下載前先問使用者（讓系統跳出詢問，使用者按同意才下載），下載的原始檔放 `.tmp/assets-src/`，用 gltf-transform 壓縮（貼圖 WebP、最大 1024px、meshopt）後放進 `src/assets/`，並在 `src/assets/CREDITS.md` 記錄來源與授權。執行時不要從外部網址讀取素材（字型除外），匯出的遊戲檔要能離線玩。
- 前端專用，目前不做後端；分享方式是匯出 HTML。
- 匯出的遊戲檔只包含播放器（`src/standalone.ts`），由 `tools/standalonePlugin.ts` 產生；播放器不可以 import 編輯器的程式，改了播放器後要跑 `exportgame.mjs`。

## 效能

- 以 **Intel UHD Graphics 770 內顯**為基準，畫面靜止時「畫面更新」應為 0 次/秒。
- 維持「需要時才重畫」：有東西變化才設定 `needsRender` / `needsShadow`，不要改回每幀都畫。
- 不要使用 CSS `backdrop-filter`；關閉的視窗要 `visibility: hidden`。
- 低畫質（`?q=low`）與原畫質兩種模式都要能正常運作。

## 測試與驗證

- 改完程式後先跑 `npx tsc --noEmit`，確認沒有型別錯誤才算完成。
- 使用者固定開著 `http://localhost:5173` 一個分頁，改完只請他**重新整理**，**不要開新的瀏覽器分頁或視窗**。
- 開發伺服器已經在跑時不要重複啟動。`.tmp/` 不在伺服器的監看範圍內（見 `vite.config.ts`），測試產生的檔案不會讓它當掉。
- 不做實體手機測試，手機版只用電腦瀏覽器的模擬模式。
- 自動測試可以用無頭瀏覽器（Chrome + puppeteer-core，放在 `.tmp/`；Edge 更新到一半時會開不起來，可用環境變數 `BROWSER` 指定別的瀏覽器；3D 預設用顯示卡畫（設定在 `.tmp/e2e/gl.mjs`，`runall.sh` 開跑前會用 `gpucheck.mjs` 確認真的用到顯示卡，沒有就不跑，要用 CPU 跑時加 `CPU=1`）跑完整流程並截圖；`window.__pb`（播放器）與 `window.__ed`（編輯器）是只在開發模式存在的測試入口。
- 現有測試（在 `.tmp/e2e/` 執行 `node <檔名>`）：`dnd.mjs`（左側清單拖進箱子）、`autoscroll.mjs`（拖曳時清單自動捲動）、`delchild.mjs`（刪除箱子裡的東西後停在箱子）、`keygrab.mjs`（箱子裡的鑰匙好不好抓）、`clueorient.mjs`（線索貼上去是正的、提示紙條）、`wallnote.mjs`（提示紙條貼在牆上）、`rugpick.mjs`（地毯上的東西點得到）、`focusbottom.mjs`（特寫從箱底點不到箱子裡的東西）、`dragfollow.mjs`（拖曳時按住的點跟著滑鼠）、`lazyrooms.mjs`（進到房間才準備：機關展示館打開要快、一開始只建第一個房間、轉過去才建、已經建好的房間換過去不卡）、`perfbudget.mjs`（效能預算：擺滿東西的房間，試玩 / 編輯器拖曳每張畫面的時間、三角形、繪製次數、貼圖數量、投影子的燈、折射玻璃都不能超標；超標時看 PROJECT_PLAN 的「效能（之後參考）」）、`dragfps.mjs`（編輯器拖曳物件時每秒最多畫 30 張、放開後畫最後一張就停）、`dragwall.mjs`（地上的東西拖到最裡面的牆邊後滑鼠再往上移，貼著牆左右跟著滑鼠、不亂跳）、`overlap.mjs`（物件可以疊在一起、重疊提醒與「知道了」）、`lowq.mjs`（低畫質模式）、`dynres.mjs`（畫面解析度：原畫質最多 1.25 倍、低畫質 0.75 倍，移動時不降低，`LOWQ=1` 測低畫質）、`exportgame.mjs`（匯出遊戲檔並直接打開玩到通關、遊戲檔裡的模型載入得到，`Q=high` 測原畫質）、`mobile.mjs`（手機直式；`LANDSCAPE=1` 測橫式，要先跑 `exportgame.mjs`）、`locks.mjs`（四種鎖，含匯出後的雜湊比對）、`locks2.mjs`（顏色、符號、方向鎖：編輯器設定答案到試玩解開）、`solver.mjs`（可通關檢查：範例都能通關、故意做壞的謎題抓得到原因）、`solverui.mjs`（編輯器裡的「可以通關」與破關步驟）、`flashlight.mjs`（手電筒照出隱藏的字、特殊符號工具、開著手電筒晃滑鼠每秒最多畫 30 張）、`locks3.mjs`（九宮格手勢、刻度轉盤）、`dark.mjs`（停電的房間）、`navarrow.mjs`（轉向箭頭貼邊、置中、手機橫拿不蓋到背包）、`sequence.mjs`（按鈕順序鎖，按錯不用重來）、`flow.mjs`（謎題流程圖、最快路線、縮放與拖曳）、`candle.mjs`（燭台、點火開關、停電房間的燭台）、`lighter.mjs`（打火機點燭台、物件庫分組收合）、`skin.mjs`（外觀風格：木箱、保險箱、門、櫃子換顏色和材質，試玩時照設定）、`skin2.mjs`（更多物件的外觀風格、套用主題時門窗家具跟著換、復原）、`notes.mjs`（手寫紙條：紙上用手寫字體寫著內容、改內容後跟著變、點了拿起來看、箱子鎖著拿不到）、`hints.mjs`（提示系統：編輯器新增 / 調順序 / 刪除提示，試玩時 💡 一次看一個、看完停用、通關畫面顯示用了幾個、手機橫拿不重疊）、`models.mjs`（現成模型：寶箱、盆栽、掛鐘、畫框、邊桌有載入、掛鐘指針照時間、大小和碰撞箱一致、外觀風格換色只換木頭 / 花盆、箱蓋打開拿得到鑰匙、編輯器重建後模型不壞）、`desk.mjs`（書桌：碰撞箱和模型一樣大、鑰匙放進抽屜跟著拉出來、抽屜面板的線索跟著動、試玩解開抽屜拿鑰匙通關）、`roomcolor.mjs`（房間自訂顏色：拖曳選色時畫面馬上換色、選好才存起來並重建房間）、`confirmdel.mjs`（刪除重要的東西前先跳出提醒視窗：大關、複雜的規則、規則用到的變數 / 物件、貼著線索的物件；按取消或 Esc 不會刪、Enter 確定。編輯器的提醒視窗不是瀏覽器內建的，測試裡用 `modal.mjs` 的 `autoModal(page, 回答)` 自動回答）、`effects.mjs`（小特效：光環、鎖住時晃一下、撿東西飛進背包、開箱光點、點火火花，播完畫面更新回到 0；`LOWQ=1` 測低畫質）、`chapters.mjs`（大關資料夾：換大關、拖曳排順序（有沒有大關都可以）、調順序、重新整理後還在、收合後標題的小按鈕不會一直顯示、房間名稱不加編號）、`rules.mjs`（進階規則與變數：用規則視窗做出「兩個燭台都點亮才開門」再試玩）、`showcase.mjs`（機關展示館模板：沒有提醒、可以通關、26 個房間截圖（含第 4 關的物件展示）、用牆上的答案解開每道鎖、進階規則房間照規則打開、物件展示一開始關著、按鈕全部打開）、`hotspot.mjs`（暗格：貼在牆上 / 箱子上、換外觀與藏的東西、3D 檢視轉到背面才點得到）、`sound.mjs`（音效、背景聲、靜音、撿東西的動畫）、`furniture.mjs`（新物件、保險箱開鎖拿鑰匙）、`themes.mjs`（6 個主題）、`templates.mjs`（模板，生日驚喜盒通關）、`nav.mjs`（左右轉向、樓梯、房間地圖）、`images.mjs`（上傳圖片）、`hard.mjs`（匯入 `.tmp/午夜書房之謎.keysmith.json` 並通關）、`play.mjs`（範例謎題完整通關）、`editor.mjs`（用編輯器從零做謎題再試玩）、`editor2.mjs`（拖曳、碰撞、擺飾、線索）、`migrate.mjs`（舊專案升級、已經拿掉的物件種類自動清掉）、`collide.mjs`（碰撞箱與模型實際大小一致）。改動互動或編輯器後都要跑；`bash runall.sh` 會依序跑全部並只列出結果。
- 資料格式有變時，在 `src/core/migrate.ts` 加升級步驟並提高版本號，讓使用者瀏覽器裡的舊專案能繼續用。

## 文件

- 新增或搬移 `src/` 裡的檔案時，同步更新 README 的「專案結構」。
- 完成路線圖項目或做出新決定時，同步更新 `PROJECT_PLAN.md`（勾選項目、決策紀錄）。

## Commit 規範

- 訊息開頭一定要有 Conventional Commits 類型前綴：`feat:`、`fix:`、`refactor:`、`docs:`、`style:`、`test:`、`build:`、`chore:` 等。
- 標題與內文用繁體中文，內文用條列說明改了什麼、為什麼。
- Claude 參與的 commit，訊息最後加上署名行：`Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`。
- 中文訊息先寫成檔案再用 `git commit -F <檔案>`；直接把中文放在 PowerShell 5.1 的參數裡可能會變亂碼。
- 只在使用者要求時才 commit；不要 push、不要改寫已有的歷史。
