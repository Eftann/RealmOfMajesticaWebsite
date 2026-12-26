// Renders public/pack/thumbs/<id>.webp for every weapon from its real 3D model,
// and stores each weapon's accent colour in src/data/weapons.json.
//
//   node scripts/render-thumbs.mjs
//
// Needs Playwright with Chromium. It isn't a project dependency, so set
// PLAYWRIGHT_PATH to its entry file if it isn't installed here.
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { stripTypeScriptTypes } from 'node:module'

const playwright = await import(process.env.PLAYWRIGHT_PATH ?? 'playwright')
const { chromium } = playwright.default ?? playwright
const root = path.resolve(import.meta.dirname, '..')
const catalogFile = path.join(root, 'src/data/weapons.json')
const weapons = JSON.parse(fs.readFileSync(catalogFile, 'utf8'))
const SIZE = 560
const WORKERS = 3

const page = `<!doctype html><canvas id=c width=${SIZE} height=${SIZE}></canvas>
<script type=importmap>{"imports":{"three":"/three/three.module.js"}}</script>
<script type=module>
import { createStage, loadWeapon } from '/model.js'
const canvas = document.getElementById('c')
const stage = createStage(canvas)
stage.renderer.setSize(${SIZE}, ${SIZE}, false)
stage.camera.position.z = 4.25
stage.spin.rotation.y = -0.45
window.shoot = async (id) => {
  const weapon = await loadWeapon(id)
  stage.spin.add(weapon.object)
  stage.renderer.render(stage.scene, stage.camera)
  const copy = document.createElement('canvas')
  copy.width = copy.height = ${SIZE}
  const context = copy.getContext('2d')
  context.drawImage(canvas, 0, 0)
  stage.spin.remove(weapon.object)
  weapon.dispose()
  const { data } = context.getImageData(0, 0, ${SIZE}, ${SIZE})
  // Accent: the strongest hue, weighted by saturation and brightness.
  const bins = Array.from({ length: 24 }, () => [0, 0, 0, 0])
  let solid = 0
  for (let i = 0; i < data.length; i += 16) {
    if (data[i + 3] < 200) continue
    solid++
    const [r, g, b] = data.subarray(i, i + 3)
    const max = Math.max(r, g, b), d = max - Math.min(r, g, b)
    if (d < 25) continue
    const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
    const w = (d / max) * (max / 255) ** 1.5
    const bin = bins[Math.floor(h * 4) % 24]
    bin[0] += r * w; bin[1] += g * w; bin[2] += b * w; bin[3] += w
  }
  const top = bins.sort((a, b) => b[3] - a[3])[0]
  let rgb = top[3] > solid * 0.02 ? top.slice(0, 3).map((v) => v / top[3]) : [176, 184, 200]
  const lift = 215 / Math.max(...rgb)
  rgb = rgb.map((v) => Math.min(255, Math.round(v * lift)))
  return {
    solid,
    accent: '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join(''),
    image: copy.toDataURL('image/webp', 0.86).split(',')[1],
  }
}
window.ready = true
</script>`

const types = {
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
}
const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost').pathname
  const send = (type, body) =>
    response.writeHead(200, { 'content-type': type }).end(body)
  try {
    if (url === '/') return send('text/html', page)
    if (url === '/model.js') {
      const source = fs.readFileSync(
        path.join(root, 'src/lib/model.ts'),
        'utf8',
      )
      return send(types['.js'], stripTypeScriptTypes(source))
    }
    const file = url.startsWith('/three/')
      ? path.join(root, 'node_modules/three/build', path.basename(url))
      : path.join(root, 'public', path.normalize(url))
    return send(
      types[path.extname(file)] ?? 'application/octet-stream',
      fs.readFileSync(file),
    )
  } catch {
    return response.writeHead(404).end()
  }
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))

const out = path.join(root, 'public/pack/thumbs')
fs.rmSync(out, { recursive: true, force: true })
fs.mkdirSync(out, { recursive: true })
const browser = await chromium.launch({
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
  ],
})
const queue = [...weapons]
await Promise.all(
  Array.from({ length: WORKERS }, async () => {
    const tab = await browser.newPage()
    tab.on('console', (m) => m.type() === 'error' && console.error(m.text()))
    tab.on('pageerror', (error) => console.error(error.message))
    await tab.goto(`http://127.0.0.1:${server.address().port}/`)
    await tab.waitForFunction('window.ready')
    for (let weapon; (weapon = queue.shift());) {
      const shot = await tab.evaluate((id) => window.shoot(id), weapon.id)
      if (shot.solid < 200) console.warn(`${weapon.id} looks empty`)
      weapon.accent = shot.accent
      fs.writeFileSync(
        path.join(out, `${weapon.id}.webp`),
        Buffer.from(shot.image, 'base64'),
      )
    }
  }),
)
await browser.close()
server.close()
fs.writeFileSync(catalogFile, JSON.stringify(weapons, null, 2) + '\n')
console.log(`Rendered ${weapons.length} thumbnails`)
