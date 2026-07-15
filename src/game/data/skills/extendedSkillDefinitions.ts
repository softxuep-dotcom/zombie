import type { SkillDefinition } from '../../simulation/skills/SkillTypes'

type SkillData = Omit<SkillDefinition, 'titleKey' | 'descriptionKey'>

const EXTENDED_SKILL_DATA: readonly SkillData[] = [
  {
    kind: 'skill', id: 'arc-core-coil', family: 'arc', stage: 'core', familyRank: 1, maxCardLevel: 1,
    prerequisites: [], tags: ['arc', 'chain'], effectId: 'arc-core', weight: 1, values: { interval: 1.8, damage: 10, jumps: 2 },
  },
  {
    kind: 'skill', id: 'arc-cal-voltage', family: 'arc', stage: 'calibration', familyRank: 2, maxCardLevel: 2,
    prerequisites: ['arc-core-coil'], tags: ['damage'], effectId: 'arc-voltage', weight: 1.1, values: { damage: 4 },
  },
  {
    kind: 'skill', id: 'arc-cal-capacitor', family: 'arc', stage: 'calibration', familyRank: 2, maxCardLevel: 2,
    prerequisites: ['arc-core-coil'], tags: ['fire-rate'], effectId: 'arc-capacitor', weight: 1, values: { intervalMultiplier: 0.15 },
  },
  {
    kind: 'skill', id: 'arc-cal-conductor', family: 'arc', stage: 'calibration', familyRank: 2, maxCardLevel: 2,
    prerequisites: ['arc-core-coil'], tags: ['range'], effectId: 'arc-conductor', weight: 0.95, values: { range: 0.045 },
  },
  {
    kind: 'skill', id: 'arc-spec-chain', family: 'arc', stage: 'specialization', familyRank: 4, maxCardLevel: 1,
    specialization: 'chain', prerequisites: ['arc-core-coil'], tags: ['chain'], effectId: 'arc-chain', values: { jumps: 2 },
  },
  {
    kind: 'skill', id: 'arc-chain-mark', family: 'arc', stage: 'deepening', familyRank: 5, maxCardLevel: 1,
    specialization: 'chain', prerequisites: ['arc-spec-chain'], tags: ['targeting'], effectId: 'arc-chain-mark', values: { stability: 1 },
  },
  {
    kind: 'skill', id: 'arc-chain-recursive', family: 'arc', stage: 'overclock', familyRank: 6, maxCardLevel: 1,
    specialization: 'chain', prerequisites: ['arc-chain-mark'], tags: ['recursive'], effectId: 'arc-recursive', values: { damageMultiplier: 0.55 },
  },
  {
    kind: 'skill', id: 'arc-chain-ultimate', family: 'arc', stage: 'ultimate', familyRank: 7, maxCardLevel: 1,
    specialization: 'chain', prerequisites: ['arc-chain-recursive'], tags: ['network'], effectId: 'arc-chain-ultimate', values: { interval: 5, damage: 12 },
  },
  {
    kind: 'skill', id: 'arc-spec-overload', family: 'arc', stage: 'specialization', familyRank: 4, maxCardLevel: 1,
    specialization: 'overload', prerequisites: ['arc-core-coil'], tags: ['focus'], effectId: 'arc-overload', values: { charges: 3 },
  },
  {
    kind: 'skill', id: 'arc-overload-pulse', family: 'arc', stage: 'deepening', familyRank: 5, maxCardLevel: 1,
    specialization: 'overload', prerequisites: ['arc-spec-overload'], tags: ['area'], effectId: 'arc-ground-pulse', values: { radius: 0.12, damage: 18 },
  },
  {
    kind: 'skill', id: 'arc-overload-feedback', family: 'arc', stage: 'overclock', familyRank: 6, maxCardLevel: 1,
    specialization: 'overload', prerequisites: ['arc-overload-pulse'], tags: ['feedback'], effectId: 'arc-feedback', values: { refund: 0.75 },
  },
  {
    kind: 'skill', id: 'arc-overload-ultimate', family: 'arc', stage: 'ultimate', familyRank: 7, maxCardLevel: 1,
    specialization: 'overload', prerequisites: ['arc-overload-feedback'], tags: ['boss'], effectId: 'arc-overload-ultimate', values: { interval: 4.5, damage: 28 },
  },
  {
    kind: 'skill', id: 'thermal-core-grenade', family: 'thermal', stage: 'core', familyRank: 1, maxCardLevel: 1,
    prerequisites: [], tags: ['burn', 'area'], effectId: 'thermal-core', weight: 1, values: { interval: 2.6, damage: 8, burn: 3 },
  },
  {
    kind: 'skill', id: 'thermal-cal-temperature', family: 'thermal', stage: 'calibration', familyRank: 2, maxCardLevel: 2,
    prerequisites: ['thermal-core-grenade'], tags: ['burn'], effectId: 'thermal-temperature', weight: 1.1, values: { burn: 1.5, stacks: 1 },
  },
  {
    kind: 'skill', id: 'thermal-cal-casing', family: 'thermal', stage: 'calibration', familyRank: 2, maxCardLevel: 2,
    prerequisites: ['thermal-core-grenade'], tags: ['radius'], effectId: 'thermal-casing', weight: 1, values: { radius: 0.035 },
  },
  {
    kind: 'skill', id: 'thermal-cal-reload', family: 'thermal', stage: 'calibration', familyRank: 2, maxCardLevel: 2,
    prerequisites: ['thermal-core-grenade'], tags: ['fire-rate'], effectId: 'thermal-reload', weight: 0.95, values: { intervalMultiplier: 0.15 },
  },
  {
    kind: 'skill', id: 'thermal-spec-pool', family: 'thermal', stage: 'specialization', familyRank: 4, maxCardLevel: 1,
    specialization: 'pool', prerequisites: ['thermal-core-grenade'], tags: ['zone'], effectId: 'thermal-pool', values: { duration: 4 },
  },
  {
    kind: 'skill', id: 'thermal-pool-ember', family: 'thermal', stage: 'deepening', familyRank: 5, maxCardLevel: 1,
    specialization: 'pool', prerequisites: ['thermal-spec-pool'], tags: ['spread'], effectId: 'thermal-ember', values: { radius: 0.08 },
  },
  {
    kind: 'skill', id: 'thermal-pool-converge', family: 'thermal', stage: 'overclock', familyRank: 6, maxCardLevel: 1,
    specialization: 'pool', prerequisites: ['thermal-pool-ember'], tags: ['zone'], effectId: 'thermal-converge', values: { multiplier: 1.5 },
  },
  {
    kind: 'skill', id: 'thermal-pool-ultimate', family: 'thermal', stage: 'ultimate', familyRank: 7, maxCardLevel: 1,
    specialization: 'pool', prerequisites: ['thermal-pool-converge'], tags: ['wave'], effectId: 'thermal-pool-ultimate', values: { interval: 5, damage: 18 },
  },
  {
    kind: 'skill', id: 'thermal-spec-sticky', family: 'thermal', stage: 'specialization', familyRank: 4, maxCardLevel: 1,
    specialization: 'sticky', prerequisites: ['thermal-core-grenade'], tags: ['focus'], effectId: 'thermal-sticky', values: { stacks: 2 },
  },
  {
    kind: 'skill', id: 'thermal-sticky-melt', family: 'thermal', stage: 'deepening', familyRank: 5, maxCardLevel: 1,
    specialization: 'sticky', prerequisites: ['thermal-spec-sticky'], tags: ['armor'], effectId: 'thermal-armor-melt', values: { armorReduction: 0.12 },
  },
  {
    kind: 'skill', id: 'thermal-sticky-runaway', family: 'thermal', stage: 'overclock', familyRank: 6, maxCardLevel: 1,
    specialization: 'sticky', prerequisites: ['thermal-sticky-melt'], tags: ['explosion'], effectId: 'thermal-runaway', values: { damage: 24 },
  },
  {
    kind: 'skill', id: 'thermal-sticky-ultimate', family: 'thermal', stage: 'ultimate', familyRank: 7, maxCardLevel: 1,
    specialization: 'sticky', prerequisites: ['thermal-sticky-runaway'], tags: ['boss'], effectId: 'thermal-sticky-ultimate', values: { interval: 5, damage: 36 },
  },
  {
    kind: 'skill', id: 'engineering-core-drone', family: 'engineering', stage: 'core', familyRank: 1, maxCardLevel: 1,
    prerequisites: [], tags: ['drone', 'repair'], effectId: 'engineering-core', weight: 1, values: { interval: 2.4, repair: 4, damage: 7 },
  },
  {
    kind: 'skill', id: 'engineering-cal-battery', family: 'engineering', stage: 'calibration', familyRank: 2, maxCardLevel: 2,
    prerequisites: ['engineering-core-drone'], tags: ['fire-rate'], effectId: 'engineering-battery', weight: 1, values: { intervalMultiplier: 0.15 },
  },
  {
    kind: 'skill', id: 'engineering-cal-tools', family: 'engineering', stage: 'calibration', familyRank: 2, maxCardLevel: 2,
    prerequisites: ['engineering-core-drone'], tags: ['repair'], effectId: 'engineering-tools', weight: 1, values: { repair: 2 },
  },
  {
    kind: 'skill', id: 'engineering-cal-mount', family: 'engineering', stage: 'calibration', familyRank: 2, maxCardLevel: 2,
    prerequisites: ['engineering-core-drone'], tags: ['damage'], effectId: 'engineering-mount', weight: 1, values: { damage: 3 },
  },
  {
    kind: 'skill', id: 'engineering-spec-swarm', family: 'engineering', stage: 'specialization', familyRank: 4, maxCardLevel: 1,
    specialization: 'swarm', prerequisites: ['engineering-core-drone'], tags: ['replicate'], effectId: 'engineering-replicate', values: { multiplier: 0.65 },
  },
  {
    kind: 'skill', id: 'engineering-swarm-aim', family: 'engineering', stage: 'deepening', familyRank: 5, maxCardLevel: 1,
    specialization: 'swarm', prerequisites: ['engineering-spec-swarm'], tags: ['targeting'], effectId: 'engineering-aim', values: { aimAssist: 0.08 },
  },
  {
    kind: 'skill', id: 'engineering-swarm-mini', family: 'engineering', stage: 'overclock', familyRank: 6, maxCardLevel: 1,
    specialization: 'swarm', prerequisites: ['engineering-swarm-aim'], tags: ['drone'], effectId: 'engineering-mini', values: { actions: 3 },
  },
  {
    kind: 'skill', id: 'engineering-swarm-ultimate', family: 'engineering', stage: 'ultimate', familyRank: 7, maxCardLevel: 1,
    specialization: 'swarm', prerequisites: ['engineering-swarm-mini'], tags: ['swarm'], effectId: 'engineering-swarm-ultimate', values: { interval: 5, count: 6 },
  },
  {
    kind: 'skill', id: 'engineering-spec-fortress', family: 'engineering', stage: 'specialization', familyRank: 4, maxCardLevel: 1,
    specialization: 'fortress', prerequisites: ['engineering-core-drone'], tags: ['shield'], effectId: 'engineering-overheal', values: { shield: 1 },
  },
  {
    kind: 'skill', id: 'engineering-fortress-decoy', family: 'engineering', stage: 'deepening', familyRank: 5, maxCardLevel: 1,
    specialization: 'fortress', prerequisites: ['engineering-spec-fortress'], tags: ['decoy'], effectId: 'engineering-decoy', values: { interval: 6, radius: 0.16 },
  },
  {
    kind: 'skill', id: 'engineering-fortress-emergency', family: 'engineering', stage: 'overclock', familyRank: 6, maxCardLevel: 1,
    specialization: 'fortress', prerequisites: ['engineering-fortress-decoy'], tags: ['emergency'], effectId: 'engineering-emergency', values: { repair: 24 },
  },
  {
    kind: 'skill', id: 'engineering-fortress-ultimate', family: 'engineering', stage: 'ultimate', familyRank: 7, maxCardLevel: 1,
    specialization: 'fortress', prerequisites: ['engineering-fortress-emergency'], tags: ['shield'], effectId: 'engineering-fortress-ultimate', values: { interval: 5, shield: 30 },
  },
]

export const EXTENDED_SKILL_DEFINITIONS: readonly SkillDefinition[] = EXTENDED_SKILL_DATA.map((definition) => ({
  ...definition,
  titleKey: `skill.${definition.id}.title`,
  descriptionKey: `skill.${definition.id}.description`,
}))

