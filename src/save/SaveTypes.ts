export const SAVE_SCHEMA_VERSION = 2 as const

export type WorkshopBranch = 'firepower' | 'defense' | 'recovery'

export type WorkshopNodeId =
  | 'firepower-calibrated-sight'
  | 'firepower-quick-swap'
  | 'firepower-module-slot'
  | 'firepower-experimental-ammo'
  | 'defense-reinforced-plate'
  | 'defense-self-sealing'
  | 'defense-emergency-bulkhead'
  | 'defense-mobile-barrier'
  | 'recovery-sorting-magnet'
  | 'recovery-parts-crate'
  | 'recovery-structure-scan'
  | 'recovery-blueprint-archive'

export type SaveData = {
  schemaVersion: typeof SAVE_SCHEMA_VERSION
  scrap: number
  workshop: {
    purchased: WorkshopNodeId[]
    pinnedCoreId: string | null
  }
  unlocks: {
    skillIds: string[]
    levelIds: string[]
  }
  settings: {
    locale: string | null
  }
  stats: {
    runs: number
    wins: number
    totalKills: number
    bestWave: number
    totalScrapEarned: number
  }
}

export type RunResult = {
  runId: string
  victory: boolean
  kills: number
  wave: number
}

export type SaveSnapshot = SaveData & {
  persistence: 'local' | 'session'
}
