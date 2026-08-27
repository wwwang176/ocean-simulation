# Ocean Simulation

程序化的海面與天空，WebGL（three.js）。兩個渲染模組加一個自由飛行相機，
讓你從貼著浪到九千米高空把它看清楚。

![300 m 高，朝太陽方位看](docs/screenshots/sun-glitter.png)

<sub>300 m 高、朝太陽的方位角。碎光的密度完全由入射／反射幾何決定，只有「哪一顆亮」
交給噪聲 —— 所以那條光帶會跟著浪走，不是貼上去的。實機 1600×900 跑 165 FPS，
圖縮到 1280 寬。</sub>

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # 30 條海面規則測試
npm run build    # tsc --noEmit + vite build
```

| 操作 | 動作 |
|---|---|
| 左鍵拖曳 | 轉頭 |
| `W` `A` `S` `D` | 水平平移 |
| `Space` / `Ctrl` | 升降 |
| `Shift` | 加速 ×8（1,200 m/s） |
| `Z` | 慢速 ×0.15（22 m/s） |
| `P` | 凍結／解凍時間 |
| `[` `]` | 時間倍率 ÷2 / ×2 |

**轉頭用拖曳而不是指標鎖定。** 鎖定要先點一下才動得了、還會吃掉 `Esc`，對一個
「打開就看」的 demo 太重。代價是轉頭幅度受限於視窗寬度，而一次滿版拖曳已經
有 161°（`DRAG_SENSITIVITY`），夠用。

**速度是定值 150 m/s，不隨高度變。** 一開始寫成正比於離海面的高度（理由是
「貼海要慢到看得清顆粒、高空要快到能橫越 82 km」），但那讓升降變成
`dh/dt = k·h` —— 指數，不是線性：貼著海面只有 8 m/s，爬升卡得動不了，爬起來
之後又越衝越快。一個看不出自己現在多快的相機比慢還糟。現在「慢」與「快」由
兩個修飾鍵明確表達，同時按住則相乘（150 × 8 × 0.15 = 180 m/s），HUD 直接顯示
當下速度。

> 慢速鍵是 `Z` 不是 `Alt`：Alt 在 Windows 上是系統選單鍵，按住的期間其他鍵的
> `keyup` 會被吞掉 —— 實測按 Alt 之後放開 Shift，加速倍率就一直卡著解不開。

## 幾個角度

| | |
|---|---|
| ![貼著海面](docs/screenshots/sea-level.png) | **26 m，背對太陽。** 沒有碎光壓過去的時候看得到浪本身的形狀 —— 三道長浪、兩層座標扭曲、加上一層微波。相機貼海時會跟著浪起伏，那是 `gerstnerHeight()` 的 CPU 版與 shader 對得上的證據。 |
| ![九千米高空](docs/screenshots/high-altitude.png) | **9,022 m。** 細浪面（clipmap）鋪到 ±82 km，之後接一片平的遠海到 6,000 km。兩者只差 5 m 高，卻看不出接縫 —— 靠的是頂點的頻帶限制讓浪在 3.6 km 外就完全淡出，那個距離上深度分得開。 |

## 俯拍

側著看只看得到浪的**剖面**，浪本身的**圖樣**要壓下來看。

![600 m 俯角 55°，朝太陽](docs/screenshots/topdown-600m.png)

<sub>626 m、俯角 55°，朝太陽。碎光聚成一片而不是散在整片海上 —— 那一塊正是半角
向量落在鏡面條件裡的區域，它的形狀由浪的坡度分布決定，所以會跟著浪呼吸。</sub>

![600 m 俯角 55°，背對太陽](docs/screenshots/topdown-600m-away.png)

<sub>678 m、俯角 55°，背對太陽。同一片海，沒有碎光壓過去就看得到骨架：三道長浪
交叉成的網格，被兩層座標扭曲（`WAVE_WARP_*`）揉開 —— 少數幾道正弦本來永遠是準
週期的，會看出「一整片都在同一個節拍上」，扭曲就是為了打散那個規則性。</sub>

![3 km 俯角 75°](docs/screenshots/topdown-3km.png)

<sub>3,064 m、俯角 75°。爬高之後浪的起伏在畫面上只剩幾個像素，剩下的是碎光的
統計性顆粒 —— 這是刻意的：解析不出來的波在頂點層就淡掉了（`OCEAN_VERT_FADE_*`），
留著只會變成混疊。海面在遠處是由**粗糙度**而不是幾何來表達的。</sub>

## 模組

本體只有兩個檔案：

| 檔案 | 行數 | 相依 |
|---|---|---|
| `src/render/sky.ts` | 215 | 只有 three |
| `src/render/ocean.ts` | 2,216 | three + `sky.ts` 的三個常數 |

`ocean.ts` 只從 `sky.ts` 拿 `SKY_HORIZON` / `SKY_ZENITH` / `SKY_GRADIENT_POWER` ——
因為海的菲涅耳反射是**解析地重建天空顏色**，不是取樣貼圖。所以這兩個檔案是真的耦合，
不能只拿海。

其餘都是 demo 的殼：`src/render/scene.ts`（renderer／相機／燈光）、
`src/control/fly-camera.ts`（自由飛行相機）、`src/main.ts`（迴圈與 HUD）。

**場景裡沒有霧。** 海面的兩個材質都是 `fog: false` —— 吃霧的話遠海會往天空色
靠、地平線糊掉。而這裡除了海與天沒有別的東西，霧沒有作用對象。

## 公開 API

```ts
createSky(): Mesh
createOcean(): Ocean
skyColorAt(dirY: number, out: Color): Color
gerstnerHeight(x: number, z: number, time: number): number   // CPU 版浪高，碰撞用

interface Ocean {
  mesh: Group          // 細浪面：以相機為中心的十層巢狀方環（clipmap）
  farMesh: Mesh        // 遠海：平的、單色、兩個三角形，接到地平線
  update(time: number, centerX: number, centerZ: number): void
  heightAt(x: number, z: number, time: number): number
  setPixelAngle(radiansPerPixel: number): void
  dispose(): void
}
```

## 少抄會壞的設定 —— 症狀離成因都很遠

要把這兩個檔案放進別的場景，下面每一條都得跟著走。

**太陽方向。** `SUN_DIR` 與 `DirectionalLight.position` 必須是同一個值，
不然碎光會出現在錯的地方 —— 而畫面上沒有任何東西會紅。

> 這裡的做法是 `ocean.ts` 匯出 `SUN_DIR`、`scene.ts` import 它，只有一份所以
> 漂不開。相依方向刻意是這一邊：`ocean.ts` 不 import `scene.ts`，海不依賴整個
> 場景；而 `scene.ts` import 一個常數是無害的葉節點相依。

**相機。** FOV 65° / `near = 1` / `far = 5_000_000`。三個都不是隨手填的：

- **65** 同時寫在 `PIXEL_ANGLE` 裡（見下）
- **`near = 1`** 是「遠海最後畫」那個深度論證的前提 —— 深度量化是 `Δz ≈ z²/2²⁴`，
  3.6 km 處 0.77 m，只有遠海與細浪面 5 m 間距的六分之一，所以分得開
- **`far`** 要涵蓋 `FAR_SEA_SIZE = 6,000,000`

**繪製順序。** 天空 `renderOrder = −1000` 且 `depthWrite: false`；細浪面 `0`；遠海 `1`。
順序錯了遠海會把浪蓋掉。

**`frustumCulled = false`。** 天空、細浪面、遠海三者都要 —— 它們都跟著相機走。

**每幀呼叫 `ocean.update(秒數, camera.position.x, camera.position.z)`。**
clipmap 以相機為中心，不呼叫就整個錯位。

**場景要有 `DirectionalLight` 與環境光。** 海面是 `MeshPhysicalMaterial`，
少了環境光整片會黑成剪影。

## 一個容易寫錯的地方：`PIXEL_ANGLE`

海面用「一個像素的張角」決定哪些波還解析得出來。那個角是 `FOV ÷ 畫布高度`，
而分母必須是**裝置像素**，不是 CSS 像素 —— pixelRatio 2 的螢幕上兩者差一倍，
在 720 CSS px 的視窗裡拿 720 去算就偏大 2 倍，中遠景的細節比該有的早消失。

症狀是波的淡出距離偏近，漸進、沒有硬邊，所以幾乎不可能從畫面反推回這個常數。

`main.ts` 在 resize 時餵
`FOV / renderer.domElement.height`（**已經乘過 pixelRatio 的那個**）。
模組層的 `PIXEL_ANGLE` 保留為預設值，是「還沒 resize 過」時的一致起點。

> 【為什麼是 setter 而不是塞進 `update()`】它只在 resize 時變，而 `update()`
> 是每幀呼叫的熱路徑；每幀傳一個常數進來只是把 resize 的事分攤到 60 Hz。

## 測試

`test/unit/ocean.test.ts` 的 30 條**不是一般的迴歸測試**，而是把推導出來的設計規則
寫成可執行的形式：

- 著色不得有比承載它的幾何更細的結構（否則一個浪上會有六組明暗）
- 塊傾斜只能餵給碎光，不能餵給漫射或天空反射（否則整片變高爾夫球）
- 座標扭曲的 `det(I + J)` 不得歸零（否則出現焦散般的硬亮線）
- 微波折成常數必須逐位元等價

它們跑在 node 裡，不需要瀏覽器 —— `ocean.ts` 除了 `createOcean()` 建幾何那一段之外
都是純函數，波形與碎光的參數推導完全不碰 WebGL。

## 已知限制：250 m 以下碎光會變成紙屑

![貼海時的碎光破圖](docs/screenshots/known-issue-sparkle-flakes.png)

<sub>26 m 高、朝太陽看。近景的白點不再是顆粒，而是一片片有邊的多邊形。</sub>

碎光的顆粒是**世界空間**的方格（`SPARKLE_CELL` × `SPARKLE_CELL_REF`），格子的
尺寸是固定的公尺數。相機降到 250 m 以下時，近景的格子在畫面上張到好幾個像素寬，
於是「一格一顆」就露出格子本身的形狀 —— 白點變成有邊的多邊形。

這是把顆粒定在世界空間換來的：格子跟著水面走、有透視、不像貼在鏡頭玻璃上，代價
就是靠得夠近時它自己的尺度會現形。真要修，方向是讓格子大小跟著 `uPixelAngle`
推出的 footprint 走，而不是固定的世界尺寸；那會動到 `SPARKLE_FRAGMENT` 的取樣。

**300 m 以上就看不到了**，上面那幾張都在門檻之上。
