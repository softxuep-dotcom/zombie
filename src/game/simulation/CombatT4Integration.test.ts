import { describe, expect, it } from 'vitest'
import { CombatSimulation } from './CombatSimulation'

const IMPACT_START = [
  'kinetic-core-rivet',
  'kinetic-cal-pressure',
  'kinetic-cal-breech',
  'kinetic-spec-impact',
] as const

describe('CombatSimulation T4 enemies and limits', () => {
  it('gives each special enemy a readable mechanical state', () => {
    const simulation = new CombatSimulation({
      seed: 31,
      wave: [
        { atSeconds: 0, kind: 'runner', lane: 0 },
        { atSeconds: 0, kind: 'spitter', lane: 1 },
        { atSeconds: 0, kind: 'shellback', lane: 2 },
        { atSeconds: 0, kind: 'burrower', lane: 3 },
        { atSeconds: 0, kind: 'shepherd', lane: 4 },
      ],
      fortressHealth: 1_000,
      turretDamage: 0,
      upgradesEnabled: false,
    })

    let sawRunnerSprint = false
    let sawSpitterWarning = false
    let sawBurrow = false
    let sawShield = false
    for (let tick = 0; tick < 1_600; tick += 1) {
      const snapshot = simulation.stepTicks()
      sawRunnerSprint ||= snapshot.enemies.some((enemy) => enemy.kind === 'runner' && enemy.telegraph === 'sprint')
      sawSpitterWarning ||= snapshot.enemies.some((enemy) => enemy.kind === 'spitter' && enemy.telegraph === 'ranged-shot')
      sawBurrow ||= snapshot.enemies.some((enemy) => enemy.kind === 'burrower' && !enemy.targetable)
      sawShield ||= snapshot.enemies.some((enemy) => enemy.shield > 0)
    }

    const shellback = simulation.getSnapshot().enemies.find((enemy) => enemy.kind === 'shellback')
    expect({ sawRunnerSprint, sawSpitterWarning, sawBurrow, sawShield }).toEqual({
      sawRunnerSprint: true,
      sawSpitterWarning: true,
      sawBurrow: true,
      sawShield: true,
    })
    expect(shellback?.armorActive).toBe(true)
  })

  it('splits a defeated Bloomer into three small bodies', () => {
    const simulation = new CombatSimulation({
      seed: 4,
      wave: [{ atSeconds: 0, kind: 'bloomer', lane: 2 }],
      turretDamage: 500,
      turretFireInterval: 5,
      projectileSpeed: 3,
      upgradesEnabled: false,
    })

    let snapshot = simulation.getSnapshot()
    for (let tick = 0; tick < 300 && snapshot.kills === 0; tick += 1) {
      snapshot = simulation.stepTicks()
    }
    const spawnlings = snapshot.enemies.filter((enemy) => enemy.kind === 'runner' && enemy.scale < 0.7)
    expect(spawnlings).toHaveLength(3)
  })

  it('breaks Shellback armor only through the impact specialization knockback', () => {
    const simulation = new CombatSimulation({
      seed: 6,
      wave: [{ atSeconds: 0, kind: 'shellback', lane: 2, healthScale: 5 }],
      turretDamage: 1,
      turretFireInterval: 0.4,
      projectileSpeed: 3,
      upgradesEnabled: false,
      startingSkillCards: IMPACT_START,
    })

    let snapshot = simulation.getSnapshot()
    for (let tick = 0; tick < 300 && snapshot.enemies.every((enemy) => enemy.armorActive); tick += 1) {
      snapshot = simulation.stepTicks()
    }
    expect(snapshot.enemies.find((enemy) => enemy.kind === 'shellback')?.armorActive).toBe(false)
  })

  it('keeps enemies, projectiles, effects and zones inside hard limits and reuses pooled objects', () => {
    const wave = Array.from({ length: 18 }, (_, index) => ({
      atSeconds: index * 0.5,
      kind: 'drifter' as const,
      lane: index % 5,
      elite: 'spore' as const,
    }))
    const simulation = new CombatSimulation({
      seed: 10,
      wave,
      turretDamage: 500,
      turretFireInterval: 0.05,
      projectileSpeed: 4,
      upgradesEnabled: false,
      limits: { enemies: 3, projectiles: 2, effects: 2, zones: 2 },
    })

    let maxEnemies = 0
    let maxProjectiles = 0
    let maxEffects = 0
    let maxZones = 0
    let snapshot = simulation.getSnapshot()
    for (let tick = 0; tick < 2_000 && snapshot.phase === 'running'; tick += 1) {
      snapshot = simulation.stepTicks()
      maxEnemies = Math.max(maxEnemies, snapshot.limits.activeEnemies)
      maxProjectiles = Math.max(maxProjectiles, snapshot.limits.activeProjectiles)
      maxEffects = Math.max(maxEffects, snapshot.limits.activeEffects)
      maxZones = Math.max(maxZones, snapshot.limits.activeZones)
    }

    expect(maxEnemies).toBeLessThanOrEqual(3)
    expect(maxProjectiles).toBeLessThanOrEqual(2)
    expect(maxEffects).toBeLessThanOrEqual(2)
    expect(maxZones).toBeLessThanOrEqual(2)
    expect(snapshot.limits.reusedEnemies).toBeGreaterThan(0)
    expect(snapshot.limits.reusedProjectiles).toBeGreaterThan(0)
  })

  it('allows the three-phase boss to be defeated with the base weapon and active weakpoint aiming', () => {
    const simulation = new CombatSimulation({
      seed: 88,
      wave: [{ atSeconds: 0, kind: 'fog-carrier', lane: 2 }],
      fortressHealth: 100,
      upgradesEnabled: false,
    })
    const phases = new Set<number>()
    let snapshot = simulation.getSnapshot()
    for (let tick = 0; tick < 12_000 && snapshot.phase === 'running'; tick += 1) {
      const boss = snapshot.enemies.find((enemy) => enemy.kind === 'fog-carrier')
      if (boss) {
        phases.add(boss.bossPhase!)
        const urgentRunner = snapshot.enemies
          .filter((enemy) => enemy.kind === 'runner')
          .sort((first, second) => second.y - first.y)[0]
        const targetX = urgentRunner?.x ?? (boss.bossPhase === 1 && boss.bossLegs?.[0]
          ? boss.x - 0.12
          : boss.bossPhase === 1 && boss.bossLegs?.[1]
            ? boss.x + 0.12
            : boss.x)
        simulation.dispatch({ type: 'aim-move', point: { x: targetX, y: urgentRunner?.y ?? boss.y } })
      }
      snapshot = simulation.stepTicks()
    }

    expect(snapshot.phase).toBe('victory')
    expect(phases).toEqual(new Set([1, 2, 3]))
  })

  it('completes the authored twelve-wave run with active priority aiming and normal upgrades', () => {
    const simulation = new CombatSimulation({ seed: 99 })
    const seenWaves = new Set<number>()
    const skillPreference = [
      'kinetic-core-rivet', 'kinetic-cal-pressure', 'kinetic-cal-breech', 'kinetic-spec-rail',
      'kinetic-rail-return', 'kinetic-rail-loop', 'kinetic-rail-ultimate',
      'cryo-core-capsule', 'cryo-cal-concentrate', 'cryo-cal-rapid', 'cryo-spec-deep',
      'cryo-deep-brittle', 'cryo-deep-spread', 'cryo-deep-ultimate',
    ]
    const threat: Record<string, number> = {
      shepherd: 8, spitter: 7, runner: 6, burrower: 5, bloomer: 4,
      maw: 3, shellback: 2, drifter: 1, 'fog-carrier': 9,
    }

    let snapshot = simulation.getSnapshot()
    for (let tick = 0; tick < 32_000 && snapshot.phase !== 'victory' && snapshot.phase !== 'defeat'; tick += 1) {
      seenWaves.add(snapshot.wave.current)
      if (snapshot.phase === 'upgrade') {
        const draft = snapshot.skills.draft!
        const desired = skillPreference.find((id) => draft.some((card) => card.id === id))
        const index = Math.max(0, draft.findIndex((card) => card.id === desired)) as 0 | 1 | 2
        simulation.dispatch({ type: 'select-upgrade', index })
      } else {
        const boss = snapshot.enemies.find((enemy) => enemy.kind === 'fog-carrier')
        const urgent = snapshot.enemies
          .filter((enemy) => enemy.targetable && enemy.kind !== 'fog-carrier')
          .sort((first, second) => (threat[second.kind]! + second.y * 7) - (threat[first.kind]! + first.y * 7))[0]
        if (boss && boss.bossPhase === 1 && !urgent) {
          const x = boss.bossLegs?.[0] ? boss.x - 0.12 : boss.bossLegs?.[1] ? boss.x + 0.12 : boss.x
          simulation.dispatch({ type: 'aim-move', point: { x, y: boss.y } })
        } else if (urgent ?? boss) {
          const target = urgent ?? boss!
          simulation.dispatch({ type: 'aim-move', point: { x: target.x, y: target.y } })
        }
        snapshot = simulation.stepTicks()
      }
      snapshot = simulation.getSnapshot()
    }

    expect(snapshot.phase).toBe('victory')
    expect(seenWaves).toEqual(new Set(Array.from({ length: 12 }, (_, index) => index + 1)))
    expect(snapshot.skills.upgradesChosen).toBeGreaterThanOrEqual(18)
    expect(snapshot.skills.upgradesChosen).toBeLessThanOrEqual(20)
    expect(snapshot.elapsedSeconds).toBeGreaterThanOrEqual(390)
    expect(snapshot.elapsedSeconds).toBeLessThan(480)
    expect(snapshot.fortress.health).toBeGreaterThan(0)
  })
})
