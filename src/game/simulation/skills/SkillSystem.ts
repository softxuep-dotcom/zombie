import { SKILL_DEFINITIONS, SYNERGY_DEFINITIONS, UTILITY_DEFINITIONS } from '../../data/skills/skillDefinitions'
import { SeededRandom } from '../SeededRandom'
import { assertValidSkillDefinitions } from './SkillValidator'
import {
  SKILL_FAMILIES,
  type ActiveSynergy,
  type DraftDefinition,
  type FamilyProgressSnapshot,
  type SkillCardSnapshot,
  type SkillFamily,
  type SkillModifiers,
  type SkillSystemSnapshot,
} from './SkillTypes'

assertValidSkillDefinitions(SKILL_DEFINITIONS)

type MutableFamilyProgress = {
  rank: number
  specialization?: string
  cardLevels: Record<string, number>
}

type SkillSystemOptions = {
  initialRerolls?: number
  initialCoreCandidates?: readonly string[]
  pinnedCoreId?: string
  showAllSynergyHints?: boolean
}

const MAX_INSTALLED_CORES = 3

export class SkillSystem {
  private readonly random: SeededRandom
  private readonly skillById = new Map(SKILL_DEFINITIONS.map((definition) => [definition.id, definition]))
  private readonly utilityById = new Map(UTILITY_DEFINITIONS.map((definition) => [definition.id, definition]))
  private readonly progress = new Map<SkillFamily, MutableFamilyProgress>()
  private readonly utilityLevels = new Map<string, number>()
  private currentDraftIds: string[] | null = null
  private rerollsRemaining: number
  private upgradesChosen = 0
  private readonly initialCoreCandidates: readonly string[]
  private readonly pinnedCoreId?: string
  private readonly showAllSynergyHints: boolean

  constructor(seed: number, options: SkillSystemOptions = {}) {
    this.random = new SeededRandom(seed)
    this.rerollsRemaining = Math.max(0, Math.floor(options.initialRerolls ?? 1))
    this.initialCoreCandidates = options.initialCoreCandidates ?? ['kinetic-core-rivet', 'cryo-core-capsule', 'arc-core-coil']
    this.pinnedCoreId = options.pinnedCoreId
    this.showAllSynergyHints = options.showAllSynergyHints ?? false
    for (const family of SKILL_FAMILIES) {
      this.progress.set(family, { rank: 0, cardLevels: {} })
    }
  }

  openDraft(): SkillCardSnapshot[] {
    if (!this.currentDraftIds) {
      this.currentDraftIds = this.buildDraft()
    }
    return this.currentDraftIds.map((id) => this.toCardSnapshot(this.getDefinition(id)))
  }

  reroll(): boolean {
    if (!this.currentDraftIds || this.currentDraftIds.length === 0 || this.rerollsRemaining === 0) {
      return false
    }
    const previous = new Set(this.currentDraftIds)
    this.rerollsRemaining -= 1
    this.currentDraftIds = this.buildDraft(previous)
    return true
  }

  selectDraftCard(index: number): DraftDefinition {
    if (!this.currentDraftIds || index < 0 || index >= this.currentDraftIds.length) {
      throw new Error(`Invalid draft selection index ${index}`)
    }
    const definition = this.applyCard(this.currentDraftIds[index]!)
    this.currentDraftIds = null
    return definition
  }

  applyCard(id: string, countAsUpgrade = true): DraftDefinition {
    const definition = this.getDefinition(id)
    if (definition.kind === 'utility') {
      const currentLevel = this.utilityLevels.get(id) ?? 0
      if (currentLevel >= definition.maxCardLevel) {
        throw new Error(`Utility card ${id} is already at max level`)
      }
      this.utilityLevels.set(id, currentLevel + 1)
      this.upgradesChosen += Number(countAsUpgrade)
      return definition
    }
    const eligibleIds = new Set(this.getEligibleSkillIds(definition.family))
    if (!eligibleIds.has(id)) {
      throw new Error(`Skill card ${id} is not eligible for current family progress`)
    }
    const family = this.progress.get(definition.family)!
    family.rank += 1
    family.cardLevels[id] = (family.cardLevels[id] ?? 0) + 1
    if (definition.stage === 'specialization') {
      family.specialization = definition.specialization
    }
    this.upgradesChosen += Number(countAsUpgrade)
    return definition
  }

  getEligibleSkillIds(family: SkillFamily): string[] {
    const state = this.progress.get(family)!
    const definitions = SKILL_DEFINITIONS.filter((definition) => definition.family === family)
    if (state.rank === 0) {
      if (this.getInstalledCoreCount() >= MAX_INSTALLED_CORES) {
        return []
      }
      return definitions.filter((definition) => definition.stage === 'core').map((definition) => definition.id)
    }
    if (state.rank === 1 || state.rank === 2) {
      return definitions
        .filter((definition) => definition.stage === 'calibration')
        .filter((definition) => (state.cardLevels[definition.id] ?? 0) < definition.maxCardLevel)
        .map((definition) => definition.id)
    }
    if (state.rank === 3) {
      return definitions.filter((definition) => definition.stage === 'specialization').map((definition) => definition.id)
    }
    if (state.rank >= 4 && state.rank < 7) {
      return definitions
        .filter((definition) => definition.familyRank === state.rank + 1)
        .filter((definition) => definition.specialization === state.specialization)
        .map((definition) => definition.id)
    }
    return []
  }

  getSnapshot(): SkillSystemSnapshot {
    return {
      families: SKILL_FAMILIES.map((family) => this.getFamilySnapshot(family)),
      activeSynergies: this.getActiveSynergies(),
      draft: this.currentDraftIds?.map((id) => this.toCardSnapshot(this.getDefinition(id))) ?? null,
      rerollsRemaining: this.rerollsRemaining,
      upgradesChosen: this.upgradesChosen,
      installedCoreCount: this.getInstalledCoreCount(),
      poolExhausted: this.getAllEligibleIds().length === 0,
    }
  }

  getModifiers(): SkillModifiers {
    const level = (id: string): number => {
      const skill = this.skillById.get(id)
      return skill ? (this.progress.get(skill.family)!.cardLevels[id] ?? 0) : (this.utilityLevels.get(id) ?? 0)
    }
    const active = (family: SkillFamily): boolean => this.progress.get(family)!.rank > 0
    const kineticPressure = level('kinetic-cal-pressure')
    const kineticBreech = level('kinetic-cal-breech')
    const kineticFins = level('kinetic-cal-fins')
    const cryoConcentrate = level('cryo-cal-concentrate')
    const cryoVessel = level('cryo-cal-vessel')
    const cryoRapid = level('cryo-cal-rapid')
    const arcVoltage = level('arc-cal-voltage')
    const arcCapacitor = level('arc-cal-capacitor')
    const arcConductor = level('arc-cal-conductor')
    const thermalTemperature = level('thermal-cal-temperature')
    const thermalCasing = level('thermal-cal-casing')
    const thermalReload = level('thermal-cal-reload')
    const engineeringBattery = level('engineering-cal-battery')
    const engineeringTools = level('engineering-cal-tools')
    const engineeringMount = level('engineering-cal-mount')
    const activeSynergies = this.getActiveSynergies()
    const synergyRecord = Object.fromEntries(
      SYNERGY_DEFINITIONS.map((definition) => [definition.id, activeSynergies.includes(definition.id)]),
    ) as Record<ActiveSynergy, boolean>

    return {
      kinetic: {
        active: active('kinetic'),
        damageMultiplier: active('kinetic') ? 1.3 + kineticPressure * 0.18 : 1,
        fireIntervalMultiplier: Math.max(0.55, 1 - kineticBreech * 0.15),
        projectileSpeedMultiplier: 1 + kineticFins * 0.18,
        projectileScale: 1 + kineticPressure * 0.12,
        knockback: active('kinetic') ? 0.018 + kineticFins * 0.008 + (level('kinetic-spec-impact') ? 0.055 : 0) : 0,
        collisionDamage: level('kinetic-spec-impact') ? 10 : 0,
        penetration: level('kinetic-spec-rail') ? 2 : 0,
        returning: level('kinetic-rail-return') > 0,
        returnPenetration: level('kinetic-rail-loop') ? 2 : 0,
        shockwave: level('kinetic-impact-ring') > 0,
        chainKnockback: level('kinetic-impact-chain') > 0,
        railUltimate: level('kinetic-rail-ultimate') > 0,
        impactUltimate: level('kinetic-impact-ultimate') > 0,
      },
      cryo: {
        active: active('cryo'),
        interval: 2.2 * Math.max(0.55, 1 - cryoRapid * 0.16),
        radius: 0.14 + cryoVessel * 0.035 + (level('cryo-mist-stack') ? 0.04 : 0),
        damage: 4 + cryoConcentrate * 2,
        coldPerBurst: 1,
        slowPerStack: 0.08 + cryoConcentrate * 0.03,
        deepFreeze: level('cryo-spec-deep') > 0,
        frozenDamageMultiplier: 1 + cryoConcentrate * 0.15 + (level('cryo-deep-brittle') ? 0.35 : 0),
        spreadOnDeath: level('cryo-deep-spread') > 0,
        zeroCorridor: level('cryo-deep-ultimate') > 0,
        mist: level('cryo-spec-mist') > 0,
        mistDamage: 2 + (level('cryo-mist-stack') ? 2 : 0),
        mistDuration: level('cryo-spec-mist') ? 3 : 0,
        mistDrift: level('cryo-mist-drift') > 0,
        whiteout: level('cryo-mist-ultimate') > 0,
      },
      arc: {
        active: active('arc'),
        interval: 1.8 * Math.max(0.55, 1 - arcCapacitor * 0.15),
        damage: 10 + arcVoltage * 4,
        jumps: Math.max(1, 2 + (level('arc-spec-chain') ? 2 : 0) - (level('arc-spec-overload') ? 1 : 0)),
        jumpRange: 0.17 + arcConductor * 0.045,
        recursive: level('arc-chain-recursive') > 0,
        overload: level('arc-spec-overload') > 0,
        groundPulse: level('arc-overload-pulse') > 0,
        feedback: level('arc-overload-feedback') > 0,
        thunderNet: level('arc-chain-ultimate') > 0,
        thunderCore: level('arc-overload-ultimate') > 0,
      },
      thermal: {
        active: active('thermal'),
        interval: 2.6 * Math.max(0.55, 1 - thermalReload * 0.15),
        radius: 0.13 + thermalCasing * 0.035,
        impactDamage: 8 + thermalTemperature * 2,
        burnDamage: 3 + thermalTemperature * 1.5,
        maxBurnStacks: 3 + thermalTemperature,
        pool: level('thermal-spec-pool') > 0,
        emberSpread: level('thermal-pool-ember') > 0,
        poolConnect: level('thermal-pool-converge') > 0,
        furnaceTide: level('thermal-pool-ultimate') > 0,
        sticky: level('thermal-spec-sticky') > 0,
        armorMelt: level('thermal-sticky-melt') > 0,
        runaway: level('thermal-sticky-runaway') > 0,
        meltdown: level('thermal-sticky-ultimate') > 0,
      },
      engineering: {
        active: active('engineering'),
        interval: 2.4 * Math.max(0.55, 1 - engineeringBattery * 0.15),
        damage: 7 + engineeringMount * 3,
        repair: 4 + engineeringTools * 2,
        replicate: level('engineering-spec-swarm') > 0,
        coordinatedAim: level('engineering-swarm-aim') > 0,
        miniDrone: level('engineering-swarm-mini') > 0,
        swarm: level('engineering-swarm-ultimate') > 0,
        overheal: level('engineering-spec-fortress') > 0,
        decoy: level('engineering-fortress-decoy') > 0,
        emergency: level('engineering-fortress-emergency') > 0,
        fortressRestart: level('engineering-fortress-ultimate') > 0,
      },
      utility: {
        aimAssist: level('utility-aim-assist') * 0.04,
        experienceMultiplier: 1 + level('utility-energy-recovery') * 0.1,
      },
      synergies: synergyRecord,
      iceShatter: synergyRecord['ice-shatter'],
    }
  }

  private buildDraft(exclude = new Set<string>()): string[] {
    if (this.upgradesChosen === 0) {
      const candidates = [...new Set(this.initialCoreCandidates)].filter((id) => this.skillById.get(id)?.stage === 'core')
      const first = this.pinnedCoreId && candidates.includes(this.pinnedCoreId)
        ? [this.pinnedCoreId, ...this.weightedSample(candidates.filter((id) => id !== this.pinnedCoreId), 2)]
        : candidates.length <= 3 ? candidates : this.weightedSample(candidates, 3)
      if (exclude.size === 0) {
        return first
      }
      return this.weightedSample(this.getAllEligibleIds().filter((id) => !exclude.has(id)), 3)
    }
    const specializationFamily = SKILL_FAMILIES.find((family) => this.progress.get(family)!.rank === 3)
    if (specializationFamily) {
      const pair = this.getEligibleSkillIds(specializationFamily)
      const extra = this.weightedSample(this.getAllEligibleIds().filter((id) => !pair.includes(id)), 1)[0]
      return extra ? [...pair, extra] : pair
    }
    const allEligible = this.getAllEligibleIds()
    if (allEligible.length === 0) {
      return []
    }
    let candidates = allEligible.filter((id) => !exclude.has(id))
    if (candidates.length === 0) {
      candidates = allEligible
    }
    const installed = candidates.filter((id) => {
      const definition = this.skillById.get(id)
      return definition ? this.progress.get(definition.family)!.rank > 0 : false
    })
    const result: string[] = []
    const guaranteed = this.weightedSample(installed, 1)[0]
    if (guaranteed) {
      result.push(guaranteed)
    }
    result.push(...this.weightedSample(candidates.filter((id) => !result.includes(id)), 3 - result.length))
    if (result.length < Math.min(3, allEligible.length)) {
      result.push(...this.weightedSample(allEligible.filter((id) => !result.includes(id)), 3 - result.length))
    }
    return result
  }

  private getAllEligibleIds(): string[] {
    const skillIds = SKILL_FAMILIES.flatMap((family) => this.getEligibleSkillIds(family))
    const utilityIds = UTILITY_DEFINITIONS
      .filter((definition) => (this.utilityLevels.get(definition.id) ?? 0) < definition.maxCardLevel)
      .map((definition) => definition.id)
    return [...skillIds, ...utilityIds]
  }

  private weightedSample(ids: readonly string[], count: number): string[] {
    const pool = [...new Set(ids)]
    const result: string[] = []
    while (pool.length > 0 && result.length < count) {
      const weights = pool.map((id) => this.getCardWeight(id))
      const total = weights.reduce((sum, weight) => sum + weight, 0)
      let roll = this.random.next() * total
      let selectedIndex = pool.length - 1
      for (let index = 0; index < pool.length; index += 1) {
        roll -= weights[index]!
        if (roll <= 0) {
          selectedIndex = index
          break
        }
      }
      result.push(pool.splice(selectedIndex, 1)[0]!)
    }
    return result
  }

  private getCardWeight(id: string): number {
    const definition = this.getDefinition(id)
    if (definition.kind === 'utility') {
      return definition.weight ?? 0.7
    }
    const installed = this.progress.get(definition.family)!.rank > 0
    return (definition.weight ?? 1) * (installed ? 2.25 : 0.8)
  }

  private getInstalledCoreCount(): number {
    return SKILL_FAMILIES.filter((family) => this.progress.get(family)!.rank > 0).length
  }

  private getFamilySnapshot(family: SkillFamily): FamilyProgressSnapshot {
    const state = this.progress.get(family)!
    return { family, rank: state.rank, specialization: state.specialization, cardLevels: { ...state.cardLevels } }
  }

  private getActiveSynergies(): ActiveSynergy[] {
    return SYNERGY_DEFINITIONS
      .filter((definition) => definition.families.every((family) => this.progress.get(family)!.rank >= 4))
      .map((definition) => definition.id)
  }

  private toCardSnapshot(definition: DraftDefinition): SkillCardSnapshot {
    const currentLevel = definition.kind === 'skill'
      ? this.progress.get(definition.family)!.cardLevels[definition.id] ?? 0
      : this.utilityLevels.get(definition.id) ?? 0
    const synergyHints = definition.kind === 'skill'
      ? SYNERGY_DEFINITIONS
          .filter((synergy) => synergy.families.includes(definition.family))
          .filter((synergy) => this.showAllSynergyHints || synergy.families.some((family) => family !== definition.family && this.progress.get(family)!.rank > 0))
          .map((synergy) => synergy.id)
      : []
    return {
      id: definition.id,
      family: definition.kind === 'skill' ? definition.family : 'utility',
      stage: definition.kind === 'skill' ? definition.stage : 'utility',
      titleKey: definition.titleKey,
      descriptionKey: definition.descriptionKey,
      nextLevel: currentLevel + 1,
      specialization: definition.kind === 'skill' ? definition.specialization : undefined,
      synergyHints,
    }
  }

  private getDefinition(id: string): DraftDefinition {
    const definition = this.skillById.get(id) ?? this.utilityById.get(id)
    if (!definition) {
      throw new Error(`Unknown skill card ${id}`)
    }
    return definition
  }
}
