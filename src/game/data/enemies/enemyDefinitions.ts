import type { EnemyDefinition, EnemyKind, NormalEnemyKind } from '../../simulation/CombatTypes'

export const NORMAL_ENEMY_KINDS: readonly NormalEnemyKind[] = [
  'drifter', 'runner', 'spitter', 'shellback', 'bloomer', 'burrower', 'shepherd', 'maw',
]

export const ENEMY_DEFINITIONS: Readonly<Record<EnemyKind, EnemyDefinition>> = {
  drifter: {
    kind: 'drifter', titleKey: 'enemy.drifter.title', maxHealth: 54, speed: 0.032, contactDamage: 16, radius: 0.036,
    experience: 14, armor: 0, threatPriority: 1, abilities: [], silhouette: 'walker',
  },
  runner: {
    kind: 'runner', titleKey: 'enemy.runner.title', maxHealth: 34, speed: 0.05, contactDamage: 50, radius: 0.028,
    experience: 12, armor: 0, threatPriority: 2.4, abilities: ['sprint'], silhouette: 'skitter',
  },
  spitter: {
    kind: 'spitter', titleKey: 'enemy.spitter.title', maxHealth: 62, speed: 0.028, contactDamage: 14, radius: 0.038,
    experience: 9, armor: 0, threatPriority: 3.2, abilities: ['ranged'], silhouette: 'spitter',
  },
  shellback: {
    kind: 'shellback', titleKey: 'enemy.shellback.title', maxHealth: 118, speed: 0.022, contactDamage: 25, radius: 0.046,
    experience: 11, armor: 0.58, threatPriority: 1.4, abilities: ['front-armor'], silhouette: 'shield',
  },
  bloomer: {
    kind: 'bloomer', titleKey: 'enemy.bloomer.title', maxHealth: 76, speed: 0.027, contactDamage: 19, radius: 0.044,
    experience: 10, armor: 0, threatPriority: 2, abilities: ['split'], silhouette: 'orb',
  },
  burrower: {
    kind: 'burrower', titleKey: 'enemy.burrower.title', maxHealth: 58, speed: 0.038, contactDamage: 28, radius: 0.034,
    experience: 10, armor: 0, threatPriority: 2.8, abilities: ['burrow'], silhouette: 'burrower',
  },
  shepherd: {
    kind: 'shepherd', titleKey: 'enemy.shepherd.title', maxHealth: 84, speed: 0.024, contactDamage: 18, radius: 0.04,
    experience: 12, armor: 0.08, threatPriority: 3.8, abilities: ['shield-aura'], silhouette: 'staff',
  },
  maw: {
    kind: 'maw', titleKey: 'enemy.maw.title', maxHealth: 190, speed: 0.019, contactDamage: 35, radius: 0.055,
    experience: 18, armor: 0.22, threatPriority: 2.2, abilities: ['consume-zone'], silhouette: 'maw',
  },
  'fog-carrier': {
    kind: 'fog-carrier', titleKey: 'enemy.fog-carrier.title', maxHealth: 1200, speed: 0.0065, contactDamage: 100, radius: 0.105,
    experience: 60, armor: 0.62, threatPriority: 8, abilities: ['boss'], silhouette: 'carrier',
  },
}

export const TEST_ENEMIES = ENEMY_DEFINITIONS
