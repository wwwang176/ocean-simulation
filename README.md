# Ocean Simulation

程序化的海面與天空，three.js + TypeScript。Gerstner 浪、clipmap LOD、解析式
碎光、菲涅耳天空反射。

![300 m 高，朝太陽方位看](docs/screenshots/sun-glitter.png)

```bash
npm install
npm run dev       # http://localhost:5173
npm test          # 30 條
npm run build     # tsc --noEmit + vite build
```

## 操作

| | |
|---|---|
| 左鍵拖曳 | 轉頭 |
| `W` `A` `S` `D` | 平移（150 m/s） |
| `Space` / `Ctrl` | 升降 |
| `Shift` | 加速 ×8 |
| `Z` | 慢速 ×0.15 |
| `P` | 凍結時間 |
| `[` `]` | 時間倍率 ÷2 / ×2 |

## 畫面

| | |
|---|---|
| ![26 m](docs/screenshots/sea-level.png) | 26 m，背對太陽 |
| ![9 km](docs/screenshots/high-altitude.png) | 9,022 m，clipmap 接遠海的地平線 |
| ![600 m 俯視](docs/screenshots/topdown-600m.png) | 626 m 俯角 55°，朝太陽 |
| ![600 m 俯視背光](docs/screenshots/topdown-600m-away.png) | 678 m 俯角 55°，背對太陽 |
| ![3 km 俯視](docs/screenshots/topdown-3km.png) | 3,064 m 俯角 75° |

1600×900 實機 165 FPS，圖縮到 1280 寬。

## 模組

| 檔案 | 行數 | 相依 |
|---|---|---|
| `src/render/sky.ts` | 215 | three |
| `src/render/ocean.ts` | 2,216 | three + `sky.ts` 的三個常數 |

`ocean.ts` 從 `sky.ts` 拿 `SKY_HORIZON` / `SKY_ZENITH` / `SKY_GRADIENT_POWER`：
海的菲涅耳反射是解析地重建天空顏色，不是取樣貼圖。

其餘是 demo 的殼 —— `scene.ts`（相機／燈光）、`fly-camera.ts`、`main.ts`。

## API

```ts
createSky(): Mesh
skyColorAt(dirY: number, out: Color): Color
gerstnerHeight(x: number, z: number, time: number): number   // CPU 版浪高

createOcean(): Ocean

interface Ocean {
  mesh: Group          // 細浪面：以相機為中心的十層巢狀方環（clipmap）
  farMesh: Mesh        // 遠海：平的、單色、兩個三角形，接到地平線
  update(time: number, centerX: number, centerZ: number): void
  heightAt(x: number, z: number, time: number): number
  setPixelAngle(radiansPerPixel: number): void
  dispose(): void
}
```

## 移植時要一起帶的設定

- **太陽方向**：`SUN_DIR` 與 `DirectionalLight.position` 必須是同一個值
- **相機**：FOV 65°、`near = 1`、`far = 5_000_000`
- **繪製順序**：天空 `-1000` 且 `depthWrite: false`、細浪面 `0`、遠海 `1`
- **`frustumCulled = false`**：天空、細浪面、遠海三者都要
- 每幀 `ocean.update(t, camera.position.x, camera.position.z)`
- `setPixelAngle(FOV ÷ 畫布高度)`，分母是裝置像素不是 CSS 像素
- 場景要有 `DirectionalLight` 與環境光；海面是 `MeshPhysicalMaterial`

各條的推導寫在對應的常數旁邊。

## 測試

`test/unit/ocean.test.ts` 的 30 條把設計規則寫成斷言：著色不得比承載它的幾何細、
塊傾斜只能餵給碎光、座標扭曲的 `det(I + J)` 不得歸零、微波折成常數須逐位元等價。
跑在 node 裡，不需要瀏覽器。

## 已知限制

![250 m 以下的碎光](docs/screenshots/known-issue-sparkle-flakes.png)

碎光的顆粒是世界空間的方格（`SPARKLE_CELL`），尺寸固定。相機低於 250 m 時近景的
格子在畫面上張到好幾個像素寬，白點變成有邊的多邊形。
