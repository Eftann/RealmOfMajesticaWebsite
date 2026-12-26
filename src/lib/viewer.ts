import { thumbnail, type Weapon } from './catalogue'
import type { createStage, loadWeapon, WeaponModel } from './model'

const SPIN_SPEED = 0.55
const CAMERA_DISTANCE = 4.5
const RADIANS_PER_PIXEL = 0.009

const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value))

interface Tools {
  stage: ReturnType<typeof createStage>
  loadWeapon: typeof loadWeapon
}

/**
 * A weapon in 3D: it turns by itself, and can be dragged and optionally zoomed.
 * Shows the weapon's thumbnail while loading, and for good if 3D fails.
 */
export class Viewer {
  private readonly canvas = document.createElement('canvas')
  private readonly still = document.createElement('img')
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)')
  private readonly box: HTMLElement
  private readonly zoomable: boolean

  private tools?: Promise<Tools>
  private stage?: Tools['stage']
  private model?: WeaponModel
  private wanted?: string

  private playing = true
  private onScreen = false
  private frame = 0
  private last = 0

  private velocity = 0
  private pitch = 0
  private zoom = 1
  private entrance = 1
  private readonly pointers = new Map<number, { x: number; y: number }>()
  private lastMove = 0

  constructor(box: HTMLElement, options: { zoomable?: boolean } = {}) {
    this.box = box
    this.zoomable = options.zoomable ?? false
    this.canvas.setAttribute('role', 'img')
    this.still.alt = ''
    box.replaceChildren(this.canvas, this.still)

    this.listen()
    new ResizeObserver(() => this.resize()).observe(box)
    new IntersectionObserver(([entry]) => {
      this.onScreen = entry.isIntersecting
      this.schedule()
    }).observe(box)
  }

  async show(weapon: Weapon) {
    if (this.wanted === weapon.id) return
    this.wanted = weapon.id
    this.box.dataset.state = 'loading'
    this.still.src = thumbnail(weapon.id)
    this.canvas.ariaLabel = `${weapon.name} in 3D. Drag to turn it.`

    try {
      this.tools ??= this.start()
      const { stage, loadWeapon } = await this.tools
      const model = await loadWeapon(weapon.id)
      if (this.wanted !== weapon.id) return model.dispose()

      this.model?.object.removeFromParent()
      this.model?.dispose()
      this.model = model
      stage.spin.add(model.object)
      this.zoom = 1
      this.pitch = 0
      this.entrance = this.calm.matches ? 1 : 0
      this.box.dataset.state = 'ready'
      this.schedule()
    } catch (error) {
      console.error(`Could not show ${weapon.id} in 3D`, error)
      if (this.wanted === weapon.id) this.box.dataset.state = 'flat'
    }
  }

  /** Stops drawing, for example while something covers the viewer. */
  setPlaying(playing: boolean) {
    this.playing = playing
    this.schedule()
  }

  // three.js is most of the site's code, so it loads after the page is usable.
  private async start(): Promise<Tools> {
    const { createStage, loadWeapon } = await import('./model')
    this.stage = createStage(this.canvas)
    this.resize()
    return { stage: this.stage, loadWeapon }
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.box
    if (!this.stage || !width || !height) return
    const { renderer, camera } = this.stage
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    if (this.model) this.render()
  }

  private schedule() {
    const active = this.playing && this.onScreen && this.model
    if (!active) {
      cancelAnimationFrame(this.frame)
      this.frame = 0
    } else if (!this.frame) {
      this.last = performance.now()
      this.frame = requestAnimationFrame(this.tick)
    }
  }

  private tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick)
    const seconds = Math.min((now - this.last) / 1000, 0.05)
    this.last = now

    if (this.pointers.size === 0) {
      // After a flick, ease back to the idle spin and a level view.
      const idle = this.calm.matches ? 0 : SPIN_SPEED
      this.velocity += (idle - this.velocity) * Math.min(1, seconds * 1.6)
      this.stage!.spin.rotation.y += this.velocity * seconds
      if (!this.calm.matches) this.pitch *= 1 - Math.min(1, seconds * 1.2)
    }
    this.entrance = Math.min(1, this.entrance + seconds * 2.2)
    if (!this.calm.matches) this.model!.animate(now / 1000)
    this.render()
  }

  private render() {
    const { renderer, scene, camera, spin } = this.stage!
    spin.scale.setScalar(1 - 0.18 * (1 - this.entrance) ** 3)
    const distance = CAMERA_DISTANCE / Math.min(1, camera.aspect) / this.zoom
    camera.position.set(
      0,
      Math.sin(this.pitch) * distance,
      Math.cos(this.pitch) * distance,
    )
    camera.lookAt(0, 0, 0)
    renderer.render(scene, camera)
  }

  private zoomBy(factor: number) {
    this.zoom = clamp(this.zoom * factor, 0.7, 2.6)
  }

  private listen() {
    const { canvas, pointers } = this
    const spread = () => {
      const [a, b] = [...pointers.values()]
      return Math.hypot(a.x - b.x, a.y - b.y)
    }

    canvas.addEventListener('pointerdown', (event) => {
      canvas.setPointerCapture(event.pointerId)
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      this.velocity = 0
      this.lastMove = event.timeStamp
    })

    canvas.addEventListener('pointermove', (event) => {
      const from = pointers.get(event.pointerId)
      if (!from || !this.stage) return
      const to = { x: event.clientX, y: event.clientY }

      if (pointers.size === 2) {
        const before = spread()
        pointers.set(event.pointerId, to)
        if (this.zoomable && before > 0) this.zoomBy(spread() / before)
        return
      }

      const turn = (to.x - from.x) * RADIANS_PER_PIXEL
      const seconds = Math.max(0.008, (event.timeStamp - this.lastMove) / 1000)
      this.stage.spin.rotation.y += turn
      this.velocity = clamp(turn / seconds, -9, 9)
      this.pitch = clamp(this.pitch + (to.y - from.y) * 0.006, -1.1, 1.1)
      this.lastMove = event.timeStamp
      pointers.set(event.pointerId, to)
    })

    const release = (event: PointerEvent) => {
      pointers.delete(event.pointerId)
      // Held still before letting go: no flick.
      if (event.timeStamp - this.lastMove > 80) this.velocity = 0
    }
    canvas.addEventListener('pointerup', release)
    canvas.addEventListener('pointercancel', release)

    if (this.zoomable) {
      canvas.addEventListener(
        'wheel',
        (event) => {
          event.preventDefault()
          this.zoomBy(Math.exp(-event.deltaY * 0.0012))
        },
        { passive: false },
      )
    }
  }
}
