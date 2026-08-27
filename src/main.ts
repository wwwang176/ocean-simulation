import { createScene, CAMERA_FOV_DEG } from './render/scene'
import { createOcean } from './render/ocean'
import { createFlyCamera } from './control/fly-camera'

const canvas = document.getElementById('view') as HTMLCanvasElement
const hud = document.getElementById('hud') as HTMLElement

const { renderer, scene, camera, canvasHeight } = createScene(canvas)

const ocean = createOcean()
scene.add(ocean.mesh)
scene.add(ocean.farMesh)

/**
 * 一個像素的張角 = 垂直 FOV ÷ **裝置像素**的畫布高度。
 *
 * 用 `renderer.domElement.height` 而不是 `window.innerHeight` —— 前者已經乘過
 * pixelRatio。漏掉這一乘的話 1440 的畫布會拿 1080 去算，中遠景的細節比該有的
 * 早三分之一消失。見 `ocean.ts` 的 `PIXEL_ANGLE`。
 */
const syncPixelAngle = () => {
  ocean.setPixelAngle(((CAMERA_FOV_DEG * Math.PI) / 180) / canvasHeight())
}
syncPixelAngle()
// scene.ts 的 resize 監聽器先註冊，所以這一個一定跑在 setSize 之後
window.addEventListener('resize', syncPixelAngle)

// 開場：300 m 高，朝太陽的方位角看過去（SUN_DIR 的水平分量是 −X / +Z），
// 碎光帶就在正前方 —— 那是這片海最值得先看到的東西
camera.position.set(0, 300, 0)
camera.lookAt(-400, 240, 450)

const fly = createFlyCamera(camera, canvas, ocean.heightAt)

/** 時間倍率。`0` 是凍結，用來盯住某一個浪看細節 */
let timeScale = 1
/** 浪的時間。與牆鐘分開，倍率才改得動；凍結時它就停在原處 */
let waveTime = 0

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyP') timeScale = timeScale === 0 ? 1 : 0
  if (e.code === 'BracketLeft') timeScale = Math.max(0.125, timeScale / 2)
  if (e.code === 'BracketRight') timeScale = Math.min(8, timeScale * 2)
})

let last = performance.now()
/**
 * FPS 的指數移動平均。逐幀倒數會跳得讀不了，而視窗平均要存一個環形緩衝區 ——
 * 這裡只是要一個看得懂的數字。0.05 約等於 20 幀的時間常數。
 */
let fps = 60

const frame = (now: number) => {
  // 【夾住 dt】分頁切回來時 `now - last` 會是好幾秒，相機會瞬移到幾公里外，
  // 而浪會跳一大格。0.1 s 相當於 10 FPS，比這更慢的幀本來就不該線性外推
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  fps += (1 / Math.max(dt, 1e-6) - fps) * 0.05

  waveTime += dt * timeScale
  fly.update(dt, waveTime)
  // 【clipmap 以相機為中心】不呼叫的話十層環會留在原點，飛出去就整個錯位
  ocean.update(waveTime, camera.position.x, camera.position.z)

  renderer.render(scene, camera)

  const alt = fly.altitude()
  const wave = ocean.heightAt(camera.position.x, camera.position.z, waveTime)
  hud.textContent =
    `${fps.toFixed(0)} FPS   高度 ${alt.toFixed(0)} m   ` +
    `速度 ${fly.speed().toFixed(0)} m/s   ` +
    `浪高 ${wave >= 0 ? '+' : ''}${wave.toFixed(2)} m   ` +
    `座標 ${(camera.position.x / 1000).toFixed(2)} / ${(camera.position.z / 1000).toFixed(2)} km   ` +
    `時間 ×${timeScale}`

  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
