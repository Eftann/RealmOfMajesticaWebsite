export const site = {
  title: 'Blades of Majestica: Minecraft weapon skins in 3D',
  description:
    'Spin every weapon skin in the Blades of Majestica resource pack in 3D, and copy the exact anvil name to use it in Minecraft.',
  /** Link previews load their image from here. Change it when the site moves. */
  url: 'https://realmofmajestica.netlify.app',
  packVersion: '2.0.2',
  download:
    'https://www.curseforge.com/minecraft/texture-packs/blades-of-majestica',
  discord: 'https://discord.gg/GmKrkXAY83',
}

/** The weapons the hero shows in turn, in order. */
export const featured = [
  'requiem_of_hell',
  'excalibur',
  'darkin_scythe',
  'molten_edge',
  'enigma',
  'stars_edge',
  'divineaxerhitta',
  'soul_collector',
]

/**
 * Weapons from games, anime and other media, for the Crossovers filter, with
 * the work each one comes from. null means it isn't confirmed yet, and the
 * page then leaves it out. They keep their own type too, so they also show up
 * under Swords, Axes and so on.
 */
export const crossovers: Record<string, string | null> = {
  darkin_scythe: 'League of Legends',
  master_sword: 'The Legend of Zelda',
  moonlight_greatsword: 'Dark Souls',
  crucible_sword: 'DOOM Eternal',
  darkin_blade: 'League of Legends',
  nights_edge_item: null,
  comet_spear: null,
  infernal_rouge: null,
  guts_sword: 'Berserk (anime/manga)',
  dragonslayer_swordspear: 'Dark Souls III',
  dawnbreaker: null,
  bloodthirster: 'League of Legends',
  moonveil: 'Elden Ring',
  silver_sword: 'The Witcher',
  sting: 'The Lord of the Rings',
  bloodedge: null,
  mjolnir: 'Marvel / Thor',
  terrablade: 'Terraria',
  souledge: 'Soulcalibur',
  tengensblade: 'Demon Slayer',
  holymoonlightsword: 'Bloodborne',
  hornetsneedle: 'Hollow Knight',
  thousanddemondaggers: 'Scissor Seven',
  scissorblade: 'Kill la Kill',
  crescentrose: 'RWBY',
  cariansword: 'Elden Ring',
  riversofblood: 'Elden Ring',
  yoru: 'One Piece',
  masamune: 'Final Fantasy',
  divineaxerhitta: 'The Seven Deadly Sins',
}
