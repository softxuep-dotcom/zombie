import { CORE_SKILL_IDS, WORKSHOP_NODES, WORKSHOP_NODE_IDS } from './workshopDefinitions'
import { SAVE_SCHEMA_VERSION, type SaveData, type WorkshopNodeId } from './SaveTypes'

export const createDefaultSave = (locale: string | null = null): SaveData => ({
  schemaVersion: SAVE_SCHEMA_VERSION,
  scrap: 0,
  workshop: { purchased: [], pinnedCoreId: null },
  unlocks: { skillIds: [], levelIds: ['sector-seven'] },
  settings: { locale },
  stats: { runs: 0, wins: 0, totalKills: 0, bestWave: 0, totalScrapEarned: 0 },
})

const integer = (value: unknown, fallback = 0): number => typeof value === 'number' && Number.isFinite(value)
  ? Math.max(0, Math.floor(value))
  : fallback

const strings = (value: unknown): string[] => Array.isArray(value)
  ? [...new Set(value.filter((item): item is string => typeof item === 'string'))]
  : []

const validPurchased = (value: unknown): WorkshopNodeId[] => {
  const requested = new Set(strings(value).filter((id): id is WorkshopNodeId => WORKSHOP_NODE_IDS.has(id as WorkshopNodeId)))
  return WORKSHOP_NODES.filter((node) => requested.has(node.id) && (!node.prerequisite || requested.has(node.prerequisite))).map((node) => node.id)
}

type UnknownRecord = Record<string, unknown>
const record = (value: unknown): UnknownRecord => value && typeof value === 'object' ? value as UnknownRecord : {}

export const migrateSave = (raw: unknown, legacyLocale: string | null = null): SaveData => {
  const source = record(raw)
  const version = integer(source.schemaVersion)
  const workshop = record(source.workshop)
  const settings = record(source.settings)
  const stats = record(source.stats)
  const unlocks = record(source.unlocks)

  const purchased = validPurchased(
    version === 0 ? source.workshopNodes
      : version === 1 ? source.purchasedNodes
        : workshop.purchased,
  )
  const candidateLocale = version === 0 ? source.locale : settings.locale
  const locale = typeof candidateLocale === 'string' ? candidateLocale : legacyLocale
  const pinnedCandidate = version >= 2 ? workshop.pinnedCoreId : source.pinnedCoreId
  const pinnedCoreId = typeof pinnedCandidate === 'string' && CORE_SKILL_IDS.includes(pinnedCandidate as typeof CORE_SKILL_IDS[number])
    ? pinnedCandidate
    : null

  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    scrap: integer(source.scrap),
    workshop: { purchased, pinnedCoreId },
    unlocks: {
      skillIds: strings(unlocks.skillIds ?? source.unlockedSkills),
      levelIds: strings(unlocks.levelIds ?? source.unlockedLevels).length > 0
        ? strings(unlocks.levelIds ?? source.unlockedLevels)
        : ['sector-seven'],
    },
    settings: { locale },
    stats: {
      runs: integer(stats.runs ?? source.runs),
      wins: integer(stats.wins ?? source.wins),
      totalKills: integer(stats.totalKills ?? source.totalKills),
      bestWave: integer(stats.bestWave ?? source.bestWave),
      totalScrapEarned: integer(stats.totalScrapEarned ?? source.totalScrapEarned),
    },
  }
}
