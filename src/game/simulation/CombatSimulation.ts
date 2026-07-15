import { ENEMY_DEFINITIONS } from '../data/enemies/enemyDefinitions'
import { assertValidCombatContent } from '../data/waves/ContentValidator'
import { MVP_CAMPAIGN, MVP_WAVES } from '../data/waves/mvpWaves'
import type { GameAction } from '../input/GameAction'
import type {
  CombatLimits,
  CombatOptions,
  CombatPhase,
  CombatSnapshot,
  DamageType,
  EffectKind,
  EffectSnapshot,
  EliteAffix,
  EnemyKind,
  EnemyTelegraph,
  SpawnSpec,
  WaveDefinition,
} from './CombatTypes'
import { ObjectPool } from './ObjectPool'
import { SeededRandom } from './SeededRandom'
import { SkillSystem } from './skills/SkillSystem'
import type { ActiveSynergy, DraftDefinition, SkillModifiers } from './skills/SkillTypes'

export const FIXED_STEP_SECONDS = 1 / 60
export const FIXED_STEP_MS = FIXED_STEP_SECONDS * 1000
export const DEFAULT_COMBAT_LIMITS: Readonly<CombatLimits> = {
  enemies: 120,
  projectiles: 150,
  effects: 80,
  zones: 24,
}

const FORTRESS_Y = 0.9
const TURRET_POSITION = { x: 0.5, y: 0.94 }
const LANE_POSITIONS = [0.14, 0.32, 0.5, 0.68, 0.86] as const

assertValidCombatContent(MVP_WAVES)

type EnemyState = {
  id: number
  kind: EnemyKind
  x: number
  y: number
  health: number
  maxHealth: number
  scale: number
  grantsExperience: boolean
  coldStacks: number
  frozenSeconds: number
  burnStacks: number
  burnSeconds: number
  burnTickCooldown: number
  arcCharges: number
  armorMelt: number
  elite?: EliteAffix
  targetable: boolean
  shield: number
  armorBrokenSeconds: number
  telegraph: EnemyTelegraph
  behaviorCooldown: number
  behaviorTimer: number
  behaviorState: 'normal' | 'burrowed' | 'emerging'
  boostSeconds: number
  resonanceType?: DamageType
  resonanceHits: number
  resonanceSeconds: number
  bossPhase?: 1 | 2 | 3
  bossLegs?: [number, number]
  bossStunnedSeconds: number
  bossArmorBroken: boolean
}

type ProjectileState = {
  id: number
  x: number
  y: number
  targetId: number
  kind: 'basic' | 'rivet'
  scale: number
  damage: number
  speed: number
  remainingPenetrations: number
  returnAvailable: boolean
  returnPenetration: number
  returning: boolean
  hitEnemyIds: number[]
}

type EffectState = EffectSnapshot

type MistZoneState = {
  id: number
  x: number
  y: number
  radius: number
  remainingSeconds: number
  tickCooldown: number
  damage: number
  drift: boolean
}

type SporeZoneState = {
  id: number
  x: number
  y: number
  radius: number
  remainingSeconds: number
  tickCooldown: number
}

type SlagZoneState = {
  id: number
  x: number
  y: number
  radius: number
  remainingSeconds: number
  tickCooldown: number
  damage: number
}

type ResolvedOptions = {
  seed: number
  wave: readonly SpawnSpec[]
  waves: readonly WaveDefinition[]
  fortressHealth: number
  turretDamage: number
  turretFireInterval: number
  projectileSpeed: number
  upgradesEnabled: boolean
  upgradeExperienceStep: number
  startingSkillCards: readonly string[]
  aimAssistBonus: number
  initialRerolls: number
  initialCoreCandidates: readonly string[]
  pinnedCoreId?: string
  showAllSynergyHints: boolean
  waveRepair: number
  lethalGuard: boolean
  startingShield: number
  limits: CombatLimits
}

const createEnemyShell = (): EnemyState => ({
  id: 0, kind: 'drifter', x: 0, y: 0, health: 1, maxHealth: 1, scale: 1, grantsExperience: true,
  coldStacks: 0, frozenSeconds: 0, targetable: true, shield: 0, armorBrokenSeconds: 0,
  burnStacks: 0, burnSeconds: 0, burnTickCooldown: 0, arcCharges: 0, armorMelt: 0,
  telegraph: null, behaviorCooldown: 0, behaviorTimer: 0, behaviorState: 'normal', boostSeconds: 0,
  resonanceHits: 0, resonanceSeconds: 0, bossStunnedSeconds: 0, bossArmorBroken: false,
})

const createProjectileShell = (): ProjectileState => ({
  id: 0, x: 0, y: 0, targetId: 0, kind: 'basic', scale: 1, damage: 0, speed: 0,
  remainingPenetrations: 0, returnAvailable: false, returnPenetration: 0, returning: false, hitEnemyIds: [],
})

const createEffectShell = (): EffectState => ({
  id: 0, kind: 'enemy-warning', x: 0, y: 0, radius: 0, remainingSeconds: 0,
})

export class CombatSimulation {
  private readonly options: ResolvedOptions
  private readonly random: SeededRandom
  private readonly skillSystem: SkillSystem
  private readonly enemyPool = new ObjectPool<EnemyState>()
  private readonly projectilePool = new ObjectPool<ProjectileState>()
  private readonly effectPool = new ObjectPool<EffectState>()
  private phase: CombatPhase = 'running'
  private reviveUsed = false
  private tick = 0
  private accumulatorMs = 0
  private aim = { x: 0.5, y: 0.34 }
  private fortressHealth: number
  private fortressMaxHealth: number
  private spawnIndex = 0
  private nextEntityId = 1
  private turretCooldown = 0
  private cryoCooldown = 0
  private arcCooldown = 0
  private thermalCooldown = 0
  private engineeringCooldown = 0
  private kineticUltimateCooldown = 5
  private cryoUltimateCooldown = 5
  private arcUltimateCooldown = 5
  private arcFeedbackRefund = 0
  private thermalUltimateCooldown = 5
  private engineeringUltimateCooldown = 5
  private fortressShield = 0
  private lethalGuardUsed = false
  private lastWaveNumber = 1
  private engineeringEmergencyUsed = false
  private droneActionCount = 0
  private experience = 0
  private nextUpgradeExperience: number
  private kills = 0
  private iceShatters = 0
  private iceShatterBonusDamage = 0
  private synergyTriggers: Record<ActiveSynergy, number> = {
    'ice-shatter': 0, 'thermal-shock': 0, 'plasma-embers': 0, 'drone-grid': 0, 'auto-reload': 0,
  }
  private droppedEnemies = 0
  private droppedProjectiles = 0
  private enemies: EnemyState[] = []
  private projectiles: ProjectileState[] = []
  private effects: EffectState[] = []
  private mistZones: MistZoneState[] = []
  private sporeZones: SporeZoneState[] = []
  private slagZones: SlagZoneState[] = []

  constructor(options: CombatOptions = {}) {
    const isCampaign = !options.wave && !options.waves
    const waves = options.waves ?? (options.wave
      ? [{
          number: 1,
          titleKey: 'wave.test.title',
          startSeconds: Math.min(...options.wave.map((spawn) => spawn.atSeconds), 0),
          priorityShift: false,
          spawns: options.wave,
        }]
      : MVP_WAVES)
    const wave = options.wave ?? waves.flatMap((definition) => definition.spawns)
    this.options = {
      seed: options.seed ?? 0xf061_1e,
      wave: isCampaign ? MVP_CAMPAIGN : wave,
      waves,
      fortressHealth: options.fortressHealth ?? 100,
      turretDamage: options.turretDamage ?? 18,
      turretFireInterval: options.turretFireInterval ?? 0.68,
      projectileSpeed: options.projectileSpeed ?? 1.25,
      upgradesEnabled: options.upgradesEnabled ?? true,
      upgradeExperienceStep: options.upgradeExperienceStep ?? (isCampaign ? 75 : 12),
      startingSkillCards: options.startingSkillCards ?? [],
      aimAssistBonus: options.aimAssistBonus ?? 0,
      initialRerolls: options.initialRerolls ?? 1,
      initialCoreCandidates: options.initialCoreCandidates ?? ['kinetic-core-rivet', 'cryo-core-capsule', 'arc-core-coil'],
      pinnedCoreId: options.pinnedCoreId,
      showAllSynergyHints: options.showAllSynergyHints ?? false,
      waveRepair: options.waveRepair ?? 0,
      lethalGuard: options.lethalGuard ?? false,
      startingShield: options.startingShield ?? 0,
      limits: { ...DEFAULT_COMBAT_LIMITS, ...options.limits },
    }
    this.random = new SeededRandom(this.options.seed)
    this.skillSystem = new SkillSystem(this.options.seed ^ 0x51_11_5e, {
      initialRerolls: this.options.initialRerolls,
      initialCoreCandidates: this.options.initialCoreCandidates,
      pinnedCoreId: this.options.pinnedCoreId,
      showAllSynergyHints: this.options.showAllSynergyHints,
    })
    for (const cardId of this.options.startingSkillCards) {
      this.skillSystem.applyCard(cardId, false)
    }
    this.fortressHealth = this.options.fortressHealth
    this.fortressMaxHealth = this.options.fortressHealth
    this.fortressShield = this.options.startingShield
    this.nextUpgradeExperience = this.options.upgradeExperienceStep
  }

  dispatch(action: GameAction): void {
    if (action.type === 'revive') {
      this.revive()
      return
    }
    if (action.type === 'select-upgrade') {
      if (this.phase === 'upgrade') {
        this.selectUpgrade(action.index)
      }
      return
    }
    if (action.type === 'reroll-upgrade') {
      if (this.phase === 'upgrade') {
        this.skillSystem.reroll()
      }
      return
    }
    if (this.phase !== 'running') {
      return
    }
    this.aim = {
      x: Math.min(1, Math.max(0, action.point.x)),
      y: Math.min(1, Math.max(0, action.point.y)),
    }
  }

  advance(deltaMs: number): CombatSnapshot {
    if (this.phase !== 'running') {
      return this.getSnapshot()
    }
    this.accumulatorMs += Math.min(250, Math.max(0, deltaMs))
    while (this.accumulatorMs + Number.EPSILON >= FIXED_STEP_MS && this.phase === 'running') {
      this.stepFixed()
      this.accumulatorMs -= FIXED_STEP_MS
    }
    return this.getSnapshot()
  }

  stepTicks(count = 1): CombatSnapshot {
    const safeCount = Math.max(0, Math.floor(count))
    for (let index = 0; index < safeCount && this.phase === 'running'; index += 1) {
      this.stepFixed()
    }
    return this.getSnapshot()
  }

  getSnapshot(): CombatSnapshot {
    const wave = this.getCurrentWave()
    const enemyPoolStats = this.enemyPool.getStats()
    const projectilePoolStats = this.projectilePool.getStats()
    return {
      phase: this.phase,
      reviveAvailable: !this.reviveUsed,
      tick: this.tick,
      elapsedSeconds: this.tick * FIXED_STEP_SECONDS,
      aim: { ...this.aim },
      fortress: { health: this.fortressHealth, maxHealth: this.fortressMaxHealth, shield: this.fortressShield },
      turret: { ...TURRET_POSITION },
      enemies: this.enemies.map((enemy) => {
        const definition = ENEMY_DEFINITIONS[enemy.kind]
        return {
          id: enemy.id,
          kind: enemy.kind,
          titleKey: definition.titleKey,
          x: enemy.x,
          y: enemy.y,
          health: enemy.health,
          maxHealth: enemy.maxHealth,
          scale: enemy.scale,
          coldStacks: enemy.coldStacks,
          burnStacks: enemy.burnStacks,
          arcCharges: enemy.arcCharges,
          armorMelt: enemy.armorMelt,
          frozen: enemy.frozenSeconds > 0,
          targetable: enemy.targetable,
          elite: enemy.elite,
          shield: enemy.shield,
          armorActive: this.isArmorActive(enemy),
          telegraph: enemy.telegraph,
          bossPhase: enemy.bossPhase,
          bossLegs: enemy.bossLegs ? [...enemy.bossLegs] as [number, number] : undefined,
        }
      }),
      projectiles: this.projectiles.map((projectile) => ({
        id: projectile.id, x: projectile.x, y: projectile.y, targetId: projectile.targetId,
        kind: projectile.kind, scale: projectile.scale,
      })),
      effects: [
        ...this.effects.map((effect) => ({ ...effect })),
        ...this.mistZones.map((zone) => ({
          id: zone.id, kind: 'cryo-mist' as const, x: zone.x, y: zone.y,
          radius: zone.radius, remainingSeconds: zone.remainingSeconds,
        })),
        ...this.sporeZones.map((zone) => ({
          id: zone.id, kind: 'spore-zone' as const, x: zone.x, y: zone.y,
          radius: zone.radius, remainingSeconds: zone.remainingSeconds,
        })),
        ...this.slagZones.map((zone) => ({
          id: zone.id, kind: 'slag-pool' as const, x: zone.x, y: zone.y,
          radius: zone.radius, remainingSeconds: zone.remainingSeconds,
        })),
      ],
      experience: this.experience,
      kills: this.kills,
      iceShatters: this.iceShatters,
      iceShatterBonusDamage: this.iceShatterBonusDamage,
      synergyTriggers: { ...this.synergyTriggers },
      wave: {
        current: wave.number,
        totalWaves: this.options.waves.length,
        titleKey: wave.titleKey,
        priorityShift: wave.priorityShift,
        spawned: this.spawnIndex,
        total: this.options.wave.length,
        remaining: this.options.wave.length - this.spawnIndex + this.enemies.length,
      },
      limits: {
        activeEnemies: this.enemies.length,
        activeProjectiles: this.projectiles.length,
        activeEffects: this.effects.length,
        activeZones: this.mistZones.length + this.sporeZones.length + this.slagZones.length,
        droppedEnemies: this.droppedEnemies,
        droppedProjectiles: this.droppedProjectiles,
        reusedEnemies: enemyPoolStats.reused,
        reusedProjectiles: projectilePoolStats.reused,
      },
      upgrade: { nextExperience: this.nextUpgradeExperience },
      skills: this.skillSystem.getSnapshot(),
    }
  }

  private stepFixed(): void {
    this.tick += 1
    this.applyWaveRepairIfNeeded()
    this.updateTransientEffects()
    this.spawnDueEnemies()
    this.updateSporeZones()
    this.updateEnemies()
    if (this.phase !== 'running') {
      return
    }
    const modifiers = this.skillSystem.getModifiers()
    this.updateMistZones(modifiers)
    this.updateSlagZones(modifiers)
    this.updateCryoWeapon(modifiers)
    this.updateThermalWeapon(modifiers)
    this.updateArcWeapon(modifiers)
    this.updateEngineering(modifiers)
    this.updateKineticUltimate(modifiers)
    this.updateWeapon(modifiers)
    this.moveProjectiles(modifiers)
    this.openUpgradeIfReady()
    if (this.phase === 'running') {
      this.checkVictory()
    }
  }

  private spawnDueEnemies(): void {
    const elapsedSeconds = this.tick * FIXED_STEP_SECONDS
    while (
      this.spawnIndex < this.options.wave.length
      && this.options.wave[this.spawnIndex]!.atSeconds <= elapsedSeconds + Number.EPSILON
    ) {
      this.spawnEnemy(this.options.wave[this.spawnIndex]!)
      this.spawnIndex += 1
    }
  }

  private spawnEnemy(spawn: SpawnSpec, at?: { x: number; y: number }): EnemyState | undefined {
    if (this.enemies.length >= this.options.limits.enemies) {
      this.droppedEnemies += 1
      return undefined
    }
    const definition = ENEMY_DEFINITIONS[spawn.kind]
    const lane = LANE_POSITIONS[Math.min(LANE_POSITIONS.length - 1, Math.max(0, spawn.lane))]!
    const enemy = this.enemyPool.acquire(createEnemyShell)
    const healthScale = spawn.healthScale ?? 1
    Object.assign(enemy, {
      id: this.nextEntityId++,
      kind: spawn.kind,
      x: at?.x ?? Math.min(0.92, Math.max(0.08, lane + this.random.range(-0.025, 0.025))),
      y: at?.y ?? 0.025 - this.random.range(0, 0.018),
      health: definition.maxHealth * healthScale,
      maxHealth: definition.maxHealth * healthScale,
      scale: spawn.scale ?? 1,
      grantsExperience: spawn.grantsExperience ?? true,
      coldStacks: 0,
      frozenSeconds: 0,
      burnStacks: 0,
      burnSeconds: 0,
      burnTickCooldown: 0,
      arcCharges: 0,
      armorMelt: 0,
      elite: spawn.elite,
      targetable: true,
      shield: 0,
      armorBrokenSeconds: 0,
      telegraph: spawn.elite ? 'elite' : null,
      behaviorCooldown: spawn.kind === 'runner' ? 3.2 : spawn.kind === 'spitter' ? 2.8 : 0,
      behaviorTimer: 0,
      behaviorState: 'normal',
      boostSeconds: 0,
      resonanceType: undefined,
      resonanceHits: 0,
      resonanceSeconds: 0,
      bossPhase: spawn.kind === 'fog-carrier' ? 1 : undefined,
      bossLegs: spawn.kind === 'fog-carrier' ? [90, 90] : undefined,
      bossStunnedSeconds: 0,
      bossArmorBroken: false,
    } satisfies Partial<EnemyState>)
    this.enemies.push(enemy)
    if (spawn.elite) {
      this.addEffect('enemy-warning', enemy.x, enemy.y, definition.radius * 2.2, 2)
    }
    return enemy
  }

  private updateEnemies(): void {
    const modifiers = this.skillSystem.getModifiers()
    for (const enemy of [...this.enemies]) {
      if (!this.enemies.includes(enemy)) {
        continue
      }
      this.updateEnemyTimers(enemy, modifiers)
      let speedMultiplier = this.updateEnemyBehavior(enemy, modifiers)
      if (!this.enemies.includes(enemy) || this.phase !== 'running') {
        continue
      }
      if (enemy.frozenSeconds > 0 || enemy.bossStunnedSeconds > 0 || enemy.behaviorState === 'burrowed') {
        continue
      }
      const definition = ENEMY_DEFINITIONS[enemy.kind]
      const slowMultiplier = Math.max(enemy.kind === 'fog-carrier' ? 0.65 : 0.35, 1 - enemy.coldStacks * modifiers.cryo.slowPerStack)
      if (enemy.boostSeconds > 0) {
        speedMultiplier *= 1.55
      }
      enemy.y += definition.speed * speedMultiplier * slowMultiplier * FIXED_STEP_SECONDS
      if (enemy.y + definition.radius * enemy.scale >= FORTRESS_Y) {
        this.damageFortress(definition.contactDamage)
        this.removeEnemy(enemy)
      }
    }
  }

  private updateEnemyTimers(enemy: EnemyState, modifiers: SkillModifiers): void {
    enemy.frozenSeconds = Math.max(0, enemy.frozenSeconds - FIXED_STEP_SECONDS)
    enemy.armorBrokenSeconds = Math.max(0, enemy.armorBrokenSeconds - FIXED_STEP_SECONDS)
    enemy.behaviorCooldown = Math.max(0, enemy.behaviorCooldown - FIXED_STEP_SECONDS)
    enemy.behaviorTimer = Math.max(0, enemy.behaviorTimer - FIXED_STEP_SECONDS)
    enemy.boostSeconds = Math.max(0, enemy.boostSeconds - FIXED_STEP_SECONDS)
    enemy.resonanceSeconds = Math.max(0, enemy.resonanceSeconds - FIXED_STEP_SECONDS)
    enemy.bossStunnedSeconds = Math.max(0, enemy.bossStunnedSeconds - FIXED_STEP_SECONDS)
    enemy.burnSeconds = Math.max(0, enemy.burnSeconds - FIXED_STEP_SECONDS)
    enemy.burnTickCooldown = Math.max(0, enemy.burnTickCooldown - FIXED_STEP_SECONDS)
    if (enemy.burnStacks > 0 && enemy.burnSeconds > 0 && enemy.burnTickCooldown === 0) {
      enemy.burnTickCooldown = 1
      this.damageEnemy(enemy, enemy.burnStacks * modifiers.thermal.burnDamage, modifiers, 'thermal')
      if (!this.enemies.includes(enemy)) {
        return
      }
    }
    if (enemy.burnSeconds === 0) {
      enemy.burnStacks = 0
    }
    if (enemy.resonanceSeconds === 0) {
      enemy.resonanceHits = 0
      enemy.resonanceType = undefined
    }
    if (enemy.telegraph === 'elite' && this.tick * FIXED_STEP_SECONDS > 2) {
      enemy.telegraph = null
    }
  }

  private updateEnemyBehavior(enemy: EnemyState, modifiers: SkillModifiers): number {
    if (enemy.kind === 'runner') {
      if (enemy.behaviorTimer > 0) {
        enemy.telegraph = null
        return 2.8
      }
      if (enemy.behaviorCooldown <= 0) {
        enemy.behaviorTimer = 0.82
        enemy.behaviorCooldown = 5.2
        enemy.telegraph = 'sprint'
      } else if (enemy.behaviorCooldown < 0.7) {
        enemy.telegraph = 'sprint'
      }
    }

    if (enemy.kind === 'spitter' && enemy.y >= 0.46) {
      if (enemy.behaviorCooldown <= 0) {
        this.damageFortress(7)
        enemy.behaviorCooldown = 4.2
        enemy.telegraph = null
        this.addEffect('enemy-warning', enemy.x, FORTRESS_Y, 0.08, 0.45)
      } else if (enemy.behaviorCooldown < 0.65) {
        enemy.telegraph = 'ranged-shot'
      }
      return 0
    }

    if (enemy.kind === 'burrower') {
      if (enemy.behaviorState === 'normal' && enemy.y >= 0.27) {
        enemy.behaviorState = 'burrowed'
        enemy.targetable = false
        enemy.behaviorTimer = 1.25
        enemy.telegraph = 'emerge'
        this.addEffect('enemy-warning', enemy.x, 0.72, 0.065, 1.25)
      } else if (enemy.behaviorState === 'burrowed' && enemy.behaviorTimer <= 0) {
        enemy.behaviorState = 'emerging'
        enemy.y = 0.72
        enemy.targetable = true
        enemy.telegraph = 'emerge'
        enemy.behaviorTimer = 0.45
      } else if (enemy.behaviorState === 'emerging' && enemy.behaviorTimer <= 0) {
        enemy.behaviorState = 'normal'
        enemy.telegraph = null
      }
    }

    if (enemy.kind === 'shepherd' && enemy.behaviorCooldown <= 0) {
      for (const ally of this.enemies) {
        if (ally.id !== enemy.id && Math.hypot(ally.x - enemy.x, ally.y - enemy.y) <= 0.18) {
          ally.shield = Math.max(ally.shield, 18)
        }
      }
      enemy.behaviorCooldown = 2.8
      enemy.telegraph = 'shield-pulse'
      this.addEffect('shield-pulse', enemy.x, enemy.y, 0.18, 0.55)
    } else if (enemy.kind === 'shepherd' && enemy.behaviorCooldown < 2.2) {
      enemy.telegraph = null
    }

    if (enemy.kind === 'maw') {
      const eatenMist = this.mistZones.findIndex((zone) => Math.hypot(zone.x - enemy.x, zone.y - enemy.y) <= zone.radius + 0.06)
      const eatenSpore = this.sporeZones.findIndex((zone) => Math.hypot(zone.x - enemy.x, zone.y - enemy.y) <= zone.radius + 0.06)
      const eatenSlag = this.slagZones.findIndex((zone) => Math.hypot(zone.x - enemy.x, zone.y - enemy.y) <= zone.radius + 0.06)
      if (eatenMist >= 0) {
        this.mistZones.splice(eatenMist, 1)
        enemy.boostSeconds = 3
        enemy.health = Math.min(enemy.maxHealth, enemy.health + 12)
      }
      if (eatenSpore >= 0) {
        this.sporeZones.splice(eatenSpore, 1)
        enemy.boostSeconds = 3
        enemy.health = Math.min(enemy.maxHealth, enemy.health + 12)
      }
      if (eatenSlag >= 0) {
        this.slagZones.splice(eatenSlag, 1)
        enemy.boostSeconds = 3
        enemy.health = Math.min(enemy.maxHealth, enemy.health + 12)
      }
    }

    if (enemy.kind === 'fog-carrier') {
      return this.updateBoss(enemy, modifiers)
    }
    return 1
  }

  private updateBoss(enemy: EnemyState, _modifiers: SkillModifiers): number {
    const ratio = enemy.health / enemy.maxHealth
    const nextPhase: 1 | 2 | 3 = ratio > 0.7 ? 1 : ratio > 0.35 ? 2 : 3
    if (nextPhase !== enemy.bossPhase) {
      enemy.bossPhase = nextPhase
      enemy.behaviorCooldown = nextPhase === 2 ? 1.2 : 0.8
      this.addEffect(nextPhase === 2 ? 'boss-fog' : 'enemy-warning', enemy.x, enemy.y, 0.24, 1.2)
    }
    if (enemy.bossStunnedSeconds > 0) {
      enemy.telegraph = null
      return 0
    }
    if (enemy.bossPhase === 2 && enemy.behaviorCooldown <= 0) {
      enemy.telegraph = 'boss-leak'
      this.addEffect('boss-fog', enemy.x, enemy.y + 0.05, 0.25, 2)
      for (const offset of [-0.11, 0.11]) {
        this.spawnEnemy(
          { atSeconds: 0, kind: 'runner', lane: 2, healthScale: 0.8, scale: 0.85, grantsExperience: false },
          { x: Math.min(0.9, Math.max(0.1, enemy.x + offset)), y: enemy.y + 0.04 },
        )
      }
      enemy.behaviorCooldown = 8
    }
    if (enemy.bossPhase === 3) {
      enemy.telegraph = 'boss-charge'
      return 2.65
    }
    return enemy.bossPhase === 2 ? 1.25 : 1
  }

  private updateWeapon(modifiers: SkillModifiers): void {
    const interval = this.options.turretFireInterval * modifiers.kinetic.fireIntervalMultiplier
    this.turretCooldown = Math.max(0, this.turretCooldown - FIXED_STEP_SECONDS)
    if (this.turretCooldown > 0 || this.enemies.length === 0) {
      return
    }
    const target = this.selectTarget(modifiers)
    if (target) {
      this.createProjectile(target, modifiers)
      this.turretCooldown = interval
    }
  }

  private createProjectile(target: EnemyState, modifiers: SkillModifiers, ultimate = false): void {
    if (this.projectiles.length >= this.options.limits.projectiles) {
      this.droppedProjectiles += 1
      return
    }
    const projectile = this.projectilePool.acquire(createProjectileShell)
    Object.assign(projectile, {
      id: this.nextEntityId++, x: TURRET_POSITION.x, y: TURRET_POSITION.y, targetId: target.id,
      kind: modifiers.kinetic.active ? 'rivet' : 'basic',
      scale: ultimate ? modifiers.kinetic.projectileScale * 1.35 : modifiers.kinetic.projectileScale,
      damage: this.options.turretDamage * modifiers.kinetic.damageMultiplier * (ultimate ? 0.9 : 1),
      speed: this.options.projectileSpeed * modifiers.kinetic.projectileSpeedMultiplier,
      remainingPenetrations: modifiers.kinetic.penetration,
      returnAvailable: modifiers.kinetic.returning,
      returnPenetration: modifiers.kinetic.returnPenetration,
      returning: false,
      hitEnemyIds: [],
    } satisfies Partial<ProjectileState>)
    this.projectiles.push(projectile)
  }

  private selectTarget(modifiers: SkillModifiers): EnemyState | undefined {
    let selected: EnemyState | undefined
    let selectedScore = Number.POSITIVE_INFINITY
    for (const enemy of this.enemies) {
      if (!enemy.targetable) {
        continue
      }
      const definition = ENEMY_DEFINITIONS[enemy.kind]
      const horizontalDistance = Math.max(0, Math.abs(enemy.x - this.aim.x) - modifiers.utility.aimAssist - this.options.aimAssistBonus)
      const verticalDistance = Math.abs(enemy.y - this.aim.y)
      const score = horizontalDistance * 2.2 + verticalDistance * 0.35
        + (1 - enemy.y) * 0.18 - definition.threatPriority * 0.015
      if (score < selectedScore || (score === selectedScore && enemy.id < (selected?.id ?? Number.MAX_SAFE_INTEGER))) {
        selected = enemy
        selectedScore = score
      }
    }
    return selected
  }

  private moveProjectiles(modifiers: SkillModifiers): void {
    const active: ProjectileState[] = []
    for (const projectile of this.projectiles) {
      const target = this.enemies.find((enemy) => enemy.id === projectile.targetId && enemy.targetable)
      if (!target) {
        this.projectilePool.release(projectile)
        continue
      }
      const dx = target.x - projectile.x
      const dy = target.y - projectile.y
      const distance = Math.hypot(dx, dy)
      const travel = projectile.speed * FIXED_STEP_SECONDS
      const hitDistance = ENEMY_DEFINITIONS[target.kind].radius * target.scale + 0.012 * projectile.scale
      if (distance <= travel + hitDistance) {
        projectile.x = target.x
        projectile.y = target.y
        this.hitEnemyWithProjectile(target, projectile, modifiers)
        projectile.hitEnemyIds.push(target.id)
        const nextTarget = this.findNextProjectileTarget(projectile)
        if (projectile.remainingPenetrations > 0 && nextTarget) {
          projectile.remainingPenetrations -= 1
          projectile.damage *= 0.9
          projectile.targetId = nextTarget.id
          active.push(projectile)
        } else if (projectile.returnAvailable && !projectile.returning && nextTarget) {
          projectile.returning = true
          projectile.returnAvailable = false
          projectile.damage *= 0.75
          projectile.remainingPenetrations = projectile.returnPenetration
          projectile.targetId = nextTarget.id
          active.push(projectile)
        } else {
          this.projectilePool.release(projectile)
        }
        continue
      }
      projectile.x += (dx / Math.max(distance, Number.EPSILON)) * travel
      projectile.y += (dy / Math.max(distance, Number.EPSILON)) * travel
      active.push(projectile)
    }
    this.projectiles = active
  }

  private hitEnemyWithProjectile(target: EnemyState, projectile: ProjectileState, modifiers: SkillModifiers): void {
    if (this.hitBossWeakpoint(target, projectile.damage)) {
      return
    }
    const wasFrozen = target.frozenSeconds > 0
    const shouldShatter = projectile.kind === 'rivet' && modifiers.iceShatter && (wasFrozen || target.coldStacks >= 3)
    let damage = projectile.damage * (wasFrozen ? modifiers.cryo.frozenDamageMultiplier : 1)
    if (shouldShatter) {
      damage += 16
      this.iceShatterBonusDamage += 16
      this.triggerIceShatter(target)
    }
    this.damageEnemy(target, damage, modifiers, 'kinetic')
    if (!this.enemies.includes(target)) {
      return
    }
    if (modifiers.kinetic.knockback > 0) {
      if (target.kind !== 'fog-carrier' || target.bossPhase !== 3) {
        target.y = Math.max(0, target.y - modifiers.kinetic.knockback)
      }
      if (target.kind === 'shellback' && modifiers.kinetic.knockback >= 0.05) {
        target.armorBrokenSeconds = 2.5
      }
      this.applyImpactEffects(target, modifiers)
    }
  }

  private hitBossWeakpoint(target: EnemyState, damage: number): boolean {
    if (target.kind !== 'fog-carrier' || target.bossPhase !== 1 || target.bossArmorBroken || !target.bossLegs) {
      return false
    }
    const side = this.aim.x < target.x - 0.04 ? 0 : this.aim.x > target.x + 0.04 ? 1 : undefined
    if (side === undefined || target.bossLegs[side] <= 0) {
      return false
    }
    target.bossLegs[side] = Math.max(0, target.bossLegs[side] - damage)
    this.addEffect('enemy-warning', target.x + (side === 0 ? -0.09 : 0.09), target.y + 0.04, 0.045, 0.25)
    if (target.bossLegs[0] === 0 && target.bossLegs[1] === 0) {
      target.bossArmorBroken = true
      target.bossStunnedSeconds = 3
      target.telegraph = null
      this.addEffect('boss-stun', target.x, target.y, 0.18, 1.2)
    }
    return true
  }

  private findNextProjectileTarget(projectile: ProjectileState): EnemyState | undefined {
    return this.enemies
      .filter((enemy) => enemy.targetable && !projectile.hitEnemyIds.includes(enemy.id))
      .sort((first, second) => {
        const firstDistance = Math.hypot(first.x - projectile.x, first.y - projectile.y)
        const secondDistance = Math.hypot(second.x - projectile.x, second.y - projectile.y)
        return firstDistance - secondDistance || first.id - second.id
      })[0]
  }

  private applyImpactEffects(target: EnemyState, modifiers: SkillModifiers): void {
    const collisionTarget = this.enemies
      .filter((enemy) => enemy.id !== target.id && enemy.targetable)
      .find((enemy) => Math.hypot(enemy.x - target.x, enemy.y - target.y) <= 0.075)
    if (collisionTarget && modifiers.kinetic.collisionDamage > 0) {
      this.damageEnemy(collisionTarget, modifiers.kinetic.collisionDamage, modifiers, 'collision')
      if (modifiers.kinetic.chainKnockback && this.enemies.includes(collisionTarget)) {
        collisionTarget.y = Math.max(0, collisionTarget.y - 0.025)
      }
    }
    if (modifiers.kinetic.shockwave) {
      this.addEffect('shockwave', target.x, target.y, 0.1, 0.35)
      for (const enemy of [...this.enemies]) {
        if (enemy.id !== target.id && Math.hypot(enemy.x - target.x, enemy.y - target.y) <= 0.1) {
          this.damageEnemy(enemy, 8, modifiers, 'collision')
        }
      }
    }
  }

  private triggerIceShatter(target: EnemyState): void {
    const origin = { x: target.x, y: target.y }
    target.frozenSeconds = 0
    target.coldStacks = 0
    this.iceShatters += 1
    this.synergyTriggers['ice-shatter'] += 1
    this.addEffect('ice-shatter', origin.x, origin.y, 0.17, 0.55)
    const scatterTargets = this.enemies
      .filter((enemy) => enemy.id !== target.id && enemy.y <= origin.y + 0.08)
      .filter((enemy) => Math.abs(enemy.x - origin.x) <= 0.24)
      .sort((first, second) => Math.hypot(first.x - origin.x, first.y - origin.y) - Math.hypot(second.x - origin.x, second.y - origin.y))
      .slice(0, 3)
    const modifiers = this.skillSystem.getModifiers()
    for (const enemy of scatterTargets) {
      this.damageEnemy(enemy, 9, modifiers, 'cryo')
      this.iceShatterBonusDamage += 9
    }
  }

  private updateCryoWeapon(modifiers: SkillModifiers): void {
    if (!modifiers.cryo.active || this.enemies.length === 0) {
      return
    }
    this.cryoCooldown = Math.max(0, this.cryoCooldown - FIXED_STEP_SECONDS)
    if (this.cryoCooldown === 0) {
      const centerTarget = this.enemies.filter((enemy) => enemy.targetable).sort((first, second) => {
        const firstDistance = Math.hypot(first.x - this.aim.x, first.y - this.aim.y)
        const secondDistance = Math.hypot(second.x - this.aim.x, second.y - this.aim.y)
        return firstDistance - secondDistance || first.id - second.id
      })[0]
      if (centerTarget) {
        this.applyCryoBurst(centerTarget.x, centerTarget.y, modifiers, modifiers.cryo.radius)
      }
      this.cryoCooldown = modifiers.cryo.interval
    }
    this.cryoUltimateCooldown = Math.max(0, this.cryoUltimateCooldown - FIXED_STEP_SECONDS)
    if (this.cryoUltimateCooldown === 0 && (modifiers.cryo.zeroCorridor || modifiers.cryo.whiteout)) {
      if (modifiers.cryo.zeroCorridor) {
        this.addEffect('zero-corridor', this.aim.x, 0.46, 0.22, 0.8)
        for (const enemy of this.enemies) {
          if (Math.abs(enemy.x - this.aim.x) <= 0.11) {
            enemy.frozenSeconds = Math.max(enemy.frozenSeconds, enemy.kind === 'fog-carrier' ? 0.8 : 2.4)
          }
        }
      }
      if (modifiers.cryo.whiteout) {
        this.createMistZone(this.aim.x, this.aim.y, 0.42, modifiers, 4.5)
      }
      this.cryoUltimateCooldown = 5
    }
  }

  private applyCryoBurst(x: number, y: number, modifiers: SkillModifiers, radius: number): void {
    this.addEffect('cryo-burst', x, y, radius, 0.45)
    const targets = [...this.enemies].filter((enemy) => Math.hypot(enemy.x - x, enemy.y - y) <= radius)
    for (const enemy of targets) {
      this.damageEnemy(enemy, modifiers.cryo.damage, modifiers, 'cryo')
      if (this.enemies.includes(enemy)) {
        this.applyCold(enemy, modifiers.cryo.coldPerBurst, modifiers)
      }
    }
    if (modifiers.cryo.mist) {
      this.createMistZone(x, y, radius, modifiers, modifiers.cryo.mistDuration)
    }
  }

  private applyCold(enemy: EnemyState, stacks: number, modifiers: SkillModifiers): void {
    enemy.coldStacks = Math.min(5, enemy.coldStacks + stacks)
    const freezeThreshold = enemy.kind === 'runner' || enemy.kind === 'burrower' ? 2 : enemy.kind === 'fog-carrier' ? 5 : 3
    if (modifiers.cryo.deepFreeze && enemy.coldStacks >= freezeThreshold) {
      enemy.frozenSeconds = Math.max(enemy.frozenSeconds, enemy.kind === 'fog-carrier' ? 0.8 : 2.4)
      this.addEffect('freeze', enemy.x, enemy.y, 0.06 * enemy.scale, 0.5)
    }
  }

  private createMistZone(x: number, y: number, radius: number, modifiers: SkillModifiers, duration: number): void {
    if (this.mistZones.length + this.sporeZones.length + this.slagZones.length >= this.options.limits.zones) {
      return
    }
    this.mistZones.push({
      id: this.nextEntityId++, x, y, radius, remainingSeconds: duration, tickCooldown: 0,
      damage: modifiers.cryo.mistDamage, drift: modifiers.cryo.mistDrift,
    })
  }

  private updateMistZones(modifiers: SkillModifiers): void {
    const active: MistZoneState[] = []
    for (const zone of this.mistZones) {
      zone.remainingSeconds -= FIXED_STEP_SECONDS
      zone.tickCooldown -= FIXED_STEP_SECONDS
      if (zone.drift && this.enemies.length > 0) {
        const averageX = this.enemies.reduce((sum, enemy) => sum + enemy.x, 0) / this.enemies.length
        zone.x += Math.sign(averageX - zone.x) * Math.min(Math.abs(averageX - zone.x), 0.04 * FIXED_STEP_SECONDS)
      }
      if (zone.tickCooldown <= 0) {
        for (const enemy of [...this.enemies]) {
          if (Math.hypot(enemy.x - zone.x, enemy.y - zone.y) <= zone.radius) {
            this.damageEnemy(enemy, zone.damage, modifiers, 'cryo')
            if (this.enemies.includes(enemy)) {
              this.applyCold(enemy, 1, modifiers)
            }
          }
        }
        zone.tickCooldown = 0.6
      }
      if (zone.remainingSeconds > 0) {
        active.push(zone)
      }
    }
    this.mistZones = active
  }

  private updateSporeZones(): void {
    const active: SporeZoneState[] = []
    for (const zone of this.sporeZones) {
      zone.remainingSeconds -= FIXED_STEP_SECONDS
      zone.tickCooldown -= FIXED_STEP_SECONDS
      if (zone.tickCooldown <= 0) {
        if (zone.y >= 0.52) {
          this.damageFortress(2)
        }
        zone.tickCooldown = 1
      }
      if (zone.remainingSeconds > 0) {
        active.push(zone)
      }
    }
    this.sporeZones = active
  }

  private updateThermalWeapon(modifiers: SkillModifiers): void {
    if (!modifiers.thermal.active || this.enemies.length === 0) {
      return
    }
    this.thermalCooldown = Math.max(0, this.thermalCooldown - FIXED_STEP_SECONDS)
    if (this.thermalCooldown === 0) {
      const target = this.selectSpecialTarget(modifiers.thermal.sticky)
      if (target) {
        this.addEffect('thermal-blast', target.x, target.y, modifiers.thermal.radius, 0.45)
        const targets = modifiers.thermal.sticky
          ? [target]
          : [...this.enemies].filter((enemy) => Math.hypot(enemy.x - target.x, enemy.y - target.y) <= modifiers.thermal.radius)
        for (const enemy of targets) {
          this.damageEnemy(enemy, modifiers.thermal.impactDamage, modifiers, 'thermal')
          if (this.enemies.includes(enemy)) {
            this.applyBurn(enemy, modifiers.thermal.sticky ? 2 : 1, modifiers)
            if (modifiers.thermal.armorMelt) {
              enemy.armorMelt = Math.min(0.5, enemy.armorMelt + 0.12)
            }
          }
        }
        if (modifiers.thermal.pool) {
          this.createSlagZone(target.x, target.y, modifiers.thermal.radius, modifiers, 4)
        }
      }
      this.thermalCooldown = modifiers.thermal.interval
    }
    this.thermalUltimateCooldown = Math.max(0, this.thermalUltimateCooldown - FIXED_STEP_SECONDS)
    if (this.thermalUltimateCooldown === 0 && (modifiers.thermal.furnaceTide || modifiers.thermal.meltdown)) {
      if (modifiers.thermal.furnaceTide) {
        for (const offset of [-0.18, 0, 0.18]) {
          this.createSlagZone(Math.min(0.9, Math.max(0.1, this.aim.x + offset)), this.aim.y, 0.18, modifiers, 5)
        }
        this.addEffect('thermal-blast', this.aim.x, this.aim.y, 0.38, 0.8)
      }
      if (modifiers.thermal.meltdown) {
        const target = this.selectSpecialTarget(true)
        if (target) {
          this.damageEnemy(target, 42 + target.burnStacks * 6, modifiers, 'thermal')
          this.addEffect('thermal-blast', target.x, target.y, 0.24, 0.8)
        }
      }
      this.thermalUltimateCooldown = 5
    }
  }

  private applyBurn(enemy: EnemyState, stacks: number, modifiers: SkillModifiers): void {
    if (modifiers.synergies['thermal-shock'] && enemy.coldStacks >= 2) {
      enemy.coldStacks = 0
      enemy.frozenSeconds = 0
      this.synergyTriggers['thermal-shock'] += 1
      this.addEffect('thermal-shock', enemy.x, enemy.y, 0.15, 0.5)
      for (const nearby of [...this.enemies]) {
        if (Math.hypot(nearby.x - enemy.x, nearby.y - enemy.y) <= 0.15) {
          this.damageEnemy(nearby, 12, modifiers, 'thermal')
        }
      }
    }
    if (!this.enemies.includes(enemy)) {
      return
    }
    const wasMaxed = enemy.burnStacks >= modifiers.thermal.maxBurnStacks
    enemy.burnStacks = Math.min(modifiers.thermal.maxBurnStacks, enemy.burnStacks + stacks)
    enemy.burnSeconds = 5
    if (modifiers.thermal.runaway && (wasMaxed || enemy.burnStacks === modifiers.thermal.maxBurnStacks)) {
      const origin = { id: enemy.id, x: enemy.x, y: enemy.y }
      this.addEffect('thermal-blast', origin.x, origin.y, 0.13, 0.35)
      this.damageEnemy(enemy, 18, modifiers, 'thermal')
      for (const nearby of [...this.enemies]) {
        if (nearby.id !== origin.id && Math.hypot(nearby.x - origin.x, nearby.y - origin.y) <= 0.13) {
          this.damageEnemy(nearby, 8, modifiers, 'thermal')
          if (!this.enemies.includes(nearby)) continue
          nearby.burnStacks = Math.min(modifiers.thermal.maxBurnStacks, nearby.burnStacks + 1)
          nearby.burnSeconds = 4
        }
      }
    }
  }

  private createSlagZone(x: number, y: number, radius: number, modifiers: SkillModifiers, duration: number): void {
    if (this.mistZones.length + this.sporeZones.length + this.slagZones.length >= this.options.limits.zones) {
      return
    }
    this.slagZones.push({
      id: this.nextEntityId++, x, y, radius, remainingSeconds: duration, tickCooldown: 0,
      damage: modifiers.thermal.burnDamage,
    })
  }

  private updateSlagZones(modifiers: SkillModifiers): void {
    const active: SlagZoneState[] = []
    for (const zone of this.slagZones) {
      zone.remainingSeconds -= FIXED_STEP_SECONDS
      zone.tickCooldown -= FIXED_STEP_SECONDS
      if (zone.tickCooldown <= 0) {
        const connected = modifiers.thermal.poolConnect && this.slagZones.some((other) => other.id !== zone.id && Math.hypot(other.x - zone.x, other.y - zone.y) <= other.radius + zone.radius)
        for (const enemy of [...this.enemies]) {
          if (Math.hypot(enemy.x - zone.x, enemy.y - zone.y) <= zone.radius) {
            this.damageEnemy(enemy, zone.damage * (connected ? 1.5 : 1), modifiers, 'thermal')
            if (this.enemies.includes(enemy)) {
              this.applyBurn(enemy, modifiers.thermal.emberSpread ? 2 : 1, modifiers)
            }
          }
        }
        zone.tickCooldown = 0.6
      }
      if (zone.remainingSeconds > 0) {
        active.push(zone)
      }
    }
    this.slagZones = active
  }

  private updateArcWeapon(modifiers: SkillModifiers): void {
    if (!modifiers.arc.active || this.enemies.length === 0) {
      return
    }
    this.arcCooldown = Math.max(0, this.arcCooldown - FIXED_STEP_SECONDS)
    if (this.arcCooldown === 0) {
      const target = modifiers.arc.thunderCore ? this.selectSpecialTarget(true) : this.selectSpecialTarget(false)
      if (target) {
        this.fireArcChain(target, modifiers)
      }
      this.arcCooldown = Math.max(0.2, modifiers.arc.interval - this.arcFeedbackRefund)
      this.arcFeedbackRefund = 0
    }
    this.arcUltimateCooldown = Math.max(0, this.arcUltimateCooldown - FIXED_STEP_SECONDS)
    if (this.arcUltimateCooldown === 0 && (modifiers.arc.thunderNet || modifiers.arc.thunderCore)) {
      if (modifiers.arc.thunderNet) {
        this.addEffect('thunder-net', 0.5, 0.42, 0.48, 0.8)
        for (const enemy of [...this.enemies].slice(0, 12)) {
          this.damageEnemy(enemy, modifiers.arc.damage * 0.8, modifiers, 'arc')
        }
      }
      if (modifiers.arc.thunderCore) {
        const target = this.selectSpecialTarget(true)
        if (target) {
          this.damageEnemy(target, modifiers.arc.damage * 2.4, modifiers, 'arc')
          this.addEffect('arc-pulse', target.x, target.y, 0.18, 0.55)
        }
      }
      this.arcUltimateCooldown = 5
    }
  }

  private fireArcChain(first: EnemyState, modifiers: SkillModifiers): void {
    const visited = new Set<number>()
    let target: EnemyState | undefined = first
    let damage = modifiers.arc.damage
    let jumps = modifiers.arc.jumps + (modifiers.synergies['drone-grid'] ? 1 : 0)
    let carriedEmbers = first.burnStacks > 0
    if (modifiers.synergies['drone-grid']) {
      this.synergyTriggers['drone-grid'] += 1
      this.addEffect('drone-grid', first.x, first.y, modifiers.arc.jumpRange, 0.35)
    }
    while (target && jumps > 0) {
      visited.add(target.id)
      const origin: { x: number; y: number } = { x: target.x, y: target.y }
      if (carriedEmbers && modifiers.synergies['plasma-embers']) {
        this.applyBurn(target, 1, modifiers)
      }
      const killed = this.damageEnemy(target, damage, modifiers, 'arc')
      this.addEffect('arc-chain', origin.x, origin.y, 0.055, 0.28)
      if (!killed && modifiers.arc.overload && this.enemies.includes(target)) {
        target.arcCharges += 1
        if (target.arcCharges >= 3) {
          target.arcCharges = 0
          this.addEffect('arc-pulse', target.x, target.y, 0.12, 0.45)
          if (modifiers.arc.groundPulse) {
            for (const nearby of [...this.enemies]) {
              if (Math.hypot(nearby.x - target.x, nearby.y - target.y) <= 0.12) {
                this.damageEnemy(nearby, modifiers.arc.damage * 0.55, modifiers, 'arc')
              }
            }
          }
          if (modifiers.arc.feedback) {
            this.arcFeedbackRefund += 0.35
          }
        }
      }
      if (killed && modifiers.arc.recursive) {
        jumps += 1
      }
      const next: EnemyState | undefined = this.enemies
        .filter((enemy) => enemy.targetable && !visited.has(enemy.id))
        .filter((enemy) => Math.hypot(enemy.x - origin.x, enemy.y - origin.y) <= modifiers.arc.jumpRange)
        .sort((a, b) => Math.hypot(a.x - origin.x, a.y - origin.y) - Math.hypot(b.x - origin.x, b.y - origin.y) || a.id - b.id)[0]
      if (next && carriedEmbers && modifiers.synergies['plasma-embers']) {
        this.synergyTriggers['plasma-embers'] += 1
      }
      carriedEmbers ||= (target?.burnStacks ?? 0) > 0
      target = next
      damage *= 0.85
      jumps -= 1
    }
  }

  private updateEngineering(modifiers: SkillModifiers): void {
    if (!modifiers.engineering.active) {
      return
    }
    if (modifiers.engineering.emergency && !this.engineeringEmergencyUsed && this.fortressHealth / this.fortressMaxHealth <= 0.35) {
      this.fortressHealth = Math.min(this.fortressMaxHealth, this.fortressHealth + 24)
      this.engineeringEmergencyUsed = true
      this.addEffect('fortress-shield', TURRET_POSITION.x, FORTRESS_Y, 0.22, 0.8)
    }
    this.engineeringCooldown = Math.max(0, this.engineeringCooldown - FIXED_STEP_SECONDS)
    if (this.engineeringCooldown === 0) {
      this.droneActionCount += 1
      if (this.fortressHealth < this.fortressMaxHealth) {
        this.fortressHealth = Math.min(this.fortressMaxHealth, this.fortressHealth + modifiers.engineering.repair)
      } else if (modifiers.engineering.overheal) {
        this.fortressShield = Math.min(60, this.fortressShield + modifiers.engineering.repair)
        this.addEffect('fortress-shield', TURRET_POSITION.x, FORTRESS_Y, 0.18, 0.45)
      }
      const target = modifiers.engineering.coordinatedAim ? this.selectSpecialTarget(true) : this.selectSpecialTarget(false)
      if (target) {
        const restartFirepower = modifiers.engineering.fortressRestart ? 1 + this.fortressShield / 120 : 1
        const damage = modifiers.engineering.damage * restartFirepower * (modifiers.engineering.miniDrone && this.droneActionCount % 3 === 0 ? 2 : 1)
        this.damageEnemy(target, damage, modifiers, 'kinetic')
        this.addEffect('drone-shot', target.x, target.y, 0.05, 0.3)
        if (modifiers.engineering.replicate) {
          this.replicateInstalledSkill(target, modifiers)
        }
        if (modifiers.synergies['auto-reload']) {
          this.synergyTriggers['auto-reload'] += 1
          const reloadTarget = this.selectSpecialTarget(false)
          if (reloadTarget) {
            this.createProjectile(reloadTarget, modifiers)
            this.addEffect('auto-reload', TURRET_POSITION.x, TURRET_POSITION.y, 0.08, 0.35)
          }
        }
      }
      if (modifiers.engineering.decoy) {
        for (const enemy of this.enemies.filter((candidate) => candidate.y > 0.55).slice(0, 3)) {
          enemy.y = Math.max(0, enemy.y - 0.025)
        }
      }
      this.engineeringCooldown = modifiers.engineering.interval
    }
    this.engineeringUltimateCooldown = Math.max(0, this.engineeringUltimateCooldown - FIXED_STEP_SECONDS)
    if (this.engineeringUltimateCooldown === 0 && (modifiers.engineering.swarm || modifiers.engineering.fortressRestart)) {
      if (modifiers.engineering.swarm) {
        this.addEffect('drone-swarm', this.aim.x, this.aim.y, 0.3, 0.8)
        for (const enemy of [...this.enemies].sort((a, b) => b.y - a.y).slice(0, 6)) {
          this.damageEnemy(enemy, modifiers.engineering.damage * 1.3, modifiers, 'kinetic')
        }
      }
      if (modifiers.engineering.fortressRestart) {
        this.fortressShield = Math.max(this.fortressShield, 30)
        this.addEffect('fortress-shield', TURRET_POSITION.x, FORTRESS_Y, 0.26, 1)
      }
      this.engineeringUltimateCooldown = 5
    }
  }

  private replicateInstalledSkill(target: EnemyState, modifiers: SkillModifiers): void {
    if (modifiers.arc.active && this.enemies.includes(target)) {
      this.damageEnemy(target, modifiers.arc.damage * 0.35, modifiers, 'arc')
      this.addEffect('arc-chain', target.x, target.y, 0.045, 0.25)
    } else if (modifiers.thermal.active && this.enemies.includes(target)) {
      this.applyBurn(target, 1, modifiers)
    } else if (modifiers.cryo.active && this.enemies.includes(target)) {
      this.applyCold(target, 1, modifiers)
    }
  }

  private selectSpecialTarget(highHealth: boolean): EnemyState | undefined {
    const targetable = this.enemies.filter((enemy) => enemy.targetable)
    if (highHealth) {
      return targetable.sort((a, b) => b.health - a.health || ENEMY_DEFINITIONS[b.kind].threatPriority - ENEMY_DEFINITIONS[a.kind].threatPriority || a.id - b.id)[0]
    }
    return targetable.sort((a, b) => {
      const aDistance = Math.hypot(a.x - this.aim.x, a.y - this.aim.y)
      const bDistance = Math.hypot(b.x - this.aim.x, b.y - this.aim.y)
      return aDistance - bDistance || a.id - b.id
    })[0]
  }

  private updateKineticUltimate(modifiers: SkillModifiers): void {
    if ((!modifiers.kinetic.railUltimate && !modifiers.kinetic.impactUltimate) || this.enemies.length === 0) {
      return
    }
    this.kineticUltimateCooldown = Math.max(0, this.kineticUltimateCooldown - FIXED_STEP_SECONDS)
    if (this.kineticUltimateCooldown > 0) {
      return
    }
    this.addEffect('kinetic-barrage', this.aim.x, this.aim.y, 0.28, 0.65)
    if (modifiers.kinetic.railUltimate) {
      const targets = [...this.enemies]
        .filter((enemy) => enemy.targetable)
        .sort((first, second) => Math.abs(first.x - this.aim.x) - Math.abs(second.x - this.aim.x) || first.id - second.id)
      for (let index = 0; index < Math.min(5, targets.length); index += 1) {
        this.createProjectile(targets[index]!, modifiers, true)
      }
    }
    if (modifiers.kinetic.impactUltimate) {
      for (const enemy of [...this.enemies]) {
        if (Math.abs(enemy.x - this.aim.x) <= 0.34) {
          enemy.y = Math.max(0, enemy.y - 0.08)
          this.damageEnemy(enemy, 22, modifiers, 'collision')
          this.addEffect('shockwave', enemy.x, enemy.y, 0.1, 0.35)
        }
      }
    }
    this.kineticUltimateCooldown = 5
  }

  private damageEnemy(target: EnemyState, rawDamage: number, modifiers: SkillModifiers, type: DamageType): boolean {
    if (!this.enemies.includes(target)) {
      return false
    }
    let damage = Math.max(0, rawDamage)
    if (target.elite === 'resonant') {
      if (target.resonanceType === type) {
        target.resonanceHits += 1
      } else {
        target.resonanceType = type
        target.resonanceHits = 1
      }
      if (target.resonanceHits >= 3) {
        target.resonanceSeconds = 3
      }
      if (target.resonanceSeconds > 0 && target.resonanceType === type) {
        damage *= 0.45
      }
    }
    if (target.shield > 0) {
      const absorbed = Math.min(target.shield, damage)
      target.shield -= absorbed
      damage -= absorbed
    }
    if (this.isArmorActive(target)) {
      damage *= 1 - Math.max(0, ENEMY_DEFINITIONS[target.kind].armor - target.armorMelt)
    }
    const wasFrozen = target.frozenSeconds > 0
    const wasBurning = target.burnStacks > 0
    target.health = Math.max(0, target.health - damage)
    if (target.health > 0) {
      return false
    }
    const origin = { x: target.x, y: target.y }
    const kind = target.kind
    const elite = target.elite
    const grantsExperience = target.grantsExperience
    const definition = ENEMY_DEFINITIONS[kind]
    this.removeEnemy(target)
    if (grantsExperience) {
      this.experience += Math.round(definition.experience * modifiers.utility.experienceMultiplier)
      this.kills += 1
    }
    if (kind === 'bloomer') {
      for (let index = 0; index < 3; index += 1) {
        this.spawnEnemy(
          { atSeconds: 0, kind: 'runner', lane: index + 1, healthScale: 0.36, scale: 0.62, grantsExperience: false },
          { x: Math.min(0.92, Math.max(0.08, origin.x + (index - 1) * 0.045)), y: origin.y },
        )
      }
    }
    if (elite === 'spore' && this.mistZones.length + this.sporeZones.length + this.slagZones.length < this.options.limits.zones) {
      this.sporeZones.push({
        id: this.nextEntityId++, x: origin.x, y: origin.y, radius: 0.1,
        remainingSeconds: 5, tickCooldown: 0,
      })
    }
    if (wasBurning && modifiers.thermal.emberSpread) {
      this.createSlagZone(origin.x, origin.y, 0.08, modifiers, 3)
    }
    if (wasFrozen && modifiers.cryo.spreadOnDeath) {
      for (const enemy of this.enemies) {
        if (Math.hypot(enemy.x - origin.x, enemy.y - origin.y) <= 0.14) {
          this.applyCold(enemy, 2, modifiers)
        }
      }
    }
    return true
  }

  private isArmorActive(enemy: EnemyState): boolean {
    if (enemy.kind === 'shellback') {
      return enemy.armorBrokenSeconds <= 0
    }
    if (enemy.kind === 'fog-carrier') {
      return enemy.bossPhase === 1 && !enemy.bossArmorBroken
    }
    return ENEMY_DEFINITIONS[enemy.kind].armor > 0
  }

  private removeEnemy(enemy: EnemyState): void {
    const index = this.enemies.indexOf(enemy)
    if (index >= 0) {
      this.enemies.splice(index, 1)
      this.enemyPool.release(enemy)
    }
  }

  private damageFortress(damage: number): void {
    let remainingDamage = Math.max(0, damage)
    const absorbed = Math.min(this.fortressShield, remainingDamage)
    this.fortressShield -= absorbed
    remainingDamage -= absorbed
    if (this.options.lethalGuard && !this.lethalGuardUsed && remainingDamage >= this.fortressHealth) {
      this.lethalGuardUsed = true
      this.fortressHealth = 1
      return
    }
    this.fortressHealth = Math.max(0, this.fortressHealth - remainingDamage)
    if (this.fortressHealth === 0) {
      this.phase = 'defeat'
      this.releaseAllProjectiles()
    }
  }

  private revive(): void {
    if (this.phase !== 'defeat' || this.reviveUsed) return
    this.reviveUsed = true
    this.fortressHealth = Math.max(1, Math.ceil(this.fortressMaxHealth * 0.35))
    this.fortressShield = 0
    this.accumulatorMs = 0
    this.phase = 'running'
  }

  private openUpgradeIfReady(): void {
    if (!this.options.upgradesEnabled || this.experience < this.nextUpgradeExperience) {
      return
    }
    const draft = this.skillSystem.openDraft()
    if (draft.length === 0) {
      this.nextUpgradeExperience = Number.MAX_SAFE_INTEGER
      return
    }
    this.phase = 'upgrade'
    this.accumulatorMs = 0
  }

  private selectUpgrade(index: 0 | 1 | 2): void {
    const definition = this.skillSystem.selectDraftCard(index)
    this.applyUtilityEffect(definition)
    this.nextUpgradeExperience += this.options.upgradeExperienceStep
    this.phase = 'running'
    this.accumulatorMs = 0
    if (this.spawnIndex === this.options.wave.length && this.enemies.length === 0) {
      this.checkVictory()
    } else {
      this.openUpgradeIfReady()
    }
  }

  private applyUtilityEffect(definition: DraftDefinition): void {
    if (definition.kind === 'utility' && definition.effectId === 'reinforced-armor') {
      this.fortressMaxHealth += 15
      this.fortressHealth = Math.min(this.fortressMaxHealth, this.fortressHealth + 15)
    }
  }

  private updateTransientEffects(): void {
    const active: EffectState[] = []
    for (const effect of this.effects) {
      effect.remainingSeconds -= FIXED_STEP_SECONDS
      if (effect.remainingSeconds > 0) {
        active.push(effect)
      } else {
        this.effectPool.release(effect)
      }
    }
    this.effects = active
  }

  private applyWaveRepairIfNeeded(): void {
    const current = this.getCurrentWave().number
    if (current <= this.lastWaveNumber) return
    this.lastWaveNumber = current
    if (this.options.waveRepair > 0) {
      this.fortressHealth = Math.min(this.fortressMaxHealth, this.fortressHealth + this.options.waveRepair)
    }
  }

  private addEffect(kind: EffectKind, x: number, y: number, radius: number, duration: number): void {
    if (this.effects.length >= this.options.limits.effects) {
      const recycled = this.effects.shift()
      if (recycled) {
        this.effectPool.release(recycled)
      }
    }
    const effect = this.effectPool.acquire(createEffectShell)
    Object.assign(effect, { id: this.nextEntityId++, kind, x, y, radius, remainingSeconds: duration })
    this.effects.push(effect)
  }

  private releaseAllProjectiles(): void {
    for (const projectile of this.projectiles) {
      this.projectilePool.release(projectile)
    }
    this.projectiles = []
  }

  private checkVictory(): void {
    if (this.spawnIndex === this.options.wave.length && this.enemies.length === 0) {
      this.phase = 'victory'
      this.releaseAllProjectiles()
    }
  }

  private getCurrentWave(): WaveDefinition {
    const elapsed = this.tick * FIXED_STEP_SECONDS
    return [...this.options.waves]
      .reverse()
      .find((definition) => definition.startSeconds <= elapsed)
      ?? this.options.waves[0]!
  }
}
