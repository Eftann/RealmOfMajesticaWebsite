import { featured, site } from '../data/site.ts'
import {
  filterLabels,
  filters,
  findWeapon,
  search,
  thumbnail,
  weapons,
  type Weapon,
} from './catalogue.ts'

/**
 * The parts of index.html that come from the data. They are written into the
 * page at build time, so the whole catalogue is there before any script runs.
 */

const escape = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')

const icon = (name: string) =>
  `<svg class="icon" aria-hidden="true"><use href="#i-${name}" /></svg>`

function card({ id, name, accent, isNew, modernOnly }: Weapon) {
  const label = escape(name)
  return `<li class="slot" data-id="${id}" style="--glow:${accent}">
<a class="slot-view" href="/?weapon=${id}" aria-label="View ${label} in 3D">
<img src="${thumbnail(id)}" alt="" width="560" height="560" loading="lazy" decoding="async" />
${isNew ? '<span class="tag-new">New</span>' : ''}
${modernOnly ? '<span class="tag-plus" title="Needs Minecraft 1.21.5 or newer">[+]</span>' : ''}
</a>
<button type="button" class="slot-name" data-copy="${label}" aria-label="Copy the name ${label}"><span>${label}</span>${icon('copy')}</button>
</li>`
}

function hotbarSlot(id: string, index: number) {
  const weapon = findWeapon(id)
  if (!weapon)
    throw new Error(`Featured weapon "${id}" is not in the catalogue`)
  return `<li><button type="button" data-hotbar="${id}" aria-label="${escape(weapon.name)}" aria-pressed="${index === 0}"><img src="${thumbnail(id)}" alt="" width="560" height="560" /></button></li>`
}

const first = findWeapon(featured[0])!

const values: Record<string, string> = {
  title: escape(site.title),
  description: escape(site.description),
  url: site.url,
  version: site.packVersion,
  download: site.download,
  discord: site.discord,
  count: String(weapons.length),
  firstId: first.id,
  firstName: escape(first.name),
  firstGlow: first.accent,
  firstImage: thumbnail(first.id),
  hotbar: featured.map(hotbarSlot).join('\n'),
  filters: filters
    .map(
      (filter) =>
        `<button type="button" data-filter="${filter}" aria-pressed="${filter === 'all'}">${filterLabels[filter]} <span>${search('', filter).length}</span></button>`,
    )
    .join('\n'),
  weapons: weapons.map(card).join('\n'),
}

/** Replaces every {{name}} in the page. */
export const fillTemplate = (html: string) =>
  html.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    if (!(name in values)) throw new Error(`Unknown placeholder {{${name}}}`)
    return values[name]
  })
