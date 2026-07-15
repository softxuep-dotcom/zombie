import { describe, expect, it } from 'vitest'
import { TEST_WAVE } from '../data/waves/testWave'
import type { AimAction, GameAction } from '../input/GameAction'
import { CombatSimulation } from './CombatSimulation'

function aim(type: AimAction['type'], x: number, y: number): GameAction {
  return { type, point: { x, y } }
}

describe('CombatSimulation', () => {
  it('produces identical results for the same seed and input schedule', () => {
    const first = new CombatSimulation({ seed: 12345, upgradesEnabled: false })
    const second = new CombatSimulation({ seed: 12345, upgradesEnabled: false })

    for (let tick = 0; tick < 1_800; tick += 1) {
      if (tick === 120) {
        first.dispatch(aim('aim-start', 0.15, 0.3))
        second.dispatch(aim('aim-start', 0.15, 0.3))
      }
      if (tick === 420) {
        first.dispatch(aim('aim-move', 0.86, 0.42))
        second.dispatch(aim('aim-move', 0.86, 0.42))
      }
      first.stepTicks()
      second.stepTicks()
    }

    expect(first.getSnapshot()).toEqual(second.getSnapshot())
  })

  it('awards experience and wins after every spawned enemy is defeated', () => {
    const simulation = new CombatSimulation({
      seed: 7,
      wave: [{ atSeconds: 0, kind: 'drifter', lane: 2 }],
      fortressHealth: 100,
      turretDamage: 100,
      turretFireInterval: 0.05,
      projectileSpeed: 3,
      upgradesEnabled: false,
    })

    const snapshot = simulation.stepTicks(600)

    expect(snapshot.phase).toBe('victory')
    expect(snapshot.kills).toBe(1)
    expect(snapshot.experience).toBe(14)
    expect(snapshot.wave.remaining).toBe(0)
  })

  it('loses immediately when an enemy reduces the fortress to zero', () => {
    const simulation = new CombatSimulation({
      seed: 7,
      wave: [{ atSeconds: 0, kind: 'runner', lane: 2 }],
      fortressHealth: 5,
      turretDamage: 0,
      upgradesEnabled: false,
    })

    const snapshot = simulation.stepTicks(1_000)

    expect(snapshot.phase).toBe('defeat')
    expect(snapshot.fortress.health).toBe(0)
    expect(snapshot.kills).toBe(0)
  })

  it('allows exactly one rewarded revive per run', () => {
    const simulation = new CombatSimulation({
      seed: 7,
      wave: [
        { atSeconds: 0, kind: 'runner', lane: 2 },
        { atSeconds: 0, kind: 'runner', lane: 2 },
      ],
      fortressHealth: 5,
      turretDamage: 0,
      upgradesEnabled: false,
    })

    expect(simulation.stepTicks(1_000).phase).toBe('defeat')
    simulation.dispatch({ type: 'revive' })
    expect(simulation.getSnapshot()).toMatchObject({
      phase: 'running',
      reviveAvailable: false,
      fortress: { health: 2 },
    })
    expect(simulation.stepTicks(1_000).phase).toBe('defeat')
    simulation.dispatch({ type: 'revive' })
    expect(simulation.getSnapshot().phase).toBe('defeat')
  })

  it('returns detached snapshots that cannot mutate simulation state', () => {
    const simulation = new CombatSimulation({ seed: 11, upgradesEnabled: false })
    const snapshot = simulation.stepTicks(30)
    snapshot.aim.x = 0
    snapshot.fortress.health = 0
    snapshot.enemies.splice(0)

    const next = simulation.getSnapshot()
    expect(next.aim.x).toBe(0.5)
    expect(next.fortress.health).toBe(100)
    expect(next.phase).toBe('running')
  })

  it('rewards actively prioritizing runners over leaving the aim idle', () => {
    const passive = new CombatSimulation({ seed: 99, wave: TEST_WAVE, upgradesEnabled: false })
    const passiveResult = passive.stepTicks(3_000)

    const active = new CombatSimulation({ seed: 99, wave: TEST_WAVE, upgradesEnabled: false })
    for (let tick = 0; tick < 3_000 && active.getSnapshot().phase === 'running'; tick += 1) {
      const target = active.getSnapshot().enemies
        .slice()
        .sort((first, second) => {
          const kindPriority = Number(second.kind === 'runner') - Number(first.kind === 'runner')
          return kindPriority || second.y - first.y || first.id - second.id
        })[0]

      if (target) {
        active.dispatch(aim('aim-move', target.x, target.y))
      }
      active.stepTicks()
    }

    const activeResult = active.getSnapshot()
    expect(passiveResult.phase).toBe('defeat')
    expect(activeResult.phase).toBe('victory')
    expect(activeResult.fortress.health).toBeGreaterThan(0)
  })

  it('applies bounded workshop defense bonuses inside the simulation', () => {
    const guarded = new CombatSimulation({
      seed: 7,
      wave: [{ atSeconds: 0, kind: 'runner', lane: 2 }],
      fortressHealth: 20,
      turretDamage: 0,
      upgradesEnabled: false,
      startingShield: 10,
      lethalGuard: true,
    })

    const snapshot = guarded.stepTicks(1_500)
    expect(snapshot.phase).toBe('victory')
    expect(snapshot.fortress.health).toBe(1)
  })
})
