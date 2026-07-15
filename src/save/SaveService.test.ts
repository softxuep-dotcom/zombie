import { describe, expect, it } from 'vitest'
import { SaveService, SAVE_STORAGE_KEY } from './SaveService'
import { SAVE_SCHEMA_VERSION } from './SaveTypes'
import { createWorkshopCombatOptions } from './workshopDefinitions'

class MemoryStorage {
  readonly values = new Map<string, string>()
  getItem(key: string): string | null { return this.values.get(key) ?? null }
  setItem(key: string, value: string): void { this.values.set(key, value) }
}

describe('SaveService', () => {
  it('creates a serializable namespaced v2 save', () => {
    const storage = new MemoryStorage()
    const saves = new SaveService(storage)
    const snapshot = saves.getSnapshot()
    expect(snapshot.schemaVersion).toBe(SAVE_SCHEMA_VERSION)
    expect(snapshot.persistence).toBe('local')
    expect(JSON.parse(storage.getItem(SAVE_STORAGE_KEY)!)).toMatchObject({ schemaVersion: 2, scrap: 0 })
    expect(() => JSON.stringify(snapshot)).not.toThrow()
  })

  it('recovers safely from corrupt data and migrates legacy saves', () => {
    const corrupt = new MemoryStorage()
    corrupt.setItem(SAVE_STORAGE_KEY, '{broken')
    expect(new SaveService(corrupt).getSnapshot()).toMatchObject({ schemaVersion: 2, scrap: 0, persistence: 'session' })

    const legacy = new MemoryStorage()
    legacy.setItem(SAVE_STORAGE_KEY, JSON.stringify({
      scrap: 72,
      workshopNodes: ['firepower-calibrated-sight', 'firepower-quick-swap', 'unknown'],
      locale: 'zh-Hans',
      runs: 3,
    }))
    const migrated = new SaveService(legacy).getSnapshot()
    expect(migrated).toMatchObject({
      schemaVersion: 2,
      scrap: 72,
      settings: { locale: 'zh-Hans' },
      stats: { runs: 3 },
    })
    expect(migrated.workshop.purchased).toEqual(['firepower-calibrated-sight', 'firepower-quick-swap'])
  })

  it('falls back to session state when storage reads or writes throw', () => {
    const readFailure = new SaveService({
      getItem: () => { throw new Error('blocked') },
      setItem: () => { throw new Error('blocked') },
    })
    expect(readFailure.getSnapshot().persistence).toBe('session')
    expect(readFailure.settleRun({ runId: 'r1', victory: false, kills: 4, wave: 1 })).toBeGreaterThan(0)
    expect(readFailure.getSnapshot().scrap).toBeGreaterThan(0)

    const storage = new MemoryStorage()
    const writeFailure = new SaveService({
      getItem: storage.getItem.bind(storage),
      setItem: () => { throw new Error('quota') },
    })
    writeFailure.settleRun({ runId: 'r2', victory: true, kills: 20, wave: 12 })
    expect(writeFailure.getSnapshot()).toMatchObject({ persistence: 'session', stats: { runs: 1, wins: 1 } })
  })

  it('awards each run once and unlocks branch nodes in order without ads', () => {
    const saves = new SaveService(new MemoryStorage())
    const earned = saves.settleRun({ runId: 'win-1', victory: true, kills: 40, wave: 12 })
    expect(earned).toBeGreaterThan(15)
    expect(saves.settleRun({ runId: 'win-1', victory: true, kills: 40, wave: 12 })).toBe(0)
    expect(saves.purchaseNode('firepower-quick-swap')).toBe('locked')
    expect(saves.purchaseNode('firepower-calibrated-sight')).toBe('purchased')
    expect(saves.purchaseNode('firepower-calibrated-sight')).toBe('already-owned')
  })

  it('grants extra rewarded scrap once and only after run settlement', () => {
    const saves = new SaveService(new MemoryStorage())
    expect(saves.grantRewardedScrap('reward-1', 20)).toBe(0)
    saves.settleRun({ runId: 'reward-1', victory: true, kills: 20, wave: 12 })
    const before = saves.getSnapshot().scrap
    expect(saves.grantRewardedScrap('reward-1', 20)).toBe(20)
    expect(saves.grantRewardedScrap('reward-1', 20)).toBe(0)
    expect(saves.getSnapshot().scrap).toBe(before + 20)
  })

  it('maps purchased workshop nodes into bounded combat options', () => {
    const storage = new MemoryStorage()
    storage.setItem(SAVE_STORAGE_KEY, JSON.stringify({
      schemaVersion: 2,
      scrap: 0,
      workshop: {
        purchased: [
          'firepower-calibrated-sight', 'firepower-quick-swap', 'firepower-module-slot', 'firepower-experimental-ammo',
          'defense-reinforced-plate', 'defense-self-sealing', 'defense-emergency-bulkhead', 'defense-mobile-barrier',
          'recovery-sorting-magnet', 'recovery-parts-crate', 'recovery-structure-scan', 'recovery-blueprint-archive',
        ],
        pinnedCoreId: 'cryo-core-capsule',
      },
      unlocks: { skillIds: [], levelIds: ['sector-seven'] },
      settings: { locale: 'en' },
      stats: { runs: 2, wins: 1, totalKills: 30, bestWave: 12, totalScrapEarned: 100 },
    }))
    const options = createWorkshopCombatOptions(new SaveService(storage).getSnapshot())
    expect(options).toMatchObject({
      fortressHealth: 112,
      initialRerolls: 2,
      pinnedCoreId: 'cryo-core-capsule',
      showAllSynergyHints: true,
      waveRepair: 3,
      lethalGuard: true,
      startingShield: 20,
    })
    expect(options.initialCoreCandidates).toHaveLength(5)
    expect(options.turretDamage).toBeLessThanOrEqual(20)
  })
})
