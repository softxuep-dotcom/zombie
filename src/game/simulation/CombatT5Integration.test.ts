import { describe, expect, it } from 'vitest'
import type { ActiveSynergy } from './skills/SkillTypes'
import { CombatSimulation } from './CombatSimulation'

const ARC_CHAIN = [
  'arc-core-coil', 'arc-cal-voltage', 'arc-cal-voltage', 'arc-spec-chain',
  'arc-chain-mark', 'arc-chain-recursive', 'arc-chain-ultimate',
] as const
const THERMAL_POOL = [
  'thermal-core-grenade', 'thermal-cal-temperature', 'thermal-cal-temperature', 'thermal-spec-pool',
  'thermal-pool-ember', 'thermal-pool-converge', 'thermal-pool-ultimate',
] as const
const ENGINEERING_FORTRESS = [
  'engineering-core-drone', 'engineering-cal-tools', 'engineering-cal-tools', 'engineering-spec-fortress',
  'engineering-fortress-decoy', 'engineering-fortress-emergency', 'engineering-fortress-ultimate',
] as const

const CLUSTERED_WAVE = Array.from({ length: 8 }, (_, index) => ({
  atSeconds: index * 0.05,
  kind: 'drifter' as const,
  lane: 1 + (index % 3),
  healthScale: 20,
}))

function observeBuild(cards: readonly string[]) {
  const simulation = new CombatSimulation({
    seed: 808,
    wave: CLUSTERED_WAVE,
    fortressHealth: 2_000,
    turretDamage: 0,
    upgradesEnabled: false,
    startingSkillCards: cards,
  })
  const effects = new Set<string>()
  let snapshot = simulation.getSnapshot()
  for (let tick = 0; tick < 720 && snapshot.phase === 'running'; tick += 1) {
    snapshot = simulation.stepTicks()
    for (const effect of snapshot.effects) effects.add(effect.kind)
  }
  return { snapshot, effects }
}

describe('CombatSimulation T5 build families and synergies', () => {
  it('makes arc, thermal and engineering ultimates visually and tactically distinct', () => {
    const arc = observeBuild(ARC_CHAIN)
    const thermal = observeBuild(THERMAL_POOL)
    const engineering = observeBuild(ENGINEERING_FORTRESS)

    expect([...arc.effects]).toEqual(expect.arrayContaining(['arc-chain', 'thunder-net']))
    expect([...thermal.effects]).toEqual(expect.arrayContaining(['thermal-blast', 'slag-pool']))
    expect([...engineering.effects]).toEqual(expect.arrayContaining(['drone-shot', 'fortress-shield']))
    expect(thermal.snapshot.enemies.some((enemy) => enemy.burnStacks > 0)).toBe(true)
    expect(engineering.snapshot.fortress.shield).toBeGreaterThan(0)
  })

  it.each([
    {
      synergy: 'thermal-shock',
      cards: [
        'cryo-core-capsule', 'cryo-cal-concentrate', 'cryo-cal-concentrate', 'cryo-spec-deep',
        'thermal-core-grenade', 'thermal-cal-temperature', 'thermal-cal-temperature', 'thermal-spec-pool',
      ],
    },
    {
      synergy: 'plasma-embers',
      cards: [...THERMAL_POOL.slice(0, 4), ...ARC_CHAIN.slice(0, 4)],
    },
    {
      synergy: 'drone-grid',
      cards: [
        ...ARC_CHAIN.slice(0, 4),
        'engineering-core-drone', 'engineering-cal-battery', 'engineering-cal-battery', 'engineering-spec-swarm',
      ],
    },
    {
      synergy: 'auto-reload',
      cards: [
        'engineering-core-drone', 'engineering-cal-battery', 'engineering-cal-battery', 'engineering-spec-swarm',
        'kinetic-core-rivet', 'kinetic-cal-pressure', 'kinetic-cal-pressure', 'kinetic-spec-rail',
      ],
    },
  ] as const)('triggers $synergy during real combat', ({ synergy, cards }) => {
    const { snapshot } = observeBuild(cards)
    expect(snapshot.synergyTriggers[synergy as ActiveSynergy]).toBeGreaterThan(0)
  })
})
