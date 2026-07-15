export const SKILL_FAMILIES = ['kinetic', 'cryo', 'arc', 'thermal', 'engineering'] as const

export type SkillFamily = (typeof SKILL_FAMILIES)[number]
export type SkillStage = 'core' | 'calibration' | 'specialization' | 'deepening' | 'overclock' | 'ultimate'
export type ActiveSynergy = 'ice-shatter' | 'thermal-shock' | 'plasma-embers' | 'drone-grid' | 'auto-reload'

export type SynergyDefinition = {
  id: ActiveSynergy
  titleKey: string
  families: readonly [SkillFamily, SkillFamily]
  descriptionKey: string
}

export type SkillDefinition = {
  kind: 'skill'
  id: string
  family: SkillFamily
  stage: SkillStage
  familyRank: number
  maxCardLevel: number
  specialization?: string
  prerequisites: string[]
  tags: string[]
  effectId: string
  titleKey: string
  descriptionKey: string
  values: Record<string, number>
  weight?: number
}

export type UtilityDefinition = {
  kind: 'utility'
  id: string
  maxCardLevel: number
  effectId: string
  titleKey: string
  descriptionKey: string
  weight?: number
}

export type DraftDefinition = SkillDefinition | UtilityDefinition

export type SkillCardSnapshot = {
  id: string
  family: SkillFamily | 'utility'
  stage: SkillStage | 'utility'
  titleKey: string
  descriptionKey: string
  nextLevel: number
  specialization?: string
  synergyHints: ActiveSynergy[]
}

export type FamilyProgressSnapshot = {
  family: SkillFamily
  rank: number
  specialization?: string
  cardLevels: Record<string, number>
}

export type SkillSystemSnapshot = {
  families: FamilyProgressSnapshot[]
  activeSynergies: ActiveSynergy[]
  draft: SkillCardSnapshot[] | null
  rerollsRemaining: number
  upgradesChosen: number
  installedCoreCount: number
  poolExhausted: boolean
}

export type SkillModifiers = {
  kinetic: {
    active: boolean
    damageMultiplier: number
    fireIntervalMultiplier: number
    projectileSpeedMultiplier: number
    projectileScale: number
    knockback: number
    collisionDamage: number
    penetration: number
    returning: boolean
    returnPenetration: number
    shockwave: boolean
    chainKnockback: boolean
    railUltimate: boolean
    impactUltimate: boolean
  }
  cryo: {
    active: boolean
    interval: number
    radius: number
    damage: number
    coldPerBurst: number
    slowPerStack: number
    deepFreeze: boolean
    frozenDamageMultiplier: number
    spreadOnDeath: boolean
    zeroCorridor: boolean
    mist: boolean
    mistDamage: number
    mistDuration: number
    mistDrift: boolean
    whiteout: boolean
  }
  arc: {
    active: boolean
    interval: number
    damage: number
    jumps: number
    jumpRange: number
    recursive: boolean
    overload: boolean
    groundPulse: boolean
    feedback: boolean
    thunderNet: boolean
    thunderCore: boolean
  }
  thermal: {
    active: boolean
    interval: number
    radius: number
    impactDamage: number
    burnDamage: number
    maxBurnStacks: number
    pool: boolean
    emberSpread: boolean
    poolConnect: boolean
    furnaceTide: boolean
    sticky: boolean
    armorMelt: boolean
    runaway: boolean
    meltdown: boolean
  }
  engineering: {
    active: boolean
    interval: number
    damage: number
    repair: number
    replicate: boolean
    coordinatedAim: boolean
    miniDrone: boolean
    swarm: boolean
    overheal: boolean
    decoy: boolean
    emergency: boolean
    fortressRestart: boolean
  }
  utility: {
    aimAssist: number
    experienceMultiplier: number
  }
  synergies: Record<ActiveSynergy, boolean>
  iceShatter: boolean
}
