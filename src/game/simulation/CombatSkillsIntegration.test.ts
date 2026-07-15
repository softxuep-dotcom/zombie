import { describe, expect, it } from 'vitest'
import { CombatSimulation } from './CombatSimulation'

const ICE_SHATTER_STARTING_CARDS = [
  'kinetic-core-rivet',
  'kinetic-cal-pressure',
  'kinetic-cal-breech',
  'kinetic-spec-rail',
  'cryo-core-capsule',
  'cryo-cal-concentrate',
  'cryo-cal-rapid',
  'cryo-spec-deep',
] as const

describe('CombatSimulation skill integration', () => {
  it('pauses fixed-step simulation for a three-card upgrade draft', () => {
    const simulation = new CombatSimulation({
      seed: 5,
      wave: [{ atSeconds: 0, kind: 'drifter', lane: 2 }],
      turretDamage: 100,
      turretFireInterval: 0.05,
      projectileSpeed: 3,
    })

    let snapshot = simulation.getSnapshot()
    for (let index = 0; index < 600 && snapshot.phase === 'running'; index += 1) {
      snapshot = simulation.stepTicks()
    }

    expect(snapshot.phase).toBe('upgrade')
    expect(snapshot.skills.draft).toHaveLength(3)
    const pausedTick = snapshot.tick
    simulation.stepTicks(120)
    expect(simulation.getSnapshot().tick).toBe(pausedTick)

    simulation.dispatch({ type: 'reroll-upgrade' })
    expect(simulation.getSnapshot().skills.rerollsRemaining).toBe(0)
    simulation.dispatch({ type: 'reroll-upgrade' })
    expect(simulation.getSnapshot().skills.rerollsRemaining).toBe(0)

    simulation.dispatch({ type: 'select-upgrade', index: 0 })
    expect(simulation.getSnapshot().phase).toBe('victory')
  })

  it('keeps seeded card drafts and combat deterministic with the same choices', () => {
    const run = (): ReturnType<CombatSimulation['getSnapshot']> => {
      const simulation = new CombatSimulation({ seed: 123 })
      for (let frame = 0; frame < 3_600; frame += 1) {
        const snapshot = simulation.getSnapshot()
        if (snapshot.phase === 'upgrade') {
          const chosenIndex = (snapshot.skills.upgradesChosen % 3) as 0 | 1 | 2
          simulation.dispatch({ type: 'select-upgrade', index: chosenIndex })
        } else if (snapshot.phase === 'running') {
          if (frame === 500) {
            simulation.dispatch({ type: 'aim-move', point: { x: 0.82, y: 0.3 } })
          }
          simulation.stepTicks()
        } else {
          break
        }
      }
      return simulation.getSnapshot()
    }

    expect(run()).toEqual(run())
  })

  it('shatters a frozen target into visible scatter with bonus damage', () => {
    const simulation = new CombatSimulation({
      seed: 17,
      wave: [
        { atSeconds: 0, kind: 'drifter', lane: 2 },
        { atSeconds: 0, kind: 'drifter', lane: 2 },
        { atSeconds: 0, kind: 'drifter', lane: 2 },
      ],
      turretDamage: 0.5,
      turretFireInterval: 1.2,
      projectileSpeed: 1.5,
      upgradesEnabled: false,
      startingSkillCards: ICE_SHATTER_STARTING_CARDS,
    })

    let snapshot = simulation.getSnapshot()
    for (let tick = 0; tick < 900 && snapshot.iceShatters === 0; tick += 1) {
      snapshot = simulation.stepTicks()
    }

    expect(snapshot.skills.activeSynergies).toContain('ice-shatter')
    expect(snapshot.iceShatters).toBeGreaterThan(0)
    expect(snapshot.iceShatterBonusDamage).toBeGreaterThan(16)
    expect(snapshot.effects.some((effect) => effect.kind === 'ice-shatter')).toBe(true)
  })
})
