import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { crossovers, featured } from '../data/site'
import { findWeapon, originOf, search, weapons } from './catalogue'

const names = (query: string) => search(query, 'all').map((w) => w.name)

test('search ignores capitals and punctuation', () => {
  expect(names('death knights')).toEqual([
    "Death Knight's Sword",
    "Death Knight's Dagger",
  ])
  expect(names('YORU')).toEqual(['Yoru'])
})

test('search needs every word, in any order', () => {
  expect(names('blade mythic')).toEqual([
    'Mythic Blade',
    'Corrupted Mythic Blade',
  ])
})

test('filters narrow a search', () => {
  expect(search('', 'all')).toHaveLength(weapons.length)
  expect(search('', 'new').every((w) => w.isNew)).toBe(true)
  expect(search('soul', 'scythe').every((w) => w.type === 'scythe')).toBe(true)
})

test('crossovers are listed together and keep their own type', () => {
  const found = search('', 'crossover')
  expect(found.map((w) => w.id).sort()).toEqual(Object.keys(crossovers).sort())
  expect(search('yoru', 'crossover')).toEqual(search('yoru', 'katana'))
})

test('crossovers name the work they come from, when it is known', () => {
  expect(originOf('yoru')).toBe('One Piece')
  expect(originOf('comet_spear')).toBeNull()
  expect(originOf('caelestis')).toBeNull()
})

test('greatswords are listed apart from swords', () => {
  expect(search('dragon slayer', 'greatsword')).toHaveLength(1)
  expect(search('dragon slayer', 'sword')).toEqual([])
})

test('ids and names are unique', () => {
  expect(new Set(weapons.map((w) => w.id)).size).toBe(weapons.length)
  expect(new Set(weapons.map((w) => w.name)).size).toBe(weapons.length)
})

test('every featured weapon is in the catalogue', () => {
  expect(featured.filter((id) => !findWeapon(id))).toEqual([])
})

test('every weapon has its thumbnail, model and textures', () => {
  const missing: string[] = []
  const need = (file: string) => existsSync(file) || missing.push(file)
  for (const { id } of weapons) {
    need(`public/pack/thumbs/${id}.webp`)
    const model = `public/pack/models/${id}.json`
    if (!need(model)) continue
    const { textures } = JSON.parse(readFileSync(model, 'utf8'))
    for (const { src, glow } of Object.values<{ src: string; glow?: string }>(
      textures,
    )) {
      need(`public/pack/textures/${src}.png`)
      if (glow) need(`public/pack/textures/${glow}.png`)
    }
  }
  expect(missing).toEqual([])
})
