export const site = {
  title: 'Blades of Majestica: Minecraft weapon skins in 3D',
  description:
    'Spin every weapon skin in the Blades of Majestica resource pack in 3D, and copy the exact anvil name to use it in Minecraft.',
  /** Link previews load their image from here. Change it when the site moves. */
  url: 'https://realmofmajestica.eftannn.workers.dev',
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
 * the work each one comes from. They keep their own type too, so they also show
 * up under Swords, Axes and so on.
 */
export const crossovers: Record<string, string> = {
  darkin_scythe: 'League of Legends',
  master_sword: 'The Legend of Zelda',
  moonlight_greatsword: 'Dark Souls',
  crucible_sword: 'DOOM Eternal',
  darkin_blade: 'League of Legends',
  nights_edge_item: 'Terraria',
  comet_spear: 'League of Legends',
  infernal_rouge: 'Phantom Blade Zero',
  guts_sword: 'Berserk (anime/manga)',
  dragonslayer_swordspear: 'Dark Souls III',
  dawnbreaker: 'Skyrim',
  bloodthirster: 'League of Legends',
  moonveil: 'Elden Ring',
  silver_sword: 'The Witcher',
  sting: 'The Lord of the Rings',
  bloodedge: 'Stellar Blade',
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
