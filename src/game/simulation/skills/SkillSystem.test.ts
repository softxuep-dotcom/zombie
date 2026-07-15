import { describe, expect, it } from 'vitest'
import { SkillSystem } from './SkillSystem'

const ROUTES = {
  kinetic: {
    rail: ['kinetic-core-rivet', 'kinetic-cal-pressure', 'kinetic-cal-pressure', 'kinetic-spec-rail', 'kinetic-rail-return', 'kinetic-rail-loop', 'kinetic-rail-ultimate'],
    impact: ['kinetic-core-rivet', 'kinetic-cal-breech', 'kinetic-cal-breech', 'kinetic-spec-impact', 'kinetic-impact-ring', 'kinetic-impact-chain', 'kinetic-impact-ultimate'],
  },
  cryo: {
    deep: ['cryo-core-capsule', 'cryo-cal-concentrate', 'cryo-cal-concentrate', 'cryo-spec-deep', 'cryo-deep-brittle', 'cryo-deep-spread', 'cryo-deep-ultimate'],
    mist: ['cryo-core-capsule', 'cryo-cal-vessel', 'cryo-cal-vessel', 'cryo-spec-mist', 'cryo-mist-stack', 'cryo-mist-drift', 'cryo-mist-ultimate'],
  },
  arc: {
    chain: ['arc-core-coil', 'arc-cal-voltage', 'arc-cal-voltage', 'arc-spec-chain', 'arc-chain-mark', 'arc-chain-recursive', 'arc-chain-ultimate'],
    overload: ['arc-core-coil', 'arc-cal-capacitor', 'arc-cal-capacitor', 'arc-spec-overload', 'arc-overload-pulse', 'arc-overload-feedback', 'arc-overload-ultimate'],
  },
  thermal: {
    pool: ['thermal-core-grenade', 'thermal-cal-temperature', 'thermal-cal-temperature', 'thermal-spec-pool', 'thermal-pool-ember', 'thermal-pool-converge', 'thermal-pool-ultimate'],
    sticky: ['thermal-core-grenade', 'thermal-cal-casing', 'thermal-cal-casing', 'thermal-spec-sticky', 'thermal-sticky-melt', 'thermal-sticky-runaway', 'thermal-sticky-ultimate'],
  },
  engineering: {
    swarm: ['engineering-core-drone', 'engineering-cal-battery', 'engineering-cal-battery', 'engineering-spec-swarm', 'engineering-swarm-aim', 'engineering-swarm-mini', 'engineering-swarm-ultimate'],
    fortress: ['engineering-core-drone', 'engineering-cal-tools', 'engineering-cal-tools', 'engineering-spec-fortress', 'engineering-fortress-decoy', 'engineering-fortress-emergency', 'engineering-fortress-ultimate'],
  },
} as const

describe('SkillSystem', () => {
  it('opens a three-card draft and allows exactly one free reroll', () => {
    const skills = new SkillSystem(44)

    const first = skills.openDraft()
    expect(first).toHaveLength(3)
    expect(first.map((card) => card.id)).toContain('kinetic-core-rivet')
    expect(first.map((card) => card.id)).toContain('cryo-core-capsule')
    expect(skills.reroll()).toBe(true)
    const rerolled = skills.getSnapshot().draft!
    expect(rerolled).toHaveLength(3)
    expect(rerolled.map((card) => card.id)).not.toEqual(first.map((card) => card.id))
    expect(rerolled.map((card) => card.id)).not.toContain('utility-reinforced-armor')
    expect(skills.reroll()).toBe(false)
  })

  it('enforces core, calibration, specialization and ultimate stages', () => {
    const skills = new SkillSystem(9)

    expect(skills.getEligibleSkillIds('kinetic')).toEqual(['kinetic-core-rivet'])
    skills.applyCard('kinetic-core-rivet')
    expect(skills.getEligibleSkillIds('kinetic')).toEqual(expect.arrayContaining([
      'kinetic-cal-pressure',
      'kinetic-cal-breech',
      'kinetic-cal-fins',
    ]))
    expect(skills.getEligibleSkillIds('kinetic')).not.toContain('kinetic-spec-rail')

    skills.applyCard('kinetic-cal-pressure')
    skills.applyCard('kinetic-cal-pressure')
    expect(skills.getEligibleSkillIds('kinetic')).toEqual([
      'kinetic-spec-rail',
      'kinetic-spec-impact',
    ])
    expect(() => skills.applyCard('kinetic-cal-pressure')).toThrow()

    skills.applyCard('kinetic-spec-rail')
    expect(skills.getEligibleSkillIds('kinetic')).toEqual(['kinetic-rail-return'])
    expect(() => skills.applyCard('kinetic-spec-impact')).toThrow()
    expect(() => skills.applyCard('kinetic-rail-ultimate')).toThrow()

    skills.applyCard('kinetic-rail-return')
    skills.applyCard('kinetic-rail-loop')
    expect(skills.getEligibleSkillIds('kinetic')).toEqual(['kinetic-rail-ultimate'])
    skills.applyCard('kinetic-rail-ultimate')
    expect(skills.getEligibleSkillIds('kinetic')).toEqual([])
    expect(skills.getSnapshot().families.find((family) => family.family === 'kinetic')).toMatchObject({
      rank: 7,
      specialization: 'rail',
    })
  })

  it('shows both specialization cards together at family rank three', () => {
    const skills = new SkillSystem(77)
    skills.applyCard('cryo-core-capsule')
    skills.applyCard('cryo-cal-concentrate')
    skills.applyCard('cryo-cal-vessel')

    const draft = skills.openDraft()
    expect(draft.map((card) => card.id)).toEqual(expect.arrayContaining([
      'cryo-spec-deep',
      'cryo-spec-mist',
    ]))
  })

  it('activates ice-shatter automatically when both families reach rank four', () => {
    const skills = new SkillSystem(12)
    for (const id of [
      'kinetic-core-rivet',
      'kinetic-cal-pressure',
      'kinetic-cal-breech',
      'kinetic-spec-rail',
      'cryo-core-capsule',
      'cryo-cal-concentrate',
      'cryo-cal-rapid',
      'cryo-spec-deep',
    ]) {
      skills.applyCard(id)
    }

    expect(skills.getSnapshot().activeSynergies).toEqual(['ice-shatter'])
    expect(skills.getModifiers().iceShatter).toBe(true)
  })

  it('lets every family independently reach rank seven through two distinct ultimates', () => {
    for (const [family, routes] of Object.entries(ROUTES)) {
      const ultimateIds = new Set<string>()
      for (const route of Object.values(routes)) {
        const skills = new SkillSystem(101)
        for (const id of route) skills.applyCard(id)
        const progress = skills.getSnapshot().families.find((entry) => entry.family === family)
        expect(progress?.rank).toBe(7)
        ultimateIds.add(route.at(-1)!)
      }
      expect(ultimateIds.size).toBe(2)
    }
  })

  it('caps installed core families at three and guarantees an installed-family card', () => {
    const capped = new SkillSystem(15)
    capped.applyCard('kinetic-core-rivet')
    capped.applyCard('cryo-core-capsule')
    capped.applyCard('arc-core-coil')
    expect(capped.getEligibleSkillIds('thermal')).toEqual([])
    expect(() => capped.applyCard('engineering-core-drone')).toThrow()
    expect(capped.getSnapshot().installedCoreCount).toBe(3)

    for (let seed = 1; seed <= 12; seed += 1) {
      const skills = new SkillSystem(seed)
      skills.applyCard('thermal-core-grenade')
      expect(skills.openDraft().some((card) => card.family === 'thermal')).toBe(true)
    }
  })

  it('returns an empty draft safely when the reachable pool is exhausted', () => {
    const skills = new SkillSystem(32)
    for (const route of [ROUTES.kinetic.rail, ROUTES.cryo.deep, ROUTES.arc.chain]) {
      for (const id of route) skills.applyCard(id)
    }
    for (const id of ['utility-reinforced-armor', 'utility-aim-assist', 'utility-energy-recovery']) {
      skills.applyCard(id)
      skills.applyCard(id)
    }
    expect(skills.getSnapshot().poolExhausted).toBe(true)
    expect(skills.openDraft()).toEqual([])
    expect(skills.reroll()).toBe(false)
  })

  it('activates all five cross-family synergies at rank four', () => {
    const pairs = [
      [ROUTES.kinetic.rail, ROUTES.cryo.deep, 'ice-shatter'],
      [ROUTES.cryo.deep, ROUTES.thermal.pool, 'thermal-shock'],
      [ROUTES.thermal.pool, ROUTES.arc.chain, 'plasma-embers'],
      [ROUTES.arc.chain, ROUTES.engineering.swarm, 'drone-grid'],
      [ROUTES.engineering.swarm, ROUTES.kinetic.rail, 'auto-reload'],
    ] as const
    for (const [first, second, synergy] of pairs) {
      const skills = new SkillSystem(51)
      for (const id of first.slice(0, 4)) skills.applyCard(id)
      for (const id of second.slice(0, 4)) skills.applyCard(id)
      expect(skills.getSnapshot().activeSynergies).toContain(synergy)
    }
  })

  it('applies workshop draft options without changing default behavior', () => {
    const skills = new SkillSystem(44, {
      initialRerolls: 2,
      initialCoreCandidates: ['kinetic-core-rivet', 'cryo-core-capsule', 'arc-core-coil', 'thermal-core-grenade'],
      pinnedCoreId: 'thermal-core-grenade',
      showAllSynergyHints: true,
    })
    const first = skills.openDraft()
    expect(first).toHaveLength(3)
    expect(first.map((card) => card.id)).toContain('thermal-core-grenade')
    expect(first.find((card) => card.id === 'thermal-core-grenade')?.synergyHints).toEqual(['thermal-shock', 'plasma-embers'])
    expect(skills.reroll()).toBe(true)
    expect(skills.reroll()).toBe(true)
    expect(skills.reroll()).toBe(false)
  })
})
