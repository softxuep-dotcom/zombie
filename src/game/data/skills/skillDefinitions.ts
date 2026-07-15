import type { SkillDefinition, SynergyDefinition, UtilityDefinition } from '../../simulation/skills/SkillTypes'
import { EXTENDED_SKILL_DEFINITIONS } from './extendedSkillDefinitions'

type SkillData = Omit<SkillDefinition, 'titleKey' | 'descriptionKey'>
type SynergyData = Omit<SynergyDefinition, 'titleKey' | 'descriptionKey'>
type UtilityData = Omit<UtilityDefinition, 'titleKey' | 'descriptionKey'>

const localizeSkill = (definition: SkillData): SkillDefinition => ({
  ...definition,
  titleKey: `skill.${definition.id}.title`,
  descriptionKey: `skill.${definition.id}.description`,
})

const localizeUtility = (definition: UtilityData): UtilityDefinition => ({
  ...definition,
  titleKey: `skill.${definition.id}.title`,
  descriptionKey: `skill.${definition.id}.description`,
})

const BASE_SKILL_DATA: readonly SkillData[] = [
  {
    kind: 'skill', id: 'kinetic-core-rivet', family: 'kinetic', stage: 'core', familyRank: 1,
    maxCardLevel: 1, prerequisites: [], tags: ['projectile', 'knockback'], effectId: 'kinetic-core', values: { damageBonus: 6, knockback: 0.018 },
  },
  {
    kind: 'skill', id: 'kinetic-cal-pressure', family: 'kinetic', stage: 'calibration', familyRank: 2,
    maxCardLevel: 2, prerequisites: ['kinetic-core-rivet'], tags: ['damage', 'size'], effectId: 'kinetic-pressure', values: { damageMultiplier: 0.18, size: 0.12 },
  },
  {
    kind: 'skill', id: 'kinetic-cal-breech', family: 'kinetic', stage: 'calibration', familyRank: 2,
    maxCardLevel: 2, prerequisites: ['kinetic-core-rivet'], tags: ['fire-rate'], effectId: 'kinetic-breech', values: { intervalMultiplier: 0.15 },
  },
  {
    kind: 'skill', id: 'kinetic-cal-fins', family: 'kinetic', stage: 'calibration', familyRank: 2,
    maxCardLevel: 2, prerequisites: ['kinetic-core-rivet'], tags: ['speed', 'knockback'], effectId: 'kinetic-fins', values: { speedMultiplier: 0.18, knockback: 0.008 },
  },
  {
    kind: 'skill', id: 'kinetic-spec-rail', family: 'kinetic', stage: 'specialization', familyRank: 4,
    maxCardLevel: 1, specialization: 'rail', prerequisites: ['kinetic-core-rivet'], tags: ['penetration'], effectId: 'kinetic-rail', values: { penetration: 2 },
  },
  {
    kind: 'skill', id: 'kinetic-rail-return', family: 'kinetic', stage: 'deepening', familyRank: 5,
    maxCardLevel: 1, specialization: 'rail', prerequisites: ['kinetic-spec-rail'], tags: ['return'], effectId: 'kinetic-return', values: { returnDamage: 0.75 },
  },
  {
    kind: 'skill', id: 'kinetic-rail-loop', family: 'kinetic', stage: 'overclock', familyRank: 6,
    maxCardLevel: 1, specialization: 'rail', prerequisites: ['kinetic-rail-return'], tags: ['return', 'penetration'], effectId: 'kinetic-loop', values: { returnPenetration: 2 },
  },
  {
    kind: 'skill', id: 'kinetic-rail-ultimate', family: 'kinetic', stage: 'ultimate', familyRank: 7,
    maxCardLevel: 1, specialization: 'rail', prerequisites: ['kinetic-rail-loop'], tags: ['barrage'], effectId: 'kinetic-rail-ultimate', values: { interval: 5, count: 5 },
  },
  {
    kind: 'skill', id: 'kinetic-spec-impact', family: 'kinetic', stage: 'specialization', familyRank: 4,
    maxCardLevel: 1, specialization: 'impact', prerequisites: ['kinetic-core-rivet'], tags: ['knockback', 'collision'], effectId: 'kinetic-impact', values: { knockback: 0.055, collisionDamage: 10 },
  },
  {
    kind: 'skill', id: 'kinetic-impact-ring', family: 'kinetic', stage: 'deepening', familyRank: 5,
    maxCardLevel: 1, specialization: 'impact', prerequisites: ['kinetic-spec-impact'], tags: ['area'], effectId: 'kinetic-impact-ring', values: { radius: 0.1, damage: 8 },
  },
  {
    kind: 'skill', id: 'kinetic-impact-chain', family: 'kinetic', stage: 'overclock', familyRank: 6,
    maxCardLevel: 1, specialization: 'impact', prerequisites: ['kinetic-impact-ring'], tags: ['chain-knockback'], effectId: 'kinetic-impact-chain', values: { chainKnockback: 0.025 },
  },
  {
    kind: 'skill', id: 'kinetic-impact-ultimate', family: 'kinetic', stage: 'ultimate', familyRank: 7,
    maxCardLevel: 1, specialization: 'impact', prerequisites: ['kinetic-impact-chain'], tags: ['line-barrage'], effectId: 'kinetic-impact-ultimate', values: { interval: 5, damage: 22 },
  },
  {
    kind: 'skill', id: 'cryo-core-capsule', family: 'cryo', stage: 'core', familyRank: 1,
    maxCardLevel: 1, prerequisites: [], tags: ['cold', 'area'], effectId: 'cryo-core', values: { interval: 2.2, radius: 0.14, damage: 4 },
  },
  {
    kind: 'skill', id: 'cryo-cal-concentrate', family: 'cryo', stage: 'calibration', familyRank: 2,
    maxCardLevel: 2, prerequisites: ['cryo-core-capsule'], tags: ['slow', 'damage'], effectId: 'cryo-concentrate', values: { slow: 0.03, frozenDamage: 0.15 },
  },
  {
    kind: 'skill', id: 'cryo-cal-vessel', family: 'cryo', stage: 'calibration', familyRank: 2,
    maxCardLevel: 2, prerequisites: ['cryo-core-capsule'], tags: ['radius'], effectId: 'cryo-vessel', values: { radius: 0.035 },
  },
  {
    kind: 'skill', id: 'cryo-cal-rapid', family: 'cryo', stage: 'calibration', familyRank: 2,
    maxCardLevel: 2, prerequisites: ['cryo-core-capsule'], tags: ['fire-rate'], effectId: 'cryo-rapid', values: { intervalMultiplier: 0.16 },
  },
  {
    kind: 'skill', id: 'cryo-spec-deep', family: 'cryo', stage: 'specialization', familyRank: 4,
    maxCardLevel: 1, specialization: 'deep', prerequisites: ['cryo-core-capsule'], tags: ['freeze'], effectId: 'cryo-deep', values: { freezeDuration: 2.4 },
  },
  {
    kind: 'skill', id: 'cryo-deep-brittle', family: 'cryo', stage: 'deepening', familyRank: 5,
    maxCardLevel: 1, specialization: 'deep', prerequisites: ['cryo-spec-deep'], tags: ['vulnerability'], effectId: 'cryo-brittle', values: { multiplier: 0.35 },
  },
  {
    kind: 'skill', id: 'cryo-deep-spread', family: 'cryo', stage: 'overclock', familyRank: 6,
    maxCardLevel: 1, specialization: 'deep', prerequisites: ['cryo-deep-brittle'], tags: ['spread'], effectId: 'cryo-spread', values: { radius: 0.14, stacks: 2 },
  },
  {
    kind: 'skill', id: 'cryo-deep-ultimate', family: 'cryo', stage: 'ultimate', familyRank: 7,
    maxCardLevel: 1, specialization: 'deep', prerequisites: ['cryo-deep-spread'], tags: ['corridor'], effectId: 'cryo-deep-ultimate', values: { interval: 5, width: 0.22 },
  },
  {
    kind: 'skill', id: 'cryo-spec-mist', family: 'cryo', stage: 'specialization', familyRank: 4,
    maxCardLevel: 1, specialization: 'mist', prerequisites: ['cryo-core-capsule'], tags: ['mist', 'area'], effectId: 'cryo-mist', values: { duration: 3, damage: 2 },
  },
  {
    kind: 'skill', id: 'cryo-mist-stack', family: 'cryo', stage: 'deepening', familyRank: 5,
    maxCardLevel: 1, specialization: 'mist', prerequisites: ['cryo-spec-mist'], tags: ['mist', 'area'], effectId: 'cryo-mist-stack', values: { radius: 0.04, damage: 2 },
  },
  {
    kind: 'skill', id: 'cryo-mist-drift', family: 'cryo', stage: 'overclock', familyRank: 6,
    maxCardLevel: 1, specialization: 'mist', prerequisites: ['cryo-mist-stack'], tags: ['mist', 'tracking'], effectId: 'cryo-mist-drift', values: { driftSpeed: 0.04 },
  },
  {
    kind: 'skill', id: 'cryo-mist-ultimate', family: 'cryo', stage: 'ultimate', familyRank: 7,
    maxCardLevel: 1, specialization: 'mist', prerequisites: ['cryo-mist-drift'], tags: ['whiteout'], effectId: 'cryo-mist-ultimate', values: { interval: 5, radius: 0.42 },
  },
]

export const SKILL_DEFINITIONS: readonly SkillDefinition[] = [
  ...BASE_SKILL_DATA.map(localizeSkill),
  ...EXTENDED_SKILL_DEFINITIONS,
]

const SYNERGY_DATA: readonly SynergyData[] = [
  { id: 'ice-shatter', families: ['kinetic', 'cryo'] },
  { id: 'thermal-shock', families: ['cryo', 'thermal'] },
  { id: 'plasma-embers', families: ['thermal', 'arc'] },
  { id: 'drone-grid', families: ['arc', 'engineering'] },
  { id: 'auto-reload', families: ['engineering', 'kinetic'] },
]

export const SYNERGY_DEFINITIONS: readonly SynergyDefinition[] = SYNERGY_DATA.map((definition) => ({
  ...definition,
  titleKey: `synergy.${definition.id}.title`,
  descriptionKey: `synergy.${definition.id}.description`,
}))

const UTILITY_DATA: readonly UtilityData[] = [
  {
    kind: 'utility', id: 'utility-reinforced-armor', maxCardLevel: 2, effectId: 'reinforced-armor',
  },
  {
    kind: 'utility', id: 'utility-aim-assist', maxCardLevel: 2, effectId: 'aim-assist',
  },
  {
    kind: 'utility', id: 'utility-energy-recovery', maxCardLevel: 2, effectId: 'energy-recovery',
  },
]

export const UTILITY_DEFINITIONS: readonly UtilityDefinition[] = UTILITY_DATA.map(localizeUtility)

