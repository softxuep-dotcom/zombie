import { ENEMY_DEFINITIONS, NORMAL_ENEMY_KINDS } from '../enemies/enemyDefinitions'
import type { EliteAffix, WaveDefinition } from '../../simulation/CombatTypes'

export const validateCombatContent = (waves: readonly WaveDefinition[]): string[] => {
  const errors: string[] = []
  if (NORMAL_ENEMY_KINDS.length !== 8 || new Set(NORMAL_ENEMY_KINDS).size !== 8) {
    errors.push('MVP must define exactly eight unique normal enemy kinds')
  }
  if (waves.length !== 12 || waves.some((definition, index) => definition.number !== index + 1)) {
    errors.push('Campaign must contain sequential waves 1 through 12')
  }
  const affixes = new Set<EliteAffix>()
  for (const definition of waves) {
    if (definition.spawns.length === 0) {
      errors.push(`Wave ${definition.number} has no spawns`)
    }
    for (const spawn of definition.spawns) {
      if (!ENEMY_DEFINITIONS[spawn.kind]) {
        errors.push(`Wave ${definition.number} references unknown enemy ${spawn.kind}`)
      }
      if (spawn.wave !== definition.number || spawn.atSeconds < definition.startSeconds) {
        errors.push(`Wave ${definition.number} contains an invalid spawn timestamp or wave number`)
      }
      if (spawn.lane < 0 || spawn.lane > 4) {
        errors.push(`Wave ${definition.number} contains invalid lane ${spawn.lane}`)
      }
      if (spawn.elite) {
        affixes.add(spawn.elite)
      }
    }
  }
  if (!waves.at(-1)?.spawns.some((spawn) => spawn.kind === 'fog-carrier')) {
    errors.push('Wave 12 must contain the Fog Core Carrier boss')
  }
  if (!affixes.has('resonant') || !affixes.has('spore')) {
    errors.push('Campaign must use both elite affixes')
  }
  if (waves.filter((definition) => definition.priorityShift).length < 3) {
    errors.push('At least three waves must require priority changes')
  }
  return errors
}

export const assertValidCombatContent = (waves: readonly WaveDefinition[]): void => {
  const errors = validateCombatContent(waves)
  if (errors.length > 0) {
    throw new Error(`Invalid combat content:\n${errors.join('\n')}`)
  }
}
