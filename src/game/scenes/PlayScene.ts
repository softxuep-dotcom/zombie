import * as Phaser from 'phaser'
import { ASSET_KEYS, ENEMY_ASSET_KEYS } from '../assets/manifest'
import { InputMapper } from '../input/InputMapper'
import { calculateLayout, readSafeAreaInsets, type LayoutSnapshot } from '../layout/LayoutService'
import { CombatSimulation } from '../simulation/CombatSimulation'
import type { CombatSnapshot, EffectKind, EnemySnapshot } from '../simulation/CombatTypes'
import type { SaveService } from '../../save/SaveService'
import { createWorkshopCombatOptions } from '../../save/workshopDefinitions'
import type { PlatformAdapter } from '../../platform/PlatformAdapter'

const COMBAT_SEED = 99
let nextRunId = 1

type FxParticle = {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  size: number
  color: number
  shape: 'spark' | 'shard' | 'smoke'
}

type EnemyViewState = { x: number; y: number; health: number }

export class PlayScene extends Phaser.Scene {
  private worldGraphics!: Phaser.GameObjects.Graphics
  private atmosphereGraphics!: Phaser.GameObjects.Graphics
  private effectGraphics!: Phaser.GameObjects.Graphics
  private shadowGraphics!: Phaser.GameObjects.Graphics
  private projectileGraphics!: Phaser.GameObjects.Graphics
  private entityGraphics!: Phaser.GameObjects.Graphics
  private impactGraphics!: Phaser.GameObjects.Graphics
  private aimGraphics!: Phaser.GameObjects.Graphics
  private turret!: Phaser.GameObjects.Image
  private mechanic!: Phaser.GameObjects.Image
  private enemySprites = new Map<number, Phaser.GameObjects.Image>()
  private inputMapper = new InputMapper()
  private simulation!: CombatSimulation
  private saveService!: SaveService
  private platformAdapter!: PlatformAdapter
  private runId = ''
  private snapshot!: CombatSnapshot
  private layout?: LayoutSnapshot
  private resizePauseFrames = 0
  private lastHudSignature = ''
  private overlayOpen = false
  private advertisementActive = false
  private tutorialActive = false
  private dragStart?: { x: number; y: number }
  private previousEnemyState = new Map<number, EnemyViewState>()
  private hitFlashUntil = new Map<number, number>()
  private projectileTrails = new Map<number, { x: number; y: number }>()
  private seenEffectIds = new Set<number>()
  private particles: FxParticle[] = []
  private recoil = 0
  private lastKills = 0

  constructor() {
    super('PlayScene')
  }

  init(): void {
    this.layout = undefined
    this.resizePauseFrames = 0
    this.lastHudSignature = ''
    this.overlayOpen = false
    this.advertisementActive = false
    this.tutorialActive = false
    this.dragStart = undefined
    this.enemySprites = new Map()
    this.previousEnemyState = new Map()
    this.hitFlashUntil = new Map()
    this.projectileTrails = new Map()
    this.seenEffectIds = new Set()
    this.particles = []
    this.recoil = 0
    this.lastKills = 0
    this.inputMapper = new InputMapper()
    this.saveService = this.registry.get('saveService') as SaveService
    this.platformAdapter = this.registry.get('platformAdapter') as PlatformAdapter
    this.startCombat()
    this.snapshot = this.simulation.getSnapshot()
  }

  create(): void {
    this.worldGraphics = this.add.graphics().setDepth(0)
    this.atmosphereGraphics = this.add.graphics().setDepth(5)
    this.effectGraphics = this.add.graphics().setDepth(8)
    this.shadowGraphics = this.add.graphics().setDepth(9)
    this.projectileGraphics = this.add.graphics().setDepth(12)
    this.entityGraphics = this.add.graphics().setDepth(14)
    this.turret = this.add.image(0, 0, ASSET_KEYS.turret).setDepth(15)
    this.mechanic = this.add.image(0, 0, ASSET_KEYS.mechanic).setDepth(13)
    this.impactGraphics = this.add.graphics().setDepth(18).setBlendMode(Phaser.BlendModes.ADD)
    this.aimGraphics = this.add.graphics().setDepth(20)

    this.input.on(Phaser.Input.Events.POINTER_DOWN, this.handlePointerStart, this)
    this.input.on(Phaser.Input.Events.POINTER_MOVE, this.handlePointerMove, this)
    this.input.on(Phaser.Input.Events.POINTER_UP, this.handlePointerEnd, this)
    this.game.events.on('action:back', this.backToMenu, this)
    this.game.events.on('action:restart', this.restartCombat, this)
    this.game.events.on('action:select-upgrade', this.selectUpgrade, this)
    this.game.events.on('action:reroll-upgrade', this.rerollUpgrade, this)
    this.game.events.on('action:revive', this.reviveCombat, this)
    this.game.events.on('action:overlay', this.setOverlayOpen, this)
    this.game.events.on('action:ad', this.setAdvertisementActive, this)
    this.game.events.on('action:tutorial', this.setTutorialActive, this)
    this.scale.on(Phaser.Scale.Events.RESIZE, this.renderLayout, this)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.shutdown, this)

    this.game.events.emit('ui:mode', 'play')
    this.renderLayout()
    this.renderSnapshot(this.snapshot)
  }

  update(_time: number, delta: number): void {
    if (this.resizePauseFrames > 0 || this.overlayOpen || this.tutorialActive || this.advertisementActive) {
      this.resizePauseFrames -= 1
      return
    }

    this.snapshot = this.simulation.advance(delta)
    this.renderSnapshot(this.snapshot, Math.min(delta / 1000, 0.05))
  }

  private handlePointerStart(pointer: Phaser.Input.Pointer): void {
    if (!this.layout || this.snapshot.phase !== 'running' || this.overlayOpen || this.advertisementActive) {
      return
    }

    this.dragStart = { x: pointer.x, y: pointer.y }

    const action = this.inputMapper.aimStart(pointer, this.layout.battlefield)
    this.dispatchAim(action, pointer)
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.layout || this.snapshot.phase !== 'running' || this.overlayOpen || this.advertisementActive) {
      return
    }

    const action = this.inputMapper.aimMove(pointer, this.layout.battlefield)
    this.dispatchAim(action, pointer)
  }

  private handlePointerEnd(pointer: Phaser.Input.Pointer): void {
    if (!this.layout || this.snapshot.phase !== 'running' || this.overlayOpen || this.advertisementActive) {
      this.inputMapper.reset()
      return
    }

    const action = this.inputMapper.aimEnd(pointer, this.layout.battlefield)
    this.dispatchAim(action, pointer)
    if (this.tutorialActive && this.dragStart && Phaser.Math.Distance.Between(this.dragStart.x, this.dragStart.y, pointer.x, pointer.y) >= 36) {
      this.tutorialActive = false
      this.game.events.emit('ui:tutorial-complete')
    }
    this.dragStart = undefined
  }

  private dispatchAim(
    action: ReturnType<InputMapper['aimStart']>,
    pointer: Phaser.Input.Pointer,
  ): void {
    if (!action) {
      return
    }

    this.simulation.dispatch(action)
    this.snapshot = this.simulation.getSnapshot()
    this.game.events.emit('ui:pointer', { x: pointer.worldX, y: pointer.worldY })
    this.renderSnapshot(this.snapshot)
  }

  private restartCombat(): void {
    for (const sprite of this.enemySprites.values()) {
      sprite.destroy()
    }
    this.enemySprites.clear()
    this.previousEnemyState.clear()
    this.hitFlashUntil.clear()
    this.projectileTrails.clear()
    this.seenEffectIds.clear()
    this.particles = []
    this.recoil = 0
    this.lastKills = 0
    this.inputMapper.reset()
    this.startCombat()
    this.lastHudSignature = ''
    this.renderSnapshot(this.snapshot)
  }

  private startCombat(): void {
    this.runId = `session-${nextRunId++}`
    const adFlowPlaytest =
      import.meta.env.DEV && new URLSearchParams(window.location.search).get('pokiTest') === 'defeat'
    this.simulation = new CombatSimulation({
      seed: COMBAT_SEED,
      ...createWorkshopCombatOptions(this.saveService.getSnapshot()),
      ...(adFlowPlaytest
        ? {
            wave: [
              { atSeconds: 0, kind: 'runner' as const, lane: 2 },
              { atSeconds: 10, kind: 'runner' as const, lane: 2 },
            ],
            fortressHealth: 1,
            turretDamage: 0,
            upgradesEnabled: false,
          }
        : {}),
    })
    this.snapshot = this.simulation.getSnapshot()
  }

  private backToMenu(): void {
    this.scene.start('MenuScene')
  }

  private renderLayout(): void {
    const layout = calculateLayout(this.scale.gameSize.width, this.scale.gameSize.height, readSafeAreaInsets())
    this.layout = layout
    this.resizePauseFrames = 1
    this.cameras.main.setViewport(0, 0, layout.viewport.width, layout.viewport.height).setScroll(0, 0).setZoom(1)
    this.drawWorld(layout)
    this.game.events.emit('ui:layout', layout)

    if (this.snapshot) {
      this.renderSnapshot(this.snapshot)
    }
  }

  private renderSnapshot(snapshot: CombatSnapshot, deltaSeconds = 0): void {
    if (!this.layout) {
      return
    }

    const scale = Math.max(0.58, this.layout.referenceScale)
    const turretPosition = this.toWorld(snapshot.turret.x, snapshot.turret.y)
    const aimPosition = this.toWorld(snapshot.aim.x, snapshot.aim.y)
    this.captureCombatFeedback(snapshot)
    this.updateParticles(deltaSeconds)
    this.recoil *= Math.exp(-deltaSeconds * 13)

    const aimDistance = Math.max(1, Phaser.Math.Distance.Between(turretPosition.x, turretPosition.y, aimPosition.x, aimPosition.y))
    const aimDx = (aimPosition.x - turretPosition.x) / aimDistance
    const aimDy = (aimPosition.y - turretPosition.y) / aimDistance
    const recoilOffset = this.recoil * 9 * scale
    const turretRotation = Math.atan2(aimPosition.y - turretPosition.y, aimPosition.x - turretPosition.x) + Math.PI / 2
    this.turret
      .setPosition(turretPosition.x - aimDx * recoilOffset, turretPosition.y - aimDy * recoilOffset)
      .setDisplaySize(132 * scale * (1 + this.recoil * 0.025), 132 * scale * (1 - this.recoil * 0.035))
      .setRotation(turretRotation)

    const mechanicBob = Math.sin(snapshot.elapsedSeconds * 5.2) * 1.2 * scale
    this.mechanic
      .setPosition(turretPosition.x + 63 * scale, turretPosition.y + 10 * scale + mechanicBob)
      .setDisplaySize(54 * scale, 76 * scale)
      .setAlpha(snapshot.phase === 'defeat' ? 0.55 : 0.94)

    if (snapshot.phase === 'defeat') {
      this.turret.setTint(0xff7a68)
    } else if (snapshot.phase === 'victory') {
      this.turret.setTint(0xddff68)
    } else {
      this.turret.clearTint()
    }

    this.syncEnemyViews(snapshot.enemies, scale)
    this.drawEffects(snapshot)
    this.drawProjectiles(snapshot, scale)
    this.drawEntityIndicators(snapshot.enemies, scale)
    this.drawImpactLayer(snapshot, scale)
    this.drawAim(snapshot, scale)
    this.emitCombatHud(snapshot)
  }

  private syncEnemyViews(enemies: readonly EnemySnapshot[], scale: number): void {
    const activeIds = new Set(enemies.map((enemy) => enemy.id))
    for (const [id, sprite] of this.enemySprites) {
      if (!activeIds.has(id)) {
        sprite.destroy()
        this.enemySprites.delete(id)
      }
    }

    for (const enemy of enemies) {
      let sprite = this.enemySprites.get(enemy.id)
      if (!sprite) {
        const assetKey = ENEMY_ASSET_KEYS[enemy.kind]
        sprite = this.add.image(0, 0, assetKey).setDepth(10)
        this.enemySprites.set(enemy.id, sprite)
      }

      const position = this.toWorld(enemy.x, enemy.y)
      const dimensions: Record<EnemySnapshot['kind'], readonly [number, number]> = {
        drifter: [50, 61], runner: [46, 57], spitter: [52, 59], shellback: [62, 62],
        bloomer: [57, 60], burrower: [55, 58], shepherd: [47, 62], maw: [72, 61], 'fog-carrier': [132, 104],
      }
      const [baseWidth, baseHeight] = dimensions[enemy.kind]
      const bob = Math.sin(this.time.now * 0.007 + enemy.id * 1.7) * (enemy.kind === 'runner' ? 2.2 : 1.2) * scale
      const hitFlashing = (this.hitFlashUntil.get(enemy.id) ?? 0) > this.time.now
      sprite.setVisible(true).setAlpha(enemy.targetable ? 1 : 0.24)
        .setPosition(position.x, position.y)
        .setDisplaySize(baseWidth * 1.12 * scale * enemy.scale, baseHeight * 1.12 * scale * enemy.scale)
        .setY(position.y + bob)
        .setRotation(Math.sin(this.time.now * 0.004 + enemy.id) * (enemy.kind === 'runner' ? 0.055 : 0.02))
        .setTintMode(Phaser.TintModes.MULTIPLY)
      if (hitFlashing) {
        sprite.setTint(0xfff4d0).setTintMode(Phaser.TintModes.FILL)
      } else if (enemy.frozen) {
        sprite.setTint(0x9cecff)
      } else if (enemy.burnStacks > 0) {
        sprite.setTint(0xff8b57)
      } else if (enemy.arcCharges > 0) {
        sprite.setTint(0xd1a1ff)
      } else if (enemy.coldStacks > 0) {
        sprite.setTint(0xbdefff)
      } else {
        sprite.clearTint()
      }
    }

    this.drawEntityShadows(enemies, scale)
  }

  private drawEffects(snapshot: CombatSnapshot): void {
    this.effectGraphics.clear()
    for (const effect of snapshot.effects) {
      const position = this.toWorld(effect.x, effect.y)
      const radius = effect.radius * this.layout!.battlefield.width
      const color = this.effectColor(effect.kind)
      const isZone = this.isZoneEffect(effect.kind)
      const isArc = effect.kind === 'arc-chain' || effect.kind === 'arc-pulse' || effect.kind === 'thunder-net' || effect.kind === 'drone-grid'
      const isThermal = effect.kind === 'thermal-blast' || effect.kind === 'slag-pool' || effect.kind === 'thermal-shock'
      const isWarning = effect.kind === 'enemy-warning' || effect.kind === 'boss-fog'
      const pulse = 0.9 + Math.sin((snapshot.elapsedSeconds + effect.id) * 9) * 0.07

      if (isZone) {
        this.effectGraphics.fillStyle(0x02090b, 0.2).fillCircle(position.x, position.y + radius * 0.08, radius * 1.05)
        this.effectGraphics.fillStyle(color, effect.kind === 'boss-fog' ? 0.11 : 0.15).fillCircle(position.x, position.y, radius * pulse)
        for (let ring = 0; ring < 3; ring += 1) {
          const ringRadius = radius * (0.48 + ring * 0.22 + Math.sin(snapshot.elapsedSeconds * (1.4 + ring) + effect.id) * 0.025)
          this.effectGraphics.lineStyle(1.5 + ring * 0.7, color, 0.2 + ring * 0.09)
            .strokeCircle(position.x, position.y, ringRadius)
        }
      } else {
        this.effectGraphics.fillStyle(color, 0.1).fillCircle(position.x, position.y, radius * 1.18 * pulse)
        this.effectGraphics.fillStyle(color, 0.22).fillCircle(position.x, position.y, radius * 0.62 * pulse)
        this.effectGraphics.lineStyle(isWarning ? 4 : 3, color, isWarning ? 0.95 : 0.7)
          .strokeCircle(position.x, position.y, radius * pulse)
        this.effectGraphics.lineStyle(1.5, 0xffffff, 0.32).strokeCircle(position.x, position.y, radius * 0.68)
      }

      if (this.isCryoEffect(effect.kind)) {
        for (let shard = 0; shard < 12; shard += 1) {
          const angle = (Math.PI * 2 * shard) / 12 + effect.id * 0.73
          const inner = radius * (0.2 + (shard % 3) * 0.06)
          const outer = radius * (0.72 + (shard % 4) * 0.1)
          const tipX = position.x + Math.cos(angle) * outer
          const tipY = position.y + Math.sin(angle) * outer
          const sideAngle = angle + Math.PI / 2
          const halfWidth = Math.max(2, radius * 0.035)
          this.effectGraphics.fillStyle(shard % 3 === 0 ? 0xffffff : color, 0.5 + (shard % 2) * 0.25)
            .fillPoints([
              new Phaser.Math.Vector2(position.x + Math.cos(angle) * inner, position.y + Math.sin(angle) * inner),
              new Phaser.Math.Vector2(tipX + Math.cos(sideAngle) * halfWidth, tipY + Math.sin(sideAngle) * halfWidth),
              new Phaser.Math.Vector2(tipX - Math.cos(sideAngle) * halfWidth, tipY - Math.sin(sideAngle) * halfWidth),
            ], true)
        }
      } else if (isArc) {
        const targets = snapshot.enemies
          .map((enemy) => this.toWorld(enemy.x, enemy.y))
          .filter((target) => Phaser.Math.Distance.Between(target.x, target.y, position.x, position.y) <= radius * 1.3)
          .slice(0, 5)
        let from = position
        for (const [index, target] of targets.entries()) {
          this.drawEnergyBolt(from.x, from.y, target.x, target.y, color, effect.id + index + snapshot.tick)
          from = target
        }
        if (targets.length === 0) {
          for (let bolt = 0; bolt < 4; bolt += 1) {
            const angle = (Math.PI * 2 * bolt) / 4 + snapshot.elapsedSeconds
            this.drawEnergyBolt(position.x, position.y, position.x + Math.cos(angle) * radius, position.y + Math.sin(angle) * radius, color, effect.id + bolt)
          }
        }
      } else if (isThermal) {
        for (let flame = 0; flame < 9; flame += 1) {
          const angle = (Math.PI * 2 * flame) / 9 + snapshot.elapsedSeconds * (flame % 2 ? 0.8 : -0.6)
          const distance = radius * (0.18 + (flame % 4) * 0.13)
          const flameRadius = radius * (0.1 + (flame % 3) * 0.035)
          this.effectGraphics.fillStyle(flame % 3 === 0 ? 0xfff0a0 : flame % 2 ? 0xffb13e : 0xff552f, 0.48)
            .fillCircle(position.x + Math.cos(angle) * distance, position.y + Math.sin(angle) * distance, flameRadius)
        }
      } else if (isWarning) {
        for (let mark = 0; mark < 12; mark += 1) {
          const angle = (Math.PI * 2 * mark) / 12
          this.effectGraphics.lineStyle(5, color, mark % 2 ? 0.25 : 0.9).lineBetween(
            position.x + Math.cos(angle) * radius * 0.82, position.y + Math.sin(angle) * radius * 0.82,
            position.x + Math.cos(angle) * radius * 1.08, position.y + Math.sin(angle) * radius * 1.08,
          )
        }
      }
    }

  }

  private captureCombatFeedback(snapshot: CombatSnapshot): void {
    const currentIds = new Set<number>()
    let strongImpact = false

    for (const enemy of snapshot.enemies) {
      currentIds.add(enemy.id)
      const previous = this.previousEnemyState.get(enemy.id)
      if (previous && enemy.health < previous.health) {
        const position = this.toWorld(enemy.x, enemy.y)
        const damageRatio = Math.min(1, (previous.health - enemy.health) / Math.max(1, enemy.maxHealth))
        this.hitFlashUntil.set(enemy.id, this.time.now + 65 + damageRatio * 80)
        this.spawnBurst(position.x, position.y, enemy.frozen ? 0xa7efff : 0xffc56a, 3 + Math.ceil(damageRatio * 6), 86, 'spark')
      }
      this.previousEnemyState.set(enemy.id, { x: enemy.x, y: enemy.y, health: enemy.health })
    }

    for (const [id, previous] of [...this.previousEnemyState]) {
      if (currentIds.has(id)) continue
      const position = this.toWorld(previous.x, previous.y)
      this.spawnBurst(position.x, position.y, 0xffb65d, 11, 150, 'shard')
      this.previousEnemyState.delete(id)
      this.hitFlashUntil.delete(id)
      strongImpact = true
    }

    for (const effect of snapshot.effects) {
      if (this.seenEffectIds.has(effect.id)) continue
      this.seenEffectIds.add(effect.id)
      const position = this.toWorld(effect.x, effect.y)
      const color = this.effectColor(effect.kind)
      const shape = this.isCryoEffect(effect.kind) ? 'shard' : this.isZoneEffect(effect.kind) ? 'smoke' : 'spark'
      this.spawnBurst(position.x, position.y, color, this.isZoneEffect(effect.kind) ? 5 : 9, this.isZoneEffect(effect.kind) ? 44 : 132, shape)
      if (!this.isZoneEffect(effect.kind) && effect.kind !== 'enemy-warning') strongImpact = true
    }

    const activeProjectiles = new Set(snapshot.projectiles.map((projectile) => projectile.id))
    for (const projectile of snapshot.projectiles) {
      if (!this.projectileTrails.has(projectile.id)) this.recoil = Math.max(this.recoil, projectile.kind === 'rivet' ? 1 : 0.68)
    }
    for (const id of [...this.projectileTrails.keys()]) {
      if (!activeProjectiles.has(id)) this.projectileTrails.delete(id)
    }

    if (snapshot.kills > this.lastKills || strongImpact) {
      this.cameras.main.shake(snapshot.kills > this.lastKills ? 90 : 55, snapshot.kills > this.lastKills ? 0.0022 : 0.0012)
    }
    this.lastKills = snapshot.kills
  }

  private spawnBurst(
    x: number,
    y: number,
    color: number,
    count: number,
    speed: number,
    shape: FxParticle['shape'],
  ): void {
    const available = Math.max(0, 160 - this.particles.length)
    const quantity = Math.min(count, available)
    for (let index = 0; index < quantity; index += 1) {
      const seed = (index + 1) * 2.399 + x * 0.013 + y * 0.017 + this.time.now * 0.0007
      const velocity = speed * (0.45 + ((index * 37) % 59) / 100)
      const maxLife = shape === 'smoke' ? 0.72 : 0.28 + ((index * 13) % 20) / 100
      this.particles.push({
        x,
        y,
        vx: Math.cos(seed) * velocity,
        vy: Math.sin(seed) * velocity - (shape === 'smoke' ? 16 : 8),
        life: maxLife,
        maxLife,
        size: (shape === 'shard' ? 5.5 : shape === 'smoke' ? 10 : 3.5) * (0.7 + (index % 3) * 0.2),
        color,
        shape,
      })
    }
  }

  private updateParticles(deltaSeconds: number): void {
    if (deltaSeconds <= 0) return
    for (const particle of this.particles) {
      particle.life -= deltaSeconds
      particle.x += particle.vx * deltaSeconds
      particle.y += particle.vy * deltaSeconds
      particle.vx *= Math.exp(-deltaSeconds * 2.8)
      particle.vy += (particle.shape === 'smoke' ? -8 : 150) * deltaSeconds
    }
    this.particles = this.particles.filter((particle) => particle.life > 0)
  }

  private drawEntityShadows(enemies: readonly EnemySnapshot[], scale: number): void {
    this.shadowGraphics.clear()
    for (const enemy of enemies) {
      const position = this.toWorld(enemy.x, enemy.y)
      const width = (enemy.kind === 'fog-carrier' ? 92 : enemy.kind === 'maw' ? 55 : 38) * scale * enemy.scale
      this.shadowGraphics.fillStyle(0x020709, enemy.targetable ? 0.46 : 0.2)
        .fillEllipse(position.x + 4 * scale, position.y + 23 * scale * enemy.scale, width, 13 * scale * enemy.scale)
      if (enemy.shield > 0) {
        this.shadowGraphics.fillStyle(0x7fffc0, 0.07).fillCircle(position.x, position.y, width * 0.75)
      }
    }

    const turret = this.toWorld(this.snapshot.turret.x, this.snapshot.turret.y)
    this.shadowGraphics.fillStyle(0x020709, 0.6).fillEllipse(turret.x + 7 * scale, turret.y + 42 * scale, 118 * scale, 25 * scale)
  }

  private effectColor(kind: EffectKind): number {
    if (this.isCryoEffect(kind)) return kind === 'ice-shatter' || kind === 'freeze' ? 0xc9f8ff : 0x5eddf5
    if (kind === 'arc-chain' || kind === 'arc-pulse' || kind === 'thunder-net' || kind === 'drone-grid') return 0xc78cff
    if (kind === 'thermal-blast' || kind === 'slag-pool' || kind === 'thermal-shock') return 0xff7545
    if (kind === 'drone-shot' || kind === 'drone-swarm' || kind === 'auto-reload' || kind === 'fortress-shield') return 0x79f2ad
    if (kind === 'spore-zone') return 0xb6dc4b
    if (kind === 'shield-pulse') return 0x9bffc0
    if (kind === 'boss-fog') return 0xa879dc
    if (kind === 'enemy-warning') return 0xff6659
    return 0xffc067
  }

  private isCryoEffect(kind: EffectKind): boolean {
    return kind === 'ice-shatter' || kind === 'freeze' || kind === 'cryo-burst' || kind === 'cryo-mist' || kind === 'zero-corridor'
  }

  private isZoneEffect(kind: EffectKind): boolean {
    return kind === 'cryo-mist' || kind === 'slag-pool' || kind === 'spore-zone' || kind === 'boss-fog'
  }

  private drawProjectiles(snapshot: CombatSnapshot, scale: number): void {
    this.projectileGraphics.clear()
    const turret = this.toWorld(snapshot.turret.x, snapshot.turret.y)
    for (const projectile of snapshot.projectiles) {
      const position = this.toWorld(projectile.x, projectile.y)
      const color = projectile.kind === 'rivet' ? 0xffc06b : 0xddff68
      const size = scale * projectile.scale
      const previous = this.projectileTrails.get(projectile.id) ?? turret
      const trailX = Phaser.Math.Linear(previous.x, position.x, 0.18)
      const trailY = Phaser.Math.Linear(previous.y, position.y, 0.18)
      this.projectileGraphics.lineStyle(13 * size, color, 0.08).lineBetween(trailX, trailY, position.x, position.y)
      this.projectileGraphics.lineStyle(5 * size, color, 0.32).lineBetween(trailX, trailY, position.x, position.y)
      this.projectileGraphics.lineStyle(1.8 * size, projectile.kind === 'rivet' ? 0xfff1bd : 0xf6ffbd, 0.96)
        .lineBetween(Phaser.Math.Linear(previous.x, position.x, 0.48), Phaser.Math.Linear(previous.y, position.y, 0.48), position.x, position.y)
      this.projectileGraphics.fillStyle(color, 0.2).fillCircle(position.x, position.y, 13 * size)
      this.projectileGraphics.fillStyle(0xfff7d6, 1).fillCircle(position.x, position.y, 4.2 * size)
      const angle = Math.atan2(position.y - previous.y, position.x - previous.x)
      const sideX = Math.cos(angle + Math.PI / 2) * 4 * size
      const sideY = Math.sin(angle + Math.PI / 2) * 4 * size
      this.projectileGraphics.fillStyle(color, 0.94).fillPoints([
        new Phaser.Math.Vector2(position.x + Math.cos(angle) * 8 * size, position.y + Math.sin(angle) * 8 * size),
        new Phaser.Math.Vector2(position.x + sideX, position.y + sideY),
        new Phaser.Math.Vector2(position.x - sideX, position.y - sideY),
      ], true)
      this.projectileTrails.set(projectile.id, position)
    }
  }

  private drawImpactLayer(snapshot: CombatSnapshot, scale: number): void {
    this.impactGraphics.clear()

    for (const particle of this.particles) {
      const alpha = Phaser.Math.Clamp(particle.life / particle.maxLife, 0, 1)
      if (particle.shape === 'smoke') {
        this.impactGraphics.fillStyle(particle.color, alpha * 0.09)
          .fillCircle(particle.x, particle.y, particle.size * (1.5 - alpha * 0.5))
      } else if (particle.shape === 'shard') {
        const angle = Math.atan2(particle.vy, particle.vx)
        const length = particle.size * (1.2 + alpha)
        const sideX = Math.cos(angle + Math.PI / 2) * particle.size * 0.35
        const sideY = Math.sin(angle + Math.PI / 2) * particle.size * 0.35
        this.impactGraphics.fillStyle(particle.color, alpha * 0.9).fillPoints([
          new Phaser.Math.Vector2(particle.x + Math.cos(angle) * length, particle.y + Math.sin(angle) * length),
          new Phaser.Math.Vector2(particle.x + sideX, particle.y + sideY),
          new Phaser.Math.Vector2(particle.x - sideX, particle.y - sideY),
        ], true)
      } else {
        this.impactGraphics.lineStyle(Math.max(1, particle.size * alpha), particle.color, alpha * 0.9)
          .lineBetween(particle.x, particle.y, particle.x - particle.vx * 0.035, particle.y - particle.vy * 0.035)
      }
    }

    if (this.recoil > 0.08) {
      const turret = this.toWorld(snapshot.turret.x, snapshot.turret.y)
      const aim = this.toWorld(snapshot.aim.x, snapshot.aim.y)
      const angle = Math.atan2(aim.y - turret.y, aim.x - turret.x)
      const muzzleX = turret.x + Math.cos(angle) * 55 * scale
      const muzzleY = turret.y + Math.sin(angle) * 55 * scale
      const flashLength = (20 + this.recoil * 30) * scale
      const side = (7 + this.recoil * 6) * scale
      this.impactGraphics.fillStyle(0xffa23f, 0.35 * this.recoil).fillCircle(muzzleX, muzzleY, 20 * scale)
      this.impactGraphics.fillStyle(0xffef9b, 0.94 * this.recoil).fillPoints([
        new Phaser.Math.Vector2(muzzleX + Math.cos(angle) * flashLength, muzzleY + Math.sin(angle) * flashLength),
        new Phaser.Math.Vector2(muzzleX + Math.cos(angle + Math.PI / 2) * side, muzzleY + Math.sin(angle + Math.PI / 2) * side),
        new Phaser.Math.Vector2(muzzleX + Math.cos(angle - Math.PI / 2) * side, muzzleY + Math.sin(angle - Math.PI / 2) * side),
      ], true)
    }
  }

  private drawEntityIndicators(enemies: readonly EnemySnapshot[], scale: number): void {
    this.entityGraphics.clear()

    for (const enemy of enemies) {
      const position = this.toWorld(enemy.x, enemy.y)
      const baseWidth = enemy.kind === 'fog-carrier' ? 112 : enemy.kind === 'maw' ? 68 : enemy.kind === 'runner' ? 38 : 44
      const barWidth = baseWidth * scale * enemy.scale
      const healthRatio = enemy.health / enemy.maxHealth
      const baseHeight = enemy.kind === 'fog-carrier' ? 80 : enemy.kind === 'maw' ? 46 : enemy.kind === 'runner' ? 34 : 38
      const barY = position.y - baseHeight * scale * enemy.scale
      this.entityGraphics.fillStyle(0x061418, 0.84).fillRoundedRect(position.x - barWidth / 2, barY, barWidth, 4 * scale, 2)
      this.entityGraphics.fillStyle(healthRatio < 0.4 ? 0xff7a68 : 0xa8ffb9, 0.94)
        .fillRoundedRect(position.x - barWidth / 2, barY, barWidth * healthRatio, 4 * scale, 2)

      if (enemy.kind === 'runner') {
        this.entityGraphics.lineStyle(2, 0xffb35f, 0.45)
          .strokeCircle(position.x, position.y, 29 * scale)
      }
      if (enemy.shield > 0) {
        this.entityGraphics.lineStyle(3, 0xa8ffb9, 0.75)
          .strokeCircle(position.x, position.y, Math.max(22, baseWidth * 0.52) * scale * enemy.scale)
      }
      if (enemy.armorActive) {
        this.entityGraphics.lineStyle(4, 0xffc06b, 0.8)
          .arc(position.x, position.y + 4 * scale, Math.max(22, baseWidth * 0.5) * scale * enemy.scale, Math.PI * 0.08, Math.PI * 0.92)
      }
      if (enemy.elite) {
        const eliteColor = enemy.elite === 'resonant' ? 0xd49cff : 0xb7e34a
        this.entityGraphics.lineStyle(2, eliteColor, 0.9)
          .strokeRect(position.x - 7 * scale, barY - 13 * scale, 14 * scale, 7 * scale)
      }
      if (enemy.telegraph) {
        const warningColor = enemy.telegraph === 'shield-pulse' ? 0xa8ffb9 : enemy.telegraph === 'boss-leak' ? 0xb183ff : 0xff7666
        this.entityGraphics.lineStyle(3, warningColor, 0.84)
          .strokeCircle(position.x, position.y, Math.max(27, baseWidth * 0.58) * scale * enemy.scale)
      }
      if (enemy.coldStacks > 0) {
        for (let stack = 0; stack < enemy.coldStacks; stack += 1) {
          this.entityGraphics.fillStyle(0x9cecff, 0.9)
            .fillCircle(position.x - (enemy.coldStacks - 1) * 3 * scale + stack * 6 * scale, barY - 6 * scale, 2 * scale)
        }
      }
      if (enemy.burnStacks > 0) {
        for (let stack = 0; stack < enemy.burnStacks; stack += 1) {
          this.entityGraphics.fillStyle(0xff8152, 0.95)
            .fillTriangle(position.x - 4 * scale + stack * 5 * scale, barY - 13 * scale, position.x + stack * 5 * scale, barY - 22 * scale, position.x + 4 * scale + stack * 5 * scale, barY - 13 * scale)
        }
      }
      if (enemy.arcCharges > 0) {
        this.entityGraphics.lineStyle(2 + enemy.arcCharges, 0xd3a0ff, 0.86)
          .strokeCircle(position.x, position.y, (20 + enemy.arcCharges * 4) * scale)
      }
      if (enemy.kind === 'fog-carrier' && enemy.bossLegs) {
        const legMax = 90
        for (const [index, health] of enemy.bossLegs.entries()) {
          const x = position.x + (index === 0 ? -35 : 35) * scale * enemy.scale
          this.entityGraphics.fillStyle(0x071317, 0.94).fillRoundedRect(x - 16 * scale, position.y + 58 * scale * enemy.scale, 32 * scale, 5 * scale, 2)
          this.entityGraphics.fillStyle(health > 0 ? 0xffb54d : 0x5d6662, 0.98)
            .fillRoundedRect(x - 16 * scale, position.y + 58 * scale * enemy.scale, 32 * scale * (health / legMax), 5 * scale, 2)
        }
      }
    }

    this.drawEntityShadows(enemies, scale)
  }

  private drawEnergyBolt(x1: number, y1: number, x2: number, y2: number, color: number, seed: number): void {
    const segments = 6
    const points = [new Phaser.Math.Vector2(x1, y1)]
    const dx = x2 - x1
    const dy = y2 - y1
    const length = Math.max(1, Math.hypot(dx, dy))
    const nx = -dy / length
    const ny = dx / length
    for (let index = 1; index < segments; index += 1) {
      const t = index / segments
      const jitter = Math.sin(seed * 7.13 + index * 12.7) * Math.min(12, length * 0.09) * (index % 2 ? 1 : -1)
      points.push(new Phaser.Math.Vector2(x1 + dx * t + nx * jitter, y1 + dy * t + ny * jitter))
    }
    points.push(new Phaser.Math.Vector2(x2, y2))
    this.effectGraphics.lineStyle(9, color, 0.12).strokePoints(points)
    this.effectGraphics.lineStyle(4, color, 0.78).strokePoints(points)
    this.effectGraphics.lineStyle(1.4, 0xffffff, 0.94).strokePoints(points)
  }

  private drawWorld(layout: LayoutSnapshot): void {
    const { width, height } = layout.viewport
    const field = layout.battlefield
    this.worldGraphics.clear()
    this.worldGraphics.fillStyle(0x061014, 1).fillRect(0, 0, width, height)
    this.worldGraphics.fillStyle(0x0b2025, 1).fillRect(0, height * 0.34, width, height * 0.66)

    // Distant refinery silhouette keeps the empty edges thematic without becoming interactive noise.
    this.worldGraphics.fillStyle(0x0a171b, 1)
    for (let building = 0; building < 9; building += 1) {
      const buildingWidth = width * (0.045 + (building % 3) * 0.012)
      const buildingHeight = height * (0.1 + (building % 4) * 0.035)
      const buildingX = (building * width * 0.137) % width
      this.worldGraphics.fillRect(buildingX, field.y - buildingHeight * 0.55, buildingWidth, buildingHeight)
      if (building % 2 === 0) this.worldGraphics.fillRect(buildingX + buildingWidth * 0.64, field.y - buildingHeight, buildingWidth * 0.16, buildingHeight)
    }
    this.worldGraphics.lineStyle(3, 0x33585b, 0.34)
      .lineBetween(0, field.y + 8, width, field.y + 8)

    const topInset = field.width * 0.11
    const road = [
      new Phaser.Math.Vector2(field.x + topInset, field.y),
      new Phaser.Math.Vector2(field.x + field.width - topInset, field.y),
      new Phaser.Math.Vector2(field.x + field.width, field.y + field.height),
      new Phaser.Math.Vector2(field.x, field.y + field.height),
    ]
    this.worldGraphics.fillStyle(0x172b2e, 1).fillPoints(road, true)
    this.worldGraphics.lineStyle(5, 0x071316, 0.9).strokePoints(road, true)
    this.worldGraphics.lineStyle(2, 0x8da08b, 0.22).strokePoints(road, true)

    // Shoulder plates and drainage channels.
    this.worldGraphics.fillStyle(0x102124, 0.96).fillPoints([
      new Phaser.Math.Vector2(field.x, field.y), new Phaser.Math.Vector2(field.x + topInset, field.y),
      new Phaser.Math.Vector2(field.x, field.y + field.height),
    ], true)
    this.worldGraphics.fillStyle(0x102124, 0.96).fillPoints([
      new Phaser.Math.Vector2(field.x + field.width - topInset, field.y), new Phaser.Math.Vector2(field.x + field.width, field.y),
      new Phaser.Math.Vector2(field.x + field.width, field.y + field.height),
    ], true)

    // Perspective road seams.
    this.worldGraphics.lineStyle(2, 0x8aa4a0, 0.1)
    const vanishingX = field.x + field.width * 0.5
    for (const lane of [-0.28, -0.1, 0.1, 0.28]) {
      this.worldGraphics.lineBetween(vanishingX + lane * field.width * 0.18, field.y, vanishingX + lane * field.width * 1.55, field.y + field.height)
    }
    for (let seam = 1; seam < 10; seam += 1) {
      const t = Math.pow(seam / 10, 1.58)
      const y = field.y + t * field.height
      const left = Phaser.Math.Linear(field.x + topInset, field.x, t)
      const right = Phaser.Math.Linear(field.x + field.width - topInset, field.x + field.width, t)
      this.worldGraphics.lineBetween(left + 5, y, right - 5, y)
    }

    // Oil stains, repaired plates and cracks are deterministic so resize remains visually stable.
    for (let patch = 0; patch < 10; patch += 1) {
      const px = field.x + field.width * (0.12 + ((patch * 37) % 76) / 100)
      const py = field.y + field.height * (0.12 + ((patch * 23) % 69) / 100)
      const size = (9 + (patch % 4) * 5) * Math.max(0.75, layout.referenceScale)
      this.worldGraphics.fillStyle(patch % 3 === 0 ? 0x09171a : 0x253a3a, patch % 3 === 0 ? 0.42 : 0.54)
        .fillEllipse(px, py, size * 2.3, size)
      if (patch % 2 === 0) {
        this.worldGraphics.lineStyle(2, 0x050d10, 0.45)
          .lineBetween(px - size, py, px + size * 0.2, py + size * 0.7)
          .lineBetween(px + size * 0.2, py + size * 0.7, px + size, py + size * 0.2)
      }
    }

    // Contained fog pockets frame the lane instead of reading as flat debug circles.
    for (const [x, y, rx, ry, color] of [
      [field.x + field.width * 0.12, field.y + field.height * 0.31, field.width * 0.2, field.height * 0.12, 0x6f6548],
      [field.x + field.width * 0.82, field.y + field.height * 0.18, field.width * 0.22, field.height * 0.14, 0x5f4777],
      [field.x + field.width * 0.77, field.y + field.height * 0.66, field.width * 0.16, field.height * 0.09, 0x376b62],
    ] as const) {
      this.worldGraphics.fillStyle(color, 0.08).fillEllipse(x, y, rx * 2, ry * 2)
      this.worldGraphics.lineStyle(2, color, 0.12).strokeEllipse(x, y, rx * 1.55, ry * 1.55)
    }

    // Enemy ingress gate and warning lamps.
    const gateY = field.y + 9 * layout.referenceScale
    this.worldGraphics.fillStyle(0x071316, 0.92).fillRoundedRect(vanishingX - field.width * 0.19, gateY - 10, field.width * 0.38, 22, 3)
    this.worldGraphics.lineStyle(3, 0xff6659, 0.45).lineBetween(vanishingX - field.width * 0.16, gateY, vanishingX + field.width * 0.16, gateY)
    for (const side of [-1, 1]) {
      const lampX = vanishingX + side * field.width * 0.2
      this.worldGraphics.fillStyle(0xff5a4d, 0.14).fillCircle(lampX, gateY, 16 * layout.referenceScale)
      this.worldGraphics.fillStyle(0xff755f, 0.88).fillCircle(lampX, gateY, 3.5 * layout.referenceScale)
    }

    const defenseY = field.y + field.height * 0.9
    this.worldGraphics.fillStyle(0xff9b3d, 0.09)
      .fillRect(field.x + 8, defenseY - field.height * 0.07, field.width - 16, field.height * 0.13)
    this.worldGraphics.lineStyle(9, 0x071316, 0.9)
      .lineBetween(field.x + 8, defenseY, field.x + field.width - 8, defenseY)
    this.worldGraphics.lineStyle(4, 0xffa343, 0.88)
      .lineBetween(field.x + 10, defenseY, field.x + field.width - 10, defenseY)
    this.worldGraphics.lineStyle(3, 0x151b19, 0.95)
    for (let stripe = field.x + 12; stripe < field.x + field.width - 12; stripe += 28 * Math.max(0.7, layout.referenceScale)) {
      this.worldGraphics.lineBetween(stripe, defenseY - 6, stripe + 14 * layout.referenceScale, defenseY + 6)
    }

    const coreX = field.x + field.width * 0.5
    const coreY = field.y + field.height * 0.952
    this.worldGraphics.fillStyle(0x061316, 0.98).fillRoundedRect(coreX - 104 * layout.referenceScale, coreY - 8, 208 * layout.referenceScale, 38 * layout.referenceScale, 7)
    this.worldGraphics.fillStyle(0x18383a, 0.98).fillRoundedRect(coreX - 88 * layout.referenceScale, coreY, 176 * layout.referenceScale, 22 * layout.referenceScale, 5)
    this.worldGraphics.lineStyle(3, 0x6bd8c2, 0.84).strokeRoundedRect(coreX - 78 * layout.referenceScale, coreY + 4, 156 * layout.referenceScale, 11 * layout.referenceScale, 4)
    this.worldGraphics.fillStyle(0xa5f6df, 0.64).fillRoundedRect(coreX - 57 * layout.referenceScale, coreY + 7, 114 * layout.referenceScale, 5 * layout.referenceScale, 2)

    if (layout.orientation === 'landscape') {
      this.drawSideDecor(layout)
    }

    this.drawAtmosphere(layout)
  }

  private drawSideDecor(layout: LayoutSnapshot): void {
    const field = layout.battlefield
    const leftWidth = field.x
    const rightX = field.x + field.width
    this.worldGraphics.fillStyle(0x10282b, 0.9).fillRect(0, field.y + field.height * 0.56, leftWidth, field.height * 0.44)
    this.worldGraphics.fillStyle(0x10282b, 0.9).fillRect(rightX, field.y + field.height * 0.5, layout.viewport.width - rightX, field.height * 0.5)
    this.worldGraphics.lineStyle(8, 0x071316, 0.9)
      .lineBetween(0, layout.viewport.height * 0.79, field.x, field.y + field.height * 0.65)
      .lineBetween(layout.viewport.width, layout.viewport.height * 0.75, rightX, field.y + field.height * 0.61)
    this.worldGraphics.lineStyle(3, 0x7f9e87, 0.16)
      .lineBetween(0, layout.viewport.height * 0.79, field.x, field.y + field.height * 0.65)
      .lineBetween(layout.viewport.width, layout.viewport.height * 0.75, rightX, field.y + field.height * 0.61)
  }

  private drawAtmosphere(layout: LayoutSnapshot): void {
    this.atmosphereGraphics.clear()
    const field = layout.battlefield
    this.atmosphereGraphics.lineStyle(1, 0x9debd8, 0.035)
    for (let scan = 0; scan < 18; scan += 1) {
      const y = field.y + ((scan * 47) % 101) / 100 * field.height
      this.atmosphereGraphics.lineBetween(field.x, y, field.x + field.width, y)
    }
    for (let mote = 0; mote < 22; mote += 1) {
      const x = field.x + (((mote * 61) % 97) / 100) * field.width
      const y = field.y + (((mote * 43) % 91) / 100) * field.height
      const color = mote % 5 === 0 ? 0xffa14d : 0x99d8c8
      this.atmosphereGraphics.fillStyle(color, 0.09 + (mote % 3) * 0.035).fillCircle(x, y, 1 + (mote % 2))
    }
  }

  private drawAim(snapshot: CombatSnapshot, scale: number): void {
    const aim = this.toWorld(snapshot.aim.x, snapshot.aim.y)
    const turret = this.toWorld(snapshot.turret.x, snapshot.turret.y)
    const radius = 22 * scale
    this.aimGraphics.clear()
    const activeAlpha = snapshot.phase === 'running' ? 1 : 0.32
    this.aimGraphics.lineStyle(6, 0xff9d3d, 0.08 * activeAlpha).lineBetween(turret.x, turret.y - 18 * scale, aim.x, aim.y)
    this.aimGraphics.lineStyle(1.5, 0xffc66e, 0.56 * activeAlpha).lineBetween(turret.x, turret.y - 18 * scale, aim.x, aim.y)
    this.aimGraphics.lineStyle(2, 0x20170f, 0.9 * activeAlpha).strokeCircle(aim.x, aim.y, radius + 4)
    this.aimGraphics.lineStyle(3, 0xffbd5b, 0.96 * activeAlpha).strokeCircle(aim.x, aim.y, radius)
    this.aimGraphics.lineBetween(aim.x - radius - 8, aim.y, aim.x - 6, aim.y)
    this.aimGraphics.lineBetween(aim.x + 6, aim.y, aim.x + radius + 8, aim.y)
    this.aimGraphics.lineBetween(aim.x, aim.y - radius - 8, aim.x, aim.y - 6)
    this.aimGraphics.lineBetween(aim.x, aim.y + 6, aim.x, aim.y + radius + 8)
    this.aimGraphics.fillStyle(0xffb35f, 1).fillCircle(aim.x, aim.y, 3 * scale)
  }

  private emitCombatHud(snapshot: CombatSnapshot): void {
    const signature = [
      snapshot.phase,
      snapshot.reviveAvailable,
      snapshot.fortress.health,
      snapshot.experience,
      snapshot.kills,
      snapshot.wave.remaining,
      snapshot.wave.current,
      snapshot.upgrade.nextExperience,
      snapshot.iceShatters,
      JSON.stringify(snapshot.skills),
    ].join(':')

    if (signature === this.lastHudSignature) {
      return
    }

    this.lastHudSignature = signature
    this.game.events.emit('ui:combat', {
      runId: this.runId,
      phase: snapshot.phase,
      reviveAvailable: snapshot.reviveAvailable,
      health: snapshot.fortress.health,
      maxHealth: snapshot.fortress.maxHealth,
      experience: snapshot.experience,
      kills: snapshot.kills,
      remaining: snapshot.wave.remaining,
      wave: snapshot.wave.current,
      totalWaves: snapshot.wave.totalWaves,
      waveTitleKey: snapshot.wave.titleKey,
      priorityShift: snapshot.wave.priorityShift,
      limits: snapshot.limits,
      nextExperience: snapshot.upgrade.nextExperience,
      iceShatters: snapshot.iceShatters,
      skills: snapshot.skills,
    })
  }

  private selectUpgrade(index: number): void {
    if (index !== 0 && index !== 1 && index !== 2) {
      return
    }
    this.simulation.dispatch({ type: 'select-upgrade', index })
    this.snapshot = this.simulation.getSnapshot()
    this.renderSnapshot(this.snapshot)
  }

  private rerollUpgrade(): void {
    this.simulation.dispatch({ type: 'reroll-upgrade' })
    this.snapshot = this.simulation.getSnapshot()
    this.renderSnapshot(this.snapshot)
  }

  private reviveCombat(): void {
    this.simulation.dispatch({ type: 'revive' })
    this.snapshot = this.simulation.getSnapshot()
    this.lastHudSignature = ''
    this.renderSnapshot(this.snapshot)
  }

  private setOverlayOpen(open: boolean): void {
    this.overlayOpen = open
    this.inputMapper.reset()
  }

  private setAdvertisementActive(active: boolean): void {
    this.advertisementActive = active
    this.inputMapper.reset()
    if (active) {
      this.tweens.pauseAll()
    } else {
      this.tweens.resumeAll()
    }
  }

  private setTutorialActive(active: boolean): void {
    this.tutorialActive = active
    this.dragStart = undefined
    this.inputMapper.reset()
  }

  private toWorld(x: number, y: number): { x: number; y: number } {
    const field = this.layout!.battlefield
    return {
      x: field.x + x * field.width,
      y: field.y + y * field.height,
    }
  }

  private shutdown(): void {
    this.input.off(Phaser.Input.Events.POINTER_DOWN, this.handlePointerStart, this)
    this.input.off(Phaser.Input.Events.POINTER_MOVE, this.handlePointerMove, this)
    this.input.off(Phaser.Input.Events.POINTER_UP, this.handlePointerEnd, this)
    this.game.events.off('action:back', this.backToMenu, this)
    this.game.events.off('action:restart', this.restartCombat, this)
    this.game.events.off('action:select-upgrade', this.selectUpgrade, this)
    this.game.events.off('action:reroll-upgrade', this.rerollUpgrade, this)
    this.game.events.off('action:revive', this.reviveCombat, this)
    this.game.events.off('action:overlay', this.setOverlayOpen, this)
    this.game.events.off('action:ad', this.setAdvertisementActive, this)
    this.game.events.off('action:tutorial', this.setTutorialActive, this)
    this.scale.off(Phaser.Scale.Events.RESIZE, this.renderLayout, this)
    this.previousEnemyState.clear()
    this.hitFlashUntil.clear()
    this.projectileTrails.clear()
    this.seenEffectIds.clear()
    this.particles = []
    this.inputMapper.reset()
    this.platformAdapter.gameplayStop()
  }
}
