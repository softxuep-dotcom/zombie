import type { CombatOptions } from '../game/simulation/CombatTypes'
import type { SaveData, WorkshopBranch, WorkshopNodeId } from './SaveTypes'

export type WorkshopNodeDefinition = {
  id: WorkshopNodeId
  branch: WorkshopBranch
  tier: number
  cost: number
  titleKey: string
  descriptionKey: string
  prerequisite?: WorkshopNodeId
}

const branch = (
  name: WorkshopBranch,
  entries: readonly [WorkshopNodeId, number][],
): WorkshopNodeDefinition[] => entries.map(([id, cost], index) => ({
  id,
  branch: name,
  tier: index + 1,
  cost,
  titleKey: `workshop.node.${id}.title`,
  descriptionKey: `workshop.node.${id}.description`,
  prerequisite: entries[index - 1]?.[0],
}))

export const WORKSHOP_NODES: readonly WorkshopNodeDefinition[] = [
  ...branch('firepower', [
    ['firepower-calibrated-sight', 15],
    ['firepower-quick-swap', 35],
    ['firepower-module-slot', 65],
    ['firepower-experimental-ammo', 110],
  ]),
  ...branch('defense', [
    ['defense-reinforced-plate', 15],
    ['defense-self-sealing', 35],
    ['defense-emergency-bulkhead', 65],
    ['defense-mobile-barrier', 110],
  ]),
  ...branch('recovery', [
    ['recovery-sorting-magnet', 15],
    ['recovery-parts-crate', 35],
    ['recovery-structure-scan', 65],
    ['recovery-blueprint-archive', 110],
  ]),
]

export const WORKSHOP_NODE_IDS = new Set<WorkshopNodeId>(WORKSHOP_NODES.map((node) => node.id))
export const CORE_SKILL_IDS = [
  'kinetic-core-rivet',
  'cryo-core-capsule',
  'arc-core-coil',
  'thermal-core-grenade',
  'engineering-core-drone',
] as const

export const hasNode = (save: SaveData, id: WorkshopNodeId): boolean => save.workshop.purchased.includes(id)

export const createWorkshopCombatOptions = (save: SaveData): CombatOptions => {
  const startingSkillCards: string[] = []
  if (hasNode(save, 'recovery-parts-crate')) {
    const utility = ['utility-reinforced-armor', 'utility-aim-assist', 'utility-energy-recovery']
    startingSkillCards.push(utility[save.stats.runs % utility.length]!)
  }
  const coreCandidates = ['kinetic-core-rivet', 'cryo-core-capsule', 'arc-core-coil']
  if (hasNode(save, 'firepower-module-slot')) coreCandidates.push('thermal-core-grenade')
  if (hasNode(save, 'firepower-experimental-ammo')) coreCandidates.push('engineering-core-drone')

  return {
    fortressHealth: 100 + (hasNode(save, 'defense-reinforced-plate') ? 12 : 0),
    turretDamage: 18 * (hasNode(save, 'firepower-experimental-ammo') ? 1.08 : 1),
    aimAssistBonus: hasNode(save, 'firepower-calibrated-sight') ? 0.025 : 0,
    initialRerolls: hasNode(save, 'firepower-quick-swap') ? 2 : 1,
    initialCoreCandidates: coreCandidates,
    pinnedCoreId: hasNode(save, 'recovery-blueprint-archive') ? save.workshop.pinnedCoreId ?? undefined : undefined,
    showAllSynergyHints: hasNode(save, 'recovery-structure-scan'),
    startingSkillCards,
    waveRepair: hasNode(save, 'defense-self-sealing') ? 3 : 0,
    lethalGuard: hasNode(save, 'defense-emergency-bulkhead'),
    startingShield: hasNode(save, 'defense-mobile-barrier') ? 20 : 0,
  }
}
