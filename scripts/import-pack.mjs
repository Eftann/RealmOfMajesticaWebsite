// Imports a Blades of Majestica release into the site.
//
//   node scripts/import-pack.mjs <unzipped-pack> [--previous <dir>] [--legacy <dir>]
//
// --previous  the release before it: anything missing there is marked "new"
// --legacy    the last release for Minecraft 1.21.4 and older: anything missing
//             there is marked [+]
//
// Writes public/pack/ and src/data/weapons.json. Run scripts/render-thumbs.mjs next.
import fs from 'node:fs'
import path from 'node:path'

const args = process.argv.slice(2)
const option = (name) => {
  const at = args.indexOf(name)
  return at < 0 ? null : args.splice(at, 2)[1]
}
const previous = option('--previous')
const legacy = option('--legacy')
const [pack] = args
if (!pack) throw new Error('Pass the path of the unzipped pack')

const root = path.resolve(import.meta.dirname, '..')
const assets = path.join(pack, 'assets/minecraft')
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const bare = (ref) => ref.replace(/^minecraft:/, '')
const round = (n) => Math.round(n * 1e4) / 1e4
const names = (dir) =>
  dir &&
  new Set(
    fs
      .readdirSync(dir, { recursive: true })
      .filter((f) => f.endsWith('.json'))
      .map((f) => path.basename(f, '.json')),
  )

// 1. Anvil name -> model, and the items each name works on.
const found = new Map()
const allItems = fs
  .readdirSync(path.join(assets, 'items'))
  .map((f) => path.basename(f, '.json'))

const firstModel = (node) => {
  if (!node || typeof node !== 'object') return null
  if (typeof node.model === 'string') return bare(node.model)
  for (const value of Object.values(node)) {
    const hit = firstModel(value)
    if (hit) return hit
  }
  return null
}
const visit = (node, item) => {
  if (!node || typeof node !== 'object') return
  if (node.component === 'minecraft:custom_name') {
    for (const entry of node.cases) {
      for (const name of [entry.when].flat()) {
        const weapon = found.get(name) ?? {
          id: path.basename(firstModel(entry.model)),
          items: new Set(),
        }
        weapon.items.add(item)
        found.set(name, weapon)
      }
    }
    return
  }
  Object.values(node).forEach((value) => visit(value, item))
}
for (const item of allItems) {
  visit(readJson(path.join(assets, 'items', `${item}.json`)), item)
}

// 2. Compact models and the textures they use.
const out = path.join(root, 'public/pack')
fs.rmSync(path.join(out, 'models'), { recursive: true, force: true })
fs.rmSync(path.join(out, 'textures'), { recursive: true, force: true })
fs.mkdirSync(path.join(out, 'models'), { recursive: true })
fs.mkdirSync(path.join(out, 'textures'), { recursive: true })

const copyTexture = (ref) => {
  const flat = ref.replace(/^item\//, '').replaceAll('/', '-')
  fs.copyFileSync(
    path.join(assets, 'textures', `${ref}.png`),
    path.join(out, 'textures', `${flat}.png`),
  )
  return flat
}

// Replacement inventory poses for models that would point the wrong way.
const POSES = { cybermantisblade: [0, 0, -135] }

const convert = (id) => {
  const model = readJson(path.join(assets, 'models/item', `${id}.json`))
  const resolve = (ref) => {
    let key = ref.slice(1)
    while (model.textures[key]?.startsWith('#'))
      key = model.textures[key].slice(1)
    return key
  }
  const used = new Set()
  const elements = model.elements.map((element) => {
    const [x0, y0, z0] = element.from
    const [x1, y1, z1] = element.to
    const defaults = {
      north: [16 - x1, 16 - y1, 16 - x0, 16 - y0],
      south: [x0, 16 - y1, x1, 16 - y0],
      east: [16 - z1, 16 - y1, 16 - z0, 16 - y0],
      west: [z0, 16 - y1, z1, 16 - y0],
      up: [x0, z0, x1, z1],
      down: [x0, 16 - z1, x1, 16 - z0],
    }
    const faces = {}
    for (const [side, face] of Object.entries(element.faces)) {
      const t = resolve(face.texture)
      if (!model.textures[t]) continue
      used.add(t)
      faces[side] = {
        uv: (face.uv ?? defaults[side]).map(round),
        t,
        ...(face.rotation && { r: face.rotation }),
      }
    }
    return {
      from: element.from.map(round),
      to: element.to.map(round),
      ...(element.rotation?.angle && { rotation: element.rotation }),
      faces,
    }
  })
  const textures = {}
  for (const key of used) {
    const ref = bare(model.textures[key])
    const file = path.join(assets, 'textures', `${ref}.png`)
    const texture = { src: copyTexture(ref) }
    if (fs.existsSync(file.replace(/\.png$/, '_e.png'))) {
      texture.glow = copyTexture(`${ref}_e`)
    }
    if (fs.existsSync(`${file}.mcmeta`)) {
      const header = fs.readFileSync(file).subarray(16, 24)
      const frames = header.readUInt32BE(4) / header.readUInt32BE(0)
      if (frames > 1) {
        texture.frames = Math.floor(frames)
        texture.ticks = readJson(`${file}.mcmeta`).animation?.frametime ?? 1
      }
    }
    textures[key] = texture
  }
  const gui = POSES[id] ?? model.display?.gui?.rotation ?? [0, 0, 0]
  fs.writeFileSync(
    path.join(out, 'models', `${id}.json`),
    JSON.stringify({ textures, elements, gui }),
  )
}

// 3. The catalogue. curation.json holds display order and weapon types.
const catalogFile = path.join(root, 'src/data/weapons.json')
const old = fs.existsSync(catalogFile) ? readJson(catalogFile) : []
const accents = new Map(old.map((w) => [w.id, w.accent]))
const curation = readJson(path.join(root, 'src/data/curation.json'))
const order = Object.keys(curation)
const before = names(previous)
const oldest = names(legacy)
const weapons = []

for (const [name, { id, items }] of found) {
  if (!fs.existsSync(path.join(assets, 'models/item', `${id}.json`))) {
    console.warn(`SKIPPED "${name}": model ${id} is not in the pack`)
    continue
  }
  if (!curation[id])
    console.warn(`UNSORTED "${name}": add ${id} to curation.json`)
  convert(id)
  weapons.push({
    id,
    name,
    type: curation[id] ?? 'sword',
    accent: accents.get(id) ?? '#ffb347',
    isNew: before ? !before.has(id) : false,
    modernOnly: oldest ? !oldest.has(id) : false,
    notOn: allItems.filter((item) => !items.has(item)),
  })
}
const named = new Set([...found.values()].map((w) => w.id))
for (const id of names(path.join(assets, 'models/item'))) {
  if (!named.has(id)) console.warn(`UNUSED model ${id}: no anvil name uses it`)
}

const rank = (id) => (order.includes(id) ? order.indexOf(id) : Infinity)
weapons.sort((a, b) => b.isNew - a.isNew || rank(a.id) - rank(b.id) || 0)
fs.writeFileSync(catalogFile, JSON.stringify(weapons, null, 2) + '\n')
console.log(`Imported ${weapons.length} weapons`)
