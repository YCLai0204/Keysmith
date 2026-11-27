# 素材來源

這個資料夾裡的現成素材都是 **CC0 授權**（等同公共財：可以免費使用、商用、修改、放進遊戲裡分享，不需要標示出處）。
模型下載後用 [gltf-transform](https://gltf-transform.dev/) 壓縮過（形狀用 meshopt 壓縮並減少面數：寶箱約 1.8 萬、盆栽約 1.3 萬個三角形，在房間裡看不出差別，顯示卡比較輕鬆）；照片材質（textures/）是 1K 的顏色、凹凸、粗糙度三張圖。所有貼圖都用 [ktx2-encoder](https://github.com/gz65555/ktx2-encoder)（MIT，只在製作素材時用）壓成顯示卡專用的 KTX2（Basis Universal）：顏色 1024px，凹凸、粗糙度 512px。

| 檔案 | 用在 | 來源 | 授權 |
|---|---|---|---|
| `models/treasure_chest.glb` | 木箱 | [Poly Haven — Treasure Chest](https://polyhaven.com/a/treasure_chest) | CC0 |
| `models/potted_plant_01.glb` | 盆栽 | [Poly Haven — Potted Plant 01](https://polyhaven.com/a/potted_plant_01) | CC0 |
| `models/wall_clock.glb` | 時鐘 | [Poly Haven — Wall Clock](https://polyhaven.com/a/wall_clock) | CC0 |
| `models/fancy_picture_frame_01.glb` | 畫框 | [Poly Haven — Fancy Picture Frame 01](https://polyhaven.com/a/fancy_picture_frame_01) | CC0 |
| `models/side_table_01.glb` | 邊桌（檯燈是程式畫的） | [Poly Haven — Side Table 01](https://polyhaven.com/a/side_table_01) | CC0 |
| `models/vintage_lighter.glb` | 打火機 | [Poly Haven — Vintage Lighter](https://polyhaven.com/a/vintage_lighter) | CC0 |
| `models/sofa_01.glb` | 沙發 | [Poly Haven — Sofa 01](https://polyhaven.com/a/Sofa_01) | CC0 |
| `models/armchair_01.glb` | 扶手椅 | [Poly Haven — Arm Chair 01](https://polyhaven.com/a/ArmChair_01) | CC0 |
| `models/woodenchair_01.glb` | 高背木椅（縮成 1.6 公尺高；三角形 2 萬 → 8 千） | [Poly Haven — Wooden Chair 01](https://polyhaven.com/a/WoodenChair_01) | CC0 |
| `models/coffee_table_round_01.glb` | 圓咖啡桌 | [Poly Haven — Coffee Table Round 01](https://polyhaven.com/a/coffee_table_round_01) | CC0 |
| `models/classicnightstand_01.glb` | 床頭櫃 | [Poly Haven — Classic Nightstand 01](https://polyhaven.com/a/ClassicNightstand_01) | CC0 |
| `models/ceramic_vase_01.glb` | 花瓶（三角形 1 萬 → 4 千） | [Poly Haven — Ceramic Vase 01](https://polyhaven.com/a/ceramic_vase_01) | CC0 |
| `models/mantel_clock_01.glb` | 座鐘（分針、時針拆成兩個零件才能照時間轉；本體三角形 2.2 萬 → 7 千） | [Poly Haven — Mantel Clock 01](https://polyhaven.com/a/mantel_clock_01) | CC0 |
| `models/marble_bust_01.glb` | 半身像（三角形 1.7 萬 → 8 千） | [Poly Haven — Marble Bust 01](https://polyhaven.com/a/marble_bust_01) | CC0 |
| `models/gothicbed_01.glb` | 床（三角形 1.9 萬 → 8 千） | [Poly Haven — Gothic Bed 01](https://polyhaven.com/a/GothicBed_01) | CC0 |
| `models/television_01.glb` | 老電視 | [Poly Haven — Television 01](https://polyhaven.com/a/Television_01) | CC0 |
| `models/vintage_grandfather_clock_01.glb` | 落地鐘（指針照時間轉；門上的玻璃換成程式的半透明玻璃） | [Poly Haven — Vintage Grandfather Clock 01](https://polyhaven.com/a/vintage_grandfather_clock_01) | CC0 |
| `models/vintage_oil_lamp.glb` | 油燈（縮成 0.45 公尺高） | [Poly Haven — Vintage Oil Lamp](https://polyhaven.com/a/vintage_oil_lamp) | CC0 |
| `models/wicker_basket_01.glb` | 藤籃（三角形 2.2 萬 → 5 千） | [Poly Haven — Wicker Basket 01](https://polyhaven.com/a/wicker_basket_01) | CC0 |
| `models/vintage_suitcase_01.glb` | 復古皮箱（原始檔有兩個皮箱，只留一個；三角形 8 千 → 5 千） | [Poly Haven — Vintage Suitcase](https://polyhaven.com/a/vintage_suitcase) | CC0 |
| `models/standing_chalkboard_01.glb` | 立式黑板 | [Poly Haven — Standing Chalkboard 01](https://polyhaven.com/a/standing_chalkboard_01) | CC0 |
| `models/bar_chair_round_01.glb` | 吧台椅（三角形都是分開的，沒辦法簡化，約 1.4 萬） | [Poly Haven — Bar Chair Round 01](https://polyhaven.com/a/bar_chair_round_01) | CC0 |
| `models/wine_barrel_01.glb` | 酒桶（三角形 1.1 萬 → 6 千） | [Poly Haven — Wine Barrel 01](https://polyhaven.com/a/wine_barrel_01) | CC0 |
| `models/wooden_crate_01.glb` | 木條箱 | [Poly Haven — Wooden Crate 01](https://polyhaven.com/a/wooden_crate_01) | CC0 |
| `models/schooldesk_01.glb` | 課桌 | [Poly Haven — School Desk 01](https://polyhaven.com/a/SchoolDesk_01) | CC0 |
| `models/schoolchair_01.glb` | 課椅 | [Poly Haven — School Chair 01](https://polyhaven.com/a/SchoolChair_01) | CC0 |
| `models/medical_box.glb` | 醫藥箱 | [Poly Haven — Medical Box](https://polyhaven.com/a/medical_box) | CC0 |
| `models/chinese_screen_panels.glb` | 屏風 | [Poly Haven — Chinese Screen Panels](https://polyhaven.com/a/chinese_screen_panels) | CC0 |
| `models/chinese_tea_table.glb` | 茶几 | [Poly Haven — Chinese Tea Table](https://polyhaven.com/a/chinese_tea_table) | CC0 |
| `models/wooden_lantern_01.glb` | 提燈（三角形 8 千 → 5 千；玻璃換成程式的透明玻璃） | [Poly Haven — Wooden Lantern 01](https://polyhaven.com/a/wooden_lantern_01) | CC0 |
| `models/boombox.glb` | 手提音響（縮成 0.6 公尺寬；三角形 1 萬 → 6 千） | [Poly Haven — Boombox](https://polyhaven.com/a/boombox) | CC0 |
| `models/picture_frame_front.glb` | 相框（轉成面朝前面；玻璃換成程式的透明玻璃） | [Poly Haven — Standing Picture Frame 01](https://polyhaven.com/a/standing_picture_frame_01) | CC0 |
| `models/magnifying_glass_flat.glb` | 放大鏡（轉成躺平；三角形 7 千 → 4 千） | [Poly Haven — Magnifying Glass 01](https://polyhaven.com/a/magnifying_glass_01) | CC0 |
| `models/ukulele_flat.glb` | 烏克麗麗（轉成躺平；三角形 9 千 → 5 千） | [Poly Haven — Ukulele 01](https://polyhaven.com/a/Ukulele_01) | CC0 |
| `textures/oak_veneer_01/` | 木頭家具（原木、淺木等淺色木頭） | [Poly Haven — Oak Veneer 01](https://polyhaven.com/a/oak_veneer_01) | CC0 |
| `textures/american_walnut_veneer/` | 木頭家具（深胡桃等深色木頭） | [Poly Haven — American Walnut Veneer](https://polyhaven.com/a/american_walnut_veneer) | CC0 |
| `textures/blue_metal_plate/` | 保險箱的烤漆鋼板（顏色照外觀換） | [Poly Haven — Blue Metal Plate](https://polyhaven.com/a/blue_metal_plate) | CC0 |

Poly Haven 的授權說明：<https://polyhaven.com/license>

## 程式畫的圖

| 檔案 | 用在 | 來源 |
|---|---|---|
| `paintings/mountain-dawn.webp`、`mountain-noon.webp`、`mountain-dusk.webp`、`mountain-rain.webp` | 深夜博物館畫廊的四幅畫（同一座山的清晨、正午、黃昏、雨後） | 自己用程式畫的（`.tmp/e2e/genpaint.mjs`），不是下載的素材 |
