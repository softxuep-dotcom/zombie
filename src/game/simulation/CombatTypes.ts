import type { AimPoint } from '../input/GameAction'
import type { SkillSystemSnapshot } from './skills/SkillTypes'

export type CombatPhase = 'running' | 'upgrade' | 'victory' | 'defeat'
export type EnemyKind = 'drifter' | 'runner' | 'spitter' | 'shellback' | 'bloomer' | 'burrower' | 'shepherd' | 'maw' | 'fog-carrier'
export type NormalEnemyKind = Exclude<EnemyKind, 'fog-carrier'>
export type EliteAffix = 'resonant' | 'spore'
export type DamageType = 'kinetic' | 'cryo' | 'arc' | 'thermal' | 'collision'
export type EnemyAbility = 'sprint' | 'ranged' | 'front-armor' | 'split' | 'burrow' | 'shield-aura' | 'consume-zone' | 'boss'
export type EnemyTelegraph = 'sprint' | 'ranged-shot' | 'emerge' | 'shield-pulse' | 'elite' | 'boss-charge' | 'boss-leak' | null
export type EffectKind = 'cryo-burst' | 'freeze' | 'ice-shatter' | 'shockwave' | 'kinetic-barrage' | 'cryo-mist' | 'zero-corridor'
  | 'arc-chain' | 'arc-pulse' | 'thunder-net' | 'thermal-blast' | 'slag-pool' | 'thermal-shock'
  | 'drone-shot' | 'drone-swarm' | 'drone-grid' | 'auto-reload' | 'fortress-shield'
  | 'enemy-warning' | 'spore-zone' | 'shield-pulse' | 'boss-fog' | 'boss-stun'

export type EnemyDefinition = {
  kind: EnemyKind
  titleKey: string
  maxHealth: number
  speed: number
  contactDamage: number
  radius: number
  experience: number
  armor: number
  threatPriority: number
  abilities: EnemyAbility[]
  silhouette: 'walker' | 'skitter' | 'spitter' | 'shield' | 'orb' | 'burrower' | 'staff' | 'maw' | 'carrier'
}

export type SpawnSpec = {
  atSeconds: number
  kind: EnemyKind
  lane: number
  wave?: number
  elite?: EliteAffix
  healthScale?: number
  scale?: number
  grantsExperience?: boolean
}

export type WaveDefinition = {
  number: number
  titleKey: string
  startSeconds: number
  priorityShift: boolean
  spawns: readonly SpawnSpec[]
}

export type CombatLimits = {
  enemies: number
  projectiles: number
  effects: number
  zones: number
}

export type CombatOptions = {
  seed?: number
  wave?: readonly SpawnSpec[]
  waves?: readonly WaveDefinition[]
  fortressHealth?: number
  turretDamage?: number
  turretFireInterval?: number
  projectileSpeed?: number
  upgradesEnabled?: boolean
  upgradeExperienceStep?: number
  startingSkillCards?: readonly string[]
  aimAssistBonus?: number
  initialRerolls?: number
  initialCoreCandidates?: readonly string[]
  pinnedCoreId?: string
  showAllSynergyHints?: boolean
  waveRepair?: number
  lethalGuard?: boolean
  startingShield?: number
  limits?: Partial<CombatLimits>
}

export type EnemySnapshot = {
  id: number
  kind: EnemyKind
  titleKey: string
  x: number
  y: number
  health: number
  maxHealth: number
  scale: number
  coldStacks: number
  burnStacks: number
  arcCharges: number
  armorMelt: number
  frozen: boolean
  targetable: boolean
  elite?: EliteAffix
  shield: number
  armorActive: boolean
  telegraph: EnemyTelegraph
  bossPhase?: 1 | 2 | 3
  bossLegs?: readonly [number, number]
}

export type ProjectileSnapshot = {
  id: number
  x: number
  y: number
  targetId: number
  kind: 'basic' | 'rivet'
  scale: number
}

export type EffectSnapshot = {
  id: number
  kind: EffectKind
  x: number
  y: number
  radius: number
  remainingSeconds: number
}

export type CombatSnapshot = {
  phase: CombatPhase
  reviveAvailable: boolean
  tick: number
  elapsedSeconds: number
  aim: AimPoint
  fortress: {
    health: number
    maxHealth: number
    shield: number
  }
  turret: {
    x: number
    y: number
  }
  enemies: EnemySnapshot[]
  projectiles: ProjectileSnapshot[]
  effects: EffectSnapshot[]
  experience: number
  kills: number
  iceShatters: number
  iceShatterBonusDamage: number
  synergyTriggers: Record<'ice-shatter' | 'thermal-shock' | 'plasma-embers' | 'drone-grid' | 'auto-reload', number>
  wave: {
    current: number
    totalWaves: number
    titleKey: string
    priorityShift: boolean
    spawned: number
    total: number
    remaining: number
  }
  limits: {
    activeEnemies: number
    activeProjectiles: number
    activeEffects: number
    activeZones: number
    droppedEnemies: number
    droppedProjectiles: number
    reusedEnemies: number
    reusedProjectiles: number
  }
  upgrade: {
    nextExperience: number
  }
  skills: SkillSystemSnapshot
}
