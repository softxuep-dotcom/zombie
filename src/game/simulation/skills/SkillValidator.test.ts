import { describe, expect, it } from 'vitest'
import { SKILL_DEFINITIONS } from '../../data/skills/skillDefinitions'
import { validateSkillDefinitions } from './SkillValidator'
import type { SkillDefinition } from './SkillTypes'

describe('validateSkillDefinitions', () => {
  it('accepts all five complete seven-rank trees', () => {
    expect(validateSkillDefinitions(SKILL_DEFINITIONS)).toEqual([])
  })

  it('reports duplicate ids, missing prerequisites and cycles', () => {
    const invalid: SkillDefinition[] = SKILL_DEFINITIONS.map((definition) => ({
      ...definition,
      prerequisites: [...definition.prerequisites],
      tags: [...definition.tags],
      values: { ...definition.values },
    }))
    invalid.push({ ...invalid[0]!, prerequisites: ['missing-skill'] })
    invalid[1] = { ...invalid[1]!, prerequisites: [invalid[2]!.id] }
    invalid[2] = { ...invalid[2]!, prerequisites: [invalid[1]!.id] }

    const errors = validateSkillDefinitions(invalid)
    expect(errors.some((error) => error.includes('Duplicate skill id'))).toBe(true)
    expect(errors.some((error) => error.includes('missing prerequisite'))).toBe(true)
    expect(errors.some((error) => error.includes('cycle'))).toBe(true)
  })
})
