export const ASSET_KEYS = {
  turret: 'placeholder-turret',
  enemy: 'placeholder-enemy',
  runner: 'placeholder-runner',
  energy: 'placeholder-energy',
  logo: 'placeholder-logo',
} as const

export const IMAGE_ASSETS = [
  { key: ASSET_KEYS.turret, url: './assets/characters/scrap-turret.svg' },
  { key: ASSET_KEYS.enemy, url: './assets/characters/drifter.svg' },
  { key: ASSET_KEYS.runner, url: './assets/characters/runner.svg' },
  { key: ASSET_KEYS.energy, url: './assets/ui/energy-cell.svg' },
  { key: ASSET_KEYS.logo, url: './assets/ui/logo-mark.svg' },
] as const
