import { describe, expect, it } from 'vitest'
import { NORMAL_ENEMY_KINDS } from '../enemies/enemyDefinitions'
import { validateCombatContent } from './ContentValidator'
import { MVP_CAMPAIGN, MVP_WAVES } from './mvpWaves'

describe('MVP combat content', () => {
  it('defines eight normal enemies, both elite affixes, twelve waves and a final boss', () => {
    expect(NORMAL_ENEMY_KINDS).toHaveLength(8)
    expect(validateCombatContent(MVP_WAVES)).toEqual([])
    expect(MVP_WAVES).toHaveLength(12)
    expect(MVP_WAVES.filter((wave) => wave.priorityShift).length).toBeGreaterThanOrEqual(3)
    expect(MVP_WAVES.at(-1)?.spawns.some((spawn) => spawn.kind === 'fog-carrier')).toBe(true)
    expect(new Set(MVP_CAMPAIGN.flatMap((spawn) => spawn.elite ? [spawn.elite] : []))).toEqual(new Set(['resonant', 'spore']))
    expect(MVP_CAMPAIGN.at(-1)?.atSeconds).toBeGreaterThanOrEqual(390)
    expect(MVP_CAMPAIGN.at(-1)?.atSeconds).toBeLessThanOrEqual(420)
  })
})
