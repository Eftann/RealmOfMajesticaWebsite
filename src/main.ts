import { featured } from './data/site'
import {
  findWeapon,
  search,
  typeLabels,
  weapons,
  type Filter,
  type Weapon,
} from './lib/catalogue'
import { Viewer } from './lib/viewer'

const $ = <T extends HTMLElement>(id: string) =>
  document.getElementById(id) as T
const each = (selector: string, run: (element: HTMLElement) => void) =>
  document.querySelectorAll<HTMLElement>(selector).forEach(run)

const inspect = $<HTMLDialogElement>('inspect')
const help = $<HTMLDialogElement>('help')

/* Copying */

const toast = $('toast')
let toastTimer = 0

function say(message: string) {
  // Reopening puts it above any dialog that opened in the meantime.
  toast.hidePopover()
  toast.showPopover()
  toast.textContent = message
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => toast.hidePopover(), 3500)
}

async function copy(name: string) {
  try {
    await navigator.clipboard.writeText(name)
    return true
  } catch {
    say(`Your browser blocked copying. Type it by hand: ${name}`)
    return false
  }
}

each('[data-copy]', (button) =>
  button.addEventListener('click', async () => {
    const name = button.dataset.copy!
    if (await copy(name)) say(`Copied “${name}”. Paste it into an anvil.`)
  }),
)

/* Armoury: search and filters */

const input = $<HTMLInputElement>('search')
const slots = new Map<string, HTMLElement>()
each('.slot', (slot) => slots.set(slot.dataset.id!, slot))
let filter: Filter = 'all'
let results = weapons

function refresh() {
  results = search(input.value, filter)
  const shown = new Set(results.map((weapon) => weapon.id))
  for (const [id, slot] of slots) slot.hidden = !shown.has(id)

  $('count').textContent =
    results.length === 1 ? '1 weapon' : `${results.length} weapons`
  $('search-clear').hidden = input.value === ''
  $('empty').hidden = results.length > 0
  each('[data-filter]', (button) => {
    button.ariaPressed = String(button.dataset.filter === filter)
  })

  // The toolbar sticks, so results may start far above the scroll position.
  const armoury = $('armoury')
  if (armoury.getBoundingClientRect().top < 0) armoury.scrollIntoView()
}

function setFilter(next: Filter) {
  filter = next
  refresh()
}

input.addEventListener('input', refresh)
$('search-clear').addEventListener('click', () => {
  input.value = ''
  input.focus()
  refresh()
})
$('show-all').addEventListener('click', () => {
  input.value = ''
  setFilter('all')
  input.focus()
})
each('[data-filter]', (button) =>
  button.addEventListener('click', () =>
    setFilter(button.dataset.filter as Filter),
  ),
)

/* Hero: a hotbar of featured weapons that advances until someone picks one */

const SECONDS_EACH = 9
const hero = document.querySelector<HTMLElement>('.hero')!
const heroViewer = new Viewer($('hero-viewer'))
let heroIndex = 0
let picked = matchMedia('(prefers-reduced-motion: reduce)').matches

function feature(index: number) {
  heroIndex = index
  const weapon = findWeapon(featured[index])!
  hero.style.setProperty('--glow', weapon.accent)
  const name = $<HTMLAnchorElement>('hero-name')
  name.textContent = weapon.name
  name.href = `/?weapon=${weapon.id}`
  each('[data-hotbar]', (button) => {
    button.ariaPressed = String(button.dataset.hotbar === weapon.id)
  })
  void heroViewer.show(weapon)
}

each('[data-hotbar]', (button) =>
  button.addEventListener('click', () => {
    picked = true
    feature(featured.indexOf(button.dataset.hotbar!))
  }),
)
hero.querySelector('.hero-show')!.addEventListener('pointerdown', () => {
  picked = true
})
window.setInterval(() => {
  const busy =
    picked ||
    document.hidden ||
    inspect.open ||
    help.open ||
    hero.matches(':has(.hero-show:hover, .hero-show :focus-visible)')
  if (!busy) feature((heroIndex + 1) % featured.length)
}, SECONDS_EACH * 1000)

/* Full-screen view. ?weapon=<id> opens it, so weapons can be shared as links. */

let inspectViewer: Viewer | undefined
let current: Weapon | undefined
/** Whether opening the view added a history entry that closing should undo. */
let pushed = false

const addressFor = (id?: string) => {
  const url = new URL(location.href)
  if (id) url.searchParams.set('weapon', id)
  else url.searchParams.delete('weapon')
  return url
}

/** Makes the page match the address. */
function syncInspect() {
  current = findWeapon(new URLSearchParams(location.search).get('weapon'))
  if (!current) {
    pushed = false
    if (inspect.open) inspect.close()
    return
  }

  const { name, type, accent, modernOnly } = current
  inspect.style.setProperty('--glow', accent)
  $('inspect-type').textContent = typeLabels[type].replace(/s$/, '')
  $('inspect-name').textContent = name
  $<HTMLInputElement>('anvil-name').value = name
  $('inspect-version').textContent = modernOnly
    ? '1.21.5 or newer only.'
    : '1.21.5 or newer. Older versions have this skin under a different name.'
  resetCopyLabel()

  if (!inspect.open) inspect.showModal()
  inspectViewer ??= new Viewer($('inspect-viewer'), { zoomable: true })
  void inspectViewer.show(current)
  inspectViewer.setPlaying(true)
  heroViewer.setPlaying(false)
}

function step(direction: 1 | -1) {
  // A weapon opened from the hero or a link may be outside the filter.
  const list = current && results.includes(current) ? results : weapons
  const at = list.indexOf(current!)
  const next = list[(at + direction + list.length) % list.length]
  history.replaceState(null, '', addressFor(next.id))
  syncInspect()
}

document.addEventListener('click', (event) => {
  const link = (event.target as Element).closest<HTMLAnchorElement>(
    'a[href^="/?weapon="]',
  )
  // Leave new-tab clicks to the browser.
  if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return
  event.preventDefault()
  const id = new URL(link.href).searchParams.get('weapon')!
  history.pushState(null, '', addressFor(id))
  pushed = true
  syncInspect()
})
window.addEventListener('popstate', syncInspect)

inspect.addEventListener('close', () => {
  inspectViewer?.setPlaying(false)
  heroViewer.setPlaying(true)
  if (!current) return
  current = undefined
  if (pushed) history.back()
  else history.replaceState(null, '', addressFor())
})
inspect.addEventListener('keydown', (event) => {
  // In the name field, arrows move the text cursor.
  if (event.target === $('anvil-name')) return
  if (event.key === 'ArrowRight') step(1)
  if (event.key === 'ArrowLeft') step(-1)
})
$('inspect-prev').addEventListener('click', () => step(-1))
$('inspect-next').addEventListener('click', () => step(1))

const copyButton = $('inspect-copy')
const copyLabel = copyButton.querySelector('span')!
const copyIcon = copyButton.querySelector('use')!

function resetCopyLabel() {
  copyLabel.textContent = 'Copy anvil name'
  copyIcon.setAttribute('href', '#i-copy')
}

copyButton.addEventListener('click', async () => {
  const weapon = current!
  if (!(await copy(weapon.name))) {
    $<HTMLInputElement>('anvil-name').select()
  } else if (current === weapon) {
    copyLabel.textContent = 'Copied'
    copyIcon.setAttribute('href', '#i-check')
  }
})
$('anvil-name').addEventListener('focus', () =>
  $<HTMLInputElement>('anvil-name').select(),
)

/* Dialogs */

$('help-open').addEventListener('click', () => help.showModal())
help.addEventListener('click', (event) => {
  if (event.target === help) help.close()
})
each('[data-close]', (button) =>
  button.addEventListener('click', () => button.closest('dialog')!.close()),
)

feature(0)
syncInspect()
