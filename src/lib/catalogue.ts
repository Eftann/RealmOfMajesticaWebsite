import data from '../data/weapons.json' with { type: 'json' }

export const typeLabels = {
  sword: 'Swords',
  katana: 'Katanas',
  dagger: 'Daggers',
  axe: 'Axes',
  hammer: 'Hammers',
  polearm: 'Polearms',
  scythe: 'Scythes',
  exotic: 'Exotic',
}

export type WeaponType = keyof typeof typeLabels
export type Filter = 'all' | 'new' | WeaponType

export interface Weapon {
  id: string
  /** The exact name to type into an anvil. The game matches it literally. */
  name: string
  type: WeaponType
  /** The weapon's main colour, measured from its render. */
  accent: string
  isNew: boolean
  /** Only in the packs for Minecraft 1.21.5 and newer: the [+] mark. */
  modernOnly: boolean
}

export const weapons = data as Weapon[]

const byId = new Map(weapons.map((weapon) => [weapon.id, weapon]))

export const findWeapon = (id: string | null) =>
  id === null ? undefined : byId.get(id)

export const thumbnail = (id: string) => `/pack/thumbs/${id}.webp`

export const filterLabels: Record<Filter, string> = {
  all: 'All',
  new: 'New',
  ...typeLabels,
}

export const filters = Object.keys(filterLabels) as Filter[]

// "death knights" should find "Death Knight's Sword".
const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9 ]/g, '')

export function search(query: string, filter: Filter): Weapon[] {
  const words = plain(query).split(' ').filter(Boolean)
  return weapons.filter((weapon) => {
    if (filter === 'new' && !weapon.isNew) return false
    if (filter !== 'all' && filter !== 'new' && filter !== weapon.type)
      return false
    const text = plain(`${weapon.name} ${weapon.type}`)
    return words.every((word) => text.includes(word))
  })
}
