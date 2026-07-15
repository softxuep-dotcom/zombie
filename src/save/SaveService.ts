import { createDefaultSave, migrateSave } from './migrations'
import { CORE_SKILL_IDS, WORKSHOP_NODES, hasNode } from './workshopDefinitions'
import type { RunResult, SaveData, SaveSnapshot, WorkshopNodeId } from './SaveTypes'

export const SAVE_STORAGE_KEY = 'fogline.save'
export const LEGACY_LOCALE_STORAGE_KEY = 'fogline.settings.locale'

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>
export type PurchaseResult = 'purchased' | 'already-owned' | 'locked' | 'insufficient-scrap' | 'unknown-node'

const clone = (save: SaveData): SaveData => JSON.parse(JSON.stringify(save)) as SaveData

export class SaveService {
  private saveData: SaveData
  private persistence: 'local' | 'session' = 'local'
  private readonly settledRuns = new Set<string>()
  private readonly rewardedScrapRuns = new Set<string>()
  private readonly listeners = new Set<() => void>()

  constructor(private readonly storage?: StorageLike) {
    this.saveData = this.load()
  }

  getSnapshot(): SaveSnapshot {
    return { ...clone(this.saveData), persistence: this.persistence }
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  purchaseNode(id: WorkshopNodeId): PurchaseResult {
    const node = WORKSHOP_NODES.find((candidate) => candidate.id === id)
    if (!node) return 'unknown-node'
    if (hasNode(this.saveData, id)) return 'already-owned'
    if (node.prerequisite && !hasNode(this.saveData, node.prerequisite)) return 'locked'
    if (this.saveData.scrap < node.cost) return 'insufficient-scrap'
    this.saveData.scrap -= node.cost
    this.saveData.workshop.purchased.push(id)
    this.persistAndNotify()
    return 'purchased'
  }

  setPinnedCore(id: string | null): boolean {
    if (id !== null && !CORE_SKILL_IDS.includes(id as typeof CORE_SKILL_IDS[number])) return false
    if (!hasNode(this.saveData, 'recovery-blueprint-archive')) return false
    this.saveData.workshop.pinnedCoreId = id
    this.persistAndNotify()
    return true
  }

  settleRun(result: RunResult): number {
    if (this.settledRuns.has(result.runId)) return 0
    this.settledRuns.add(result.runId)
    const base = 4 + Math.max(0, Math.floor(result.kills / 4)) + Math.max(1, result.wave) * 2 + (result.victory ? 45 : 0)
    const multiplier = hasNode(this.saveData, 'recovery-sorting-magnet') ? 1.15 : 1
    const earned = Math.max(1, Math.round(base * multiplier))
    this.saveData.scrap += earned
    this.saveData.stats.runs += 1
    this.saveData.stats.wins += Number(result.victory)
    this.saveData.stats.totalKills += Math.max(0, Math.floor(result.kills))
    this.saveData.stats.bestWave = Math.max(this.saveData.stats.bestWave, Math.max(1, Math.floor(result.wave)))
    this.saveData.stats.totalScrapEarned += earned
    this.persistAndNotify()
    return earned
  }

  grantRewardedScrap(runId: string, amount: number): number {
    if (!this.settledRuns.has(runId) || this.rewardedScrapRuns.has(runId)) return 0
    const granted = Math.max(1, Math.floor(amount))
    this.rewardedScrapRuns.add(runId)
    this.saveData.scrap += granted
    this.saveData.stats.totalScrapEarned += granted
    this.persistAndNotify()
    return granted
  }

  setLocale(locale: string): void {
    this.saveData.settings.locale = locale
    this.persistAndNotify()
  }

  getLocale(): string | null {
    return this.saveData.settings.locale
  }

  reset(): void {
    this.saveData = createDefaultSave(this.saveData.settings.locale)
    this.settledRuns.clear()
    this.rewardedScrapRuns.clear()
    this.persistAndNotify()
  }

  private load(): SaveData {
    if (!this.storage) {
      this.persistence = 'session'
      return createDefaultSave()
    }
    try {
      const stored = this.storage.getItem(SAVE_STORAGE_KEY)
      const legacyLocale = this.storage.getItem(LEGACY_LOCALE_STORAGE_KEY)
      const migrated = stored === null ? createDefaultSave(legacyLocale) : migrateSave(JSON.parse(stored), legacyLocale)
      this.storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(migrated))
      return migrated
    } catch {
      this.persistence = 'session'
      return createDefaultSave()
    }
  }

  private persistAndNotify(): void {
    if (this.storage && this.persistence === 'local') {
      try {
        this.storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(this.saveData))
      } catch {
        this.persistence = 'session'
      }
    }
    for (const listener of this.listeners) listener()
  }
}
