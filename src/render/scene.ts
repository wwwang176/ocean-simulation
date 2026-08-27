import {
  AmbientLight,
  DirectionalLight,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from 'three'
import { createSky } from './sky'
import { SUN_DIR } from './ocean'

/**
 * 近平面。**1 m 不是隨手填的**，它是「遠海最後畫」那個深度論證的前提 ——
 * 深度量化是 `Δz ≈ z² / 2²⁴`（近平面 1 m 時），3.6 km 處為 0.77 m，只有遠海與
 * 細浪面 5 m 間距的六分之一，所以兩者分得開、`LessEqualDepth` 不會平手。
 * 近平面拉大會讓那個裕度按平方縮小，症狀是遠海把浪蓋掉。見 `ocean.ts` 的
 * `farMesh.renderOrder`。
 */
export const CAMERA_NEAR = 1

/**
 * 遠平面。要涵蓋 `FAR_SEA_SIZE = 6,000,000` 的半對角線 4,243 km，取 5,000 km
 * 略小是刻意的：遠海在畫面上早就退到地平線一條線，被截掉的是視野外的角落。
 */
export const CAMERA_FAR = 5_000_000

/**
 * 垂直 FOV。**這個數字在 `ocean.ts` 的 `PIXEL_ANGLE` 裡也有一份**，兩者必須
 * 一致 —— 一個像素的張角是 `FOV / 畫布高度`，而海面用它決定哪些波還解析得
 * 出來。改這裡就要改那裡（或改走 `setPixelAngle`，demo 已經是了）。
 */
export const CAMERA_FOV_DEG = 65

export interface SceneContext {
  renderer: WebGLRenderer
  scene: Scene
  camera: PerspectiveCamera
  /** 畫布高度，裝置像素。`PIXEL_ANGLE` 的分母，resize 時餵給 `Ocean` */
  canvasHeight(): number
}

export function createScene(canvas: HTMLCanvasElement): SceneContext {
  const renderer = new WebGLRenderer({ canvas, antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))

  const scene = new Scene()
  scene.add(createSky())

  // 【不設 scene.fog】海面兩個材質都是 `fog: false`（否則遠海會往天空色靠、
  // 地平線糊掉），而這個 demo 裡除了海與天沒有別的東西，霧沒有作用對象。

  // 【方向取自 ocean.ts 的 SUN_DIR】這裡另寫一份的話兩份會漂開，症狀是
  // 「碎光在這裡、明暗在那裡」，而畫面上沒有任何東西會紅。
  const sun = new DirectionalLight(0xfff2e0, 2.2)
  sun.position.set(SUN_DIR[0], SUN_DIR[1], SUN_DIR[2])
  scene.add(sun)
  // 海面是 MeshPhysicalMaterial，少了環境光整片會黑成剪影
  scene.add(new HemisphereLight(0xbfd8ee, 0x2a3a48, 0.9))
  scene.add(new AmbientLight(0xffffff, 0.15))

  const camera = new PerspectiveCamera(CAMERA_FOV_DEG, 1, CAMERA_NEAR, CAMERA_FAR)

  const resize = () => {
    const w = window.innerWidth
    const h = window.innerHeight
    // 第三個參數是 updateStyle。關掉的話 three 只設 canvas.width/height（＝
    // 緩衝區像素數），不設 CSS 尺寸 —— canvas 於是拿緩衝區像素數當 CSS 像素
    // 去排版。dpr=2 的螢幕上版面就變成視窗的兩倍大，只看得到左上四分之一。
    // dpr=1 完全正常，所以很容易漏掉。
    renderer.setSize(w, h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  resize()
  window.addEventListener('resize', resize)

  return {
    renderer,
    scene,
    camera,
    canvasHeight: () => renderer.domElement.height,
  }
}
