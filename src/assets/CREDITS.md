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
| `textures/oak_veneer_01/` | 木頭家具（原木、淺木等淺色木頭） | [Poly Haven — Oak Veneer 01](https://polyhaven.com/a/oak_veneer_01) | CC0 |
| `textures/american_walnut_veneer/` | 木頭家具（深胡桃等深色木頭） | [Poly Haven — American Walnut Veneer](https://polyhaven.com/a/american_walnut_veneer) | CC0 |
| `textures/blue_metal_plate/` | 保險箱的烤漆鋼板（顏色照外觀換） | [Poly Haven — Blue Metal Plate](https://polyhaven.com/a/blue_metal_plate) | CC0 |

Poly Haven 的授權說明：<https://polyhaven.com/license>
