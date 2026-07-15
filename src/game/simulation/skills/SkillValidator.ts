import { SKILL_FAMILIES, type SkillDefinition, type SkillFamily, type SkillStage } from './SkillTypes'

const CHAIN_STAGES: Array<{ stage: SkillStage; rank: number }> = [
  { stage: 'deepening', rank: 5 },
  { stage: 'overclock', rank: 6 },
  { stage: 'ultimate', rank: 7 },
]

export function validateSkillDefinitions(definitions: readonly SkillDefinition[]): string[] {
  const errors: string[] = []
  const byId = new Map<string, SkillDefinition>()

  for (const definition of definitions) {
    if (!definition.id.trim()) {
      errors.push('Skill definition has an empty id')
      continue
    }
    if (byId.has(definition.id)) {
      errors.push(`Duplicate skill id: ${definition.id}`)
    }
    byId.set(definition.id, definition)
    if (definition.stage === 'calibration' && definition.maxCardLevel !== 2) {
      errors.push(`Calibration ${definition.id} must have maxCardLevel 2`)
    }
    if (definition.familyRank < 1 || definition.familyRank > 7) {
      errors.push(`Skill ${definition.id} has invalid familyRank ${definition.familyRank}`)
    }
  }

  for (const definition of definitions) {
    for (const prerequisite of definition.prerequisites) {
      if (!byId.has(prerequisite)) {
        errors.push(`Skill ${definition.id} references missing prerequisite ${prerequisite}`)
      }
    }
  }

  detectCycles(byId, errors)

  for (const family of SKILL_FAMILIES) {
    validateFamily(family, definitions.filter((definition) => definition.family === family), errors)
  }

  return errors
}

export function assertValidSkillDefinitions(definitions: readonly SkillDefinition[]): void {
  const errors = validateSkillDefinitions(definitions)
  if (errors.length > 0) {
    throw new Error(`Invalid skill definitions:\n${errors.join('\n')}`)
  }
}

function validateFamily(family: SkillFamily, definitions: SkillDefinition[], errors: string[]): void {
  const cores = definitions.filter((definition) => definition.stage === 'core' && definition.familyRank === 1)
  const calibrations = definitions.filter((definition) => definition.stage === 'calibration')
  const specializations = definitions.filter((definition) => definition.stage === 'specialization' && definition.familyRank === 4)

  if (cores.length !== 1) {
    errors.push(`Family ${family} must have exactly one rank-1 core`)
  }
  if (calibrations.length !== 3) {
    errors.push(`Family ${family} must have exactly three calibration cards`)
  }
  if (specializations.length !== 2 || new Set(specializations.map((item) => item.specialization)).size !== 2) {
    errors.push(`Family ${family} must have exactly two distinct rank-4 specializations`)
  }

  for (const specialization of specializations) {
    for (const expected of CHAIN_STAGES) {
      const matches = definitions.filter((definition) => (
        definition.stage === expected.stage
        && definition.familyRank === expected.rank
        && definition.specialization === specialization.specialization
      ))
      if (matches.length !== 1) {
        errors.push(`Family ${family} specialization ${specialization.specialization} needs one rank-${expected.rank} ${expected.stage}`)
      }
    }
  }
}

function detectCycles(byId: Map<string, SkillDefinition>, errors: string[]): void {
  const visiting = new Set<string>()
  const visited = new Set<string>()

  const visit = (id: string): void => {
    if (visiting.has(id)) {
      errors.push(`Skill prerequisite cycle includes ${id}`)
      return
    }
    if (visited.has(id)) {
      return
    }
    visiting.add(id)
    const definition = byId.get(id)
    for (const prerequisite of definition?.prerequisites ?? []) {
      if (byId.has(prerequisite)) {
        visit(prerequisite)
      }
    }
    visiting.delete(id)
    visited.add(id)
  }

  for (const id of byId.keys()) {
    visit(id)
  }
}
