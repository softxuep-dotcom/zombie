export const ASSET_KEYS = {
  turret: 'scrap-turret',
  mechanic: 'nia-mechanic',
  drifter: 'enemy-drifter',
  runner: 'enemy-runner',
  spitter: 'enemy-spitter',
  shellback: 'enemy-shellback',
  bloomer: 'enemy-bloomer',
  burrower: 'enemy-burrower',
  shepherd: 'enemy-shepherd',
  maw: 'enemy-maw',
  fogCarrier: 'enemy-fog-carrier',
  energy: 'energy-cell',
  logo: 'fogline-logo',
} as const

export const ENEMY_ASSET_KEYS = {
  drifter: ASSET_KEYS.drifter,
  runner: ASSET_KEYS.runner,
  spitter: ASSET_KEYS.spitter,
  shellback: ASSET_KEYS.shellback,
  bloomer: ASSET_KEYS.bloomer,
  burrower: ASSET_KEYS.burrower,
  shepherd: ASSET_KEYS.shepherd,
  maw: ASSET_KEYS.maw,
  'fog-carrier': ASSET_KEYS.fogCarrier,
} as const

export const IMAGE_ASSETS = [
  { key: ASSET_KEYS.turret, url: './assets/characters/scrap-turret.svg' },
  { key: ASSET_KEYS.mechanic, url: './assets/characters/nia.svg' },
  { key: ASSET_KEYS.drifter, url: './assets/characters/drifter.svg' },
  { key: ASSET_KEYS.runner, url: './assets/characters/runner.svg' },
  { key: ASSET_KEYS.spitter, url: './assets/characters/spitter.svg' },
  { key: ASSET_KEYS.shellback, url: './assets/characters/shellback.svg' },
  { key: ASSET_KEYS.bloomer, url: './assets/characters/bloomer.svg' },
  { key: ASSET_KEYS.burrower, url: './assets/characters/burrower.svg' },
  { key: ASSET_KEYS.shepherd, url: './assets/characters/shepherd.svg' },
  { key: ASSET_KEYS.maw, url: './assets/characters/maw.svg' },
  { key: ASSET_KEYS.fogCarrier, url: './assets/characters/fog-carrier.svg' },
  { key: ASSET_KEYS.energy, url: './assets/ui/energy-cell.svg' },
  { key: ASSET_KEYS.logo, url: './assets/ui/logo-mark.svg' },
] as const
