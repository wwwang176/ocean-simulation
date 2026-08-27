import { Euler, PerspectiveCamera, Vector3 } from 'three'

/**
 * 自由飛行相機。拖曳看方向、WASD 平移、Space／Ctrl 升降、Shift 加速、Z 慢速。
 *
 * 【速度是定值 —— 2026-08-27 由「正比於高度」改回來】原本基準速度正比於離海面
 * 的高度，理由是「貼海要慢到看得清顆粒、高空要快到能橫越 82 km」。代價是升降
 * 變成 `dh/dt = k·h`，那是**指數**：貼著海面時只有 8 m/s，爬升感覺卡得動不了，
 * 而爬起來之後又越衝越快。一個看不出自己現在多快的相機，比慢還糟。
 *
 * 定值換來的是線性 —— 按住 Space 幾秒就上升幾百公尺，看一眼就知道要按多久。
 * 「慢」與「快」交給兩個修飾鍵明確表達，而不是從高度偷偷推斷。
 */
export const FLY_SPEED = 150

/** Shift 的加速倍率。150 × 8 = 1,200 m/s，約 3.5 馬赫，橫越 82 km 要 68 秒 */
export const FLY_BOOST = 8

/**
 * `Z` 的慢速倍率。150 × 0.15 = 22.5 m/s，貼著海面看微波顆粒用的。
 *
 * 【為什麼不是 Alt】Alt 在 Windows 上是系統選單鍵：按下去焦點會跑到瀏覽器的
 * 選單列，而且**它按住的期間其他鍵的 keyup 會被吞掉** —— 實測按 Alt 之後放開
 * Shift，`keyup` 沒送到，加速倍率就一直卡著解不開。`Z` 沒有這個問題，位置也
 * 還在左手構得到的地方。
 */
export const FLY_SLOW = 0.15

/**
 * 拖曳靈敏度，弧度／CSS 像素。
 *
 * 1280 px 寬的視窗上，一次橫拉滿版是 `1280 × 0.0022 = 2.8 rad ≈ 161°` —— 拖一次
 * 差不多轉半圈，既不用連拉好幾次，也不會輕輕一動就轉過頭。
 */
export const DRAG_SENSITIVITY = 0.0022

/**
 * 相機不得低於當地浪高加這個餘裕（m）。
 *
 * 【為什麼要有】不是為了擋使用者，是為了**展示 `gerstnerHeight()` 真的與著色器
 * 對得上**：貼著海飛的時候相機跟著浪起伏，如果 CPU 版與 GPU 版的波不同相，
 * 相機會穿進水裡或浮在半空 —— 那是這個 demo 唯一看得出兩者一致性的地方。
 */
export const SEA_CLEARANCE = 1.5

export interface FlyCamera {
  /** 每幀呼叫。`dt` 秒、`time` 是餵給浪的同一個時間 */
  update(dt: number, time: number): void
  /** 離海面的高度（m），HUD 用 */
  altitude(): number
  /** 這一幀的移動速度（m/s），HUD 用 —— 定值加修飾鍵，讓它是看得見的量 */
  speed(): number
  dispose(): void
}

export function createFlyCamera(
  camera: PerspectiveCamera,
  canvas: HTMLCanvasElement,
  heightAt: (x: number, z: number, time: number) => number,
): FlyCamera {
  const keys = new Set<string>()
  // 【用 Euler 而不是直接轉 quaternion】YXZ 順序等於「先偏航再俯仰」，那正是
  // 飛行相機要的：翻滾永遠是零，畫面不會歪。直接累加 quaternion 會滲入翻滾。
  // 由相機當下的姿態起算，呼叫端才能先 `lookAt()` 挑一個開場方向
  const euler = new Euler(0, 0, 0, 'YXZ').setFromQuaternion(camera.quaternion, 'YXZ')
  const forward = new Vector3()
  const right = new Vector3()
  const move = new Vector3()
  let seaHeight = 0
  let speed = FLY_SPEED

  const onKeyDown = (e: KeyboardEvent) => {
    keys.add(e.code)
    // Space 預設會捲動頁面，而畫布是滿版的 —— 捲不動但焦點會跑
    if (e.code === 'Space') e.preventDefault()
  }
  const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code)
  // 失去焦點時所有鍵都放開。否則 Alt-Tab 出去再回來，相機會朝著離開前的方向
  // 一直飛 —— keyup 是送給另一個視窗的，這裡永遠收不到
  const onBlur = () => keys.clear()

  /**
   * 【拖曳轉頭，不用指標鎖定】鎖定要先點一下才動得了、還會吃掉 `Esc`，對一個
   * 「打開就看」的 demo 太重。拖曳的代價是轉頭幅度受限於視窗寬度，而這裡一次
   * 滿版拖曳已經有 161°（見 `DRAG_SENSITIVITY`），夠用。
   */
  let dragging = false

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return
    dragging = true
    // 【指標捕獲】拖出視窗外、甚至放開在別的元素上，事件都還是送到這裡來。
    // 少了它，拖到畫面邊緣放手會漏掉 pointerup，回來時相機還黏在滑鼠上
    canvas.setPointerCapture(e.pointerId)
    canvas.style.cursor = 'grabbing'
    // 擋掉拖曳選取 —— HUD 的文字會在拖過去時被反白
    e.preventDefault()
  }

  const onPointerUp = (e: PointerEvent) => {
    if (!dragging) return
    dragging = false
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId)
    canvas.style.cursor = 'grab'
  }

  const onPointerMove = (e: PointerEvent) => {
    if (!dragging) return
    // `movementX/Y` 在沒有指標鎖定時就是相鄰兩個事件的位移，正是要的量。
    // 用它而不是自己記上一次的 clientX —— 瀏覽器會把同一幀的多個移動合併，
    // 而合併後的事件裡 movement 是加總過的，自己記會漏掉中間那幾段
    euler.y -= e.movementX * DRAG_SENSITIVITY
    euler.x -= e.movementY * DRAG_SENSITIVITY
    // 夾在正負 89.5°，不是 90° —— 正好垂直時偏航軸與視線共線，畫面會繞著
    // 自己轉（萬向鎖）。留半度就不會碰到那個奇點
    const limit = (89.5 * Math.PI) / 180
    euler.x = Math.max(-limit, Math.min(limit, euler.x))
    camera.quaternion.setFromEuler(euler)
  }

  canvas.style.cursor = 'grab'
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', onBlur)
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', onPointerUp)
  // 指標被系統搶走（例如 Alt-Tab、觸控被瀏覽器判成捲動）也要收乾淨
  canvas.addEventListener('pointercancel', onPointerUp)

  return {
    update(dt, time) {
      // 【兩個修飾鍵相乘，不是誰蓋過誰】同時按住是 150 × 8 × 0.15 = 180 m/s，
      // 落在兩者之間 —— 而「後按的贏」要記狀態，還會在放開時跳一下
      speed = FLY_SPEED
      if (keys.has('ShiftLeft') || keys.has('ShiftRight')) speed *= FLY_BOOST
      if (keys.has('KeyZ')) speed *= FLY_SLOW

      camera.getWorldDirection(forward)
      // 右向量由視線與世界上方叉積，不是相機自己的 X 軸 —— 兩者在這裡相同
      // （翻滾恆為零），但用世界上方的話俯仰到極限時平移仍然留在水平面上
      right.crossVectors(forward, camera.up).normalize()

      move.set(0, 0, 0)
      if (keys.has('KeyW')) move.add(forward)
      if (keys.has('KeyS')) move.sub(forward)
      if (keys.has('KeyD')) move.add(right)
      if (keys.has('KeyA')) move.sub(right)
      if (keys.has('Space')) move.y += 1
      if (keys.has('ControlLeft') || keys.has('ControlRight')) move.y -= 1
      // 斜向不該比正向快。長度為零時 normalize 是 no-op，不必特判
      if (move.lengthSq() > 0) move.normalize()

      camera.position.addScaledVector(move, speed * dt)

      // 【浪高在移動之後才查】查的是這一幀最終的水平位置，不是上一幀的。
      // 先查會慢一幀，貼海快速平移時看得出相機陷進浪裡再彈出來
      seaHeight = heightAt(camera.position.x, camera.position.z, time)
      const floor = seaHeight + SEA_CLEARANCE
      if (camera.position.y < floor) camera.position.y = floor
    },
    altitude: () => camera.position.y - seaHeight,
    speed: () => speed,
    dispose() {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerUp)
    },
  }
}
