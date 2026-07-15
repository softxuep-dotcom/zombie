import Phaser from 'phaser'
import { ASSET_KEYS } from '../assets/manifest'
import { InputMapper } from '../input/InputMapper'
import { calculateLayout, readSafeAreaInsets, type LayoutSnapshot } from '../layout/LayoutService'
import { CombatSimulation } from '../simulation/CombatSimulation'
import type { CombatSnapshot, EnemySnapshot } from '../simulation/CombatTypes'
import type { SaveService } from '../../save/SaveService'
import { createWorkshopCombatOptions } from '../../save/workshopDefinitions'
import type { PlatformAdapter } from '../../platform/PlatformAdapter'

const COMBAT_SEED = 99
let nextRunId = 1

export class PlayScene extends Phaser.Scene {
  private worldGraphics!: Phaser.GameObjects.Graphics
  private effectGraphics!: Phaser.GameObjects.Graphics
  private projectileGraphics!: Phaser.GameObjects.Graphics
  private entityGraphics!: Phaser.GameObjects.Graphics
  private aimGraphics!: Phaser.GameObjects.Graphics
  private turret!: Phaser.GameObjects.Image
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
    this.inputMapper = new InputMapper()
    this.saveService = this.registry.get('saveService') as SaveService
    this.platformAdapter = this.registry.get('platformAdapter') as PlatformAdapter
    this.startCombat()
    this.snapshot = this.simulation.getSnapshot()
  }

  create(): void {
    this.worldGraphics = this.add.graphics().setDepth(0)
    this.effectGraphics = this.add.graphics().setDepth(8)
    this.projectileGraphics = this.add.graphics().setDepth(12)
    this.entityGraphics = this.add.graphics().setDepth(14)
    this.turret = this.add.image(0, 0, ASSET_KEYS.turret).setDepth(15)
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
    this.renderSnapshot(this.snapshot)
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

  private renderSnapshot(snapshot: CombatSnapshot): void {
    if (!this.layout) {
      return
    }

    const scale = Math.max(0.58, this.layout.referenceScale)
    const turretPosition = this.toWorld(snapshot.turret.x, snapshot.turret.y)
    this.turret
      .setPosition(turretPosition.x, turretPosition.y)
      .setDisplaySize(104 * scale, 104 * scale)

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
        const assetKey = enemy.kind === 'runner' ? ASSET_KEYS.runner : ASSET_KEYS.enemy
        sprite = this.add.image(0, 0, assetKey).setDepth(10)
        this.enemySprites.set(enemy.id, sprite)
      }

      const position = this.toWorld(enemy.x, enemy.y)
      const usesSprite = enemy.kind === 'runner' || enemy.kind === 'drifter'
      const width = enemy.kind === 'runner' ? 43 * scale : 50 * scale
      const height = enemy.kind === 'runner' ? 52 * scale : 60 * scale
      sprite.setVisible(usesSprite).setAlpha(enemy.targetable ? 1 : 0.2)
        .setPosition(position.x, position.y).setDisplaySize(width * enemy.scale, height * enemy.scale)
      if (enemy.frozen) {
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
  }

  private drawEffects(snapshot: CombatSnapshot): void {
    this.effectGraphics.clear()
    for (const effect of snapshot.effects) {
      const position = this.toWorld(effect.x, effect.y)
      const radius = effect.radius * this.layout!.battlefield.width
      const color = effect.kind === 'ice-shatter' || effect.kind === 'freeze' ? 0xbff6ff
        : effect.kind === 'cryo-burst' || effect.kind === 'cryo-mist' || effect.kind === 'zero-corridor' ? 0x67dff4
          : effect.kind === 'arc-chain' || effect.kind === 'arc-pulse' || effect.kind === 'thunder-net' || effect.kind === 'drone-grid' ? 0xc68cff
            : effect.kind === 'thermal-blast' || effect.kind === 'slag-pool' || effect.kind === 'thermal-shock' ? 0xff7a46
              : effect.kind === 'drone-shot' || effect.kind === 'drone-swarm' || effect.kind === 'auto-reload' || effect.kind === 'fortress-shield' ? 0x8cffad
          : effect.kind === 'spore-zone' ? 0xb7e34a
            : effect.kind === 'shield-pulse' ? 0xa8ffb9
              : effect.kind === 'boss-fog' ? 0xb183ff
                : effect.kind === 'enemy-warning' ? 0xff6f61
                  : 0xffc06b
      const alpha = effect.kind === 'cryo-mist' || effect.kind === 'slag-pool' || effect.kind === 'spore-zone' || effect.kind === 'boss-fog' ? 0.12 : 0.24
      this.effectGraphics.fillStyle(color, alpha).fillCircle(position.x, position.y, radius)
      this.effectGraphics.lineStyle(effect.kind === 'ice-shatter' ? 4 : 2, color, 0.72)
        .strokeCircle(position.x, position.y, radius)
      if (effect.kind === 'ice-shatter') {
        for (let shard = 0; shard < 8; shard += 1) {
          const angle = (Math.PI * 2 * shard) / 8
          this.effectGraphics.lineBetween(
            position.x + Math.cos(angle) * radius * 0.25,
            position.y + Math.sin(angle) * radius * 0.25,
            position.x + Math.cos(angle) * radius * 1.18,
            position.y + Math.sin(angle) * radius * 1.18,
          )
        }
      }
    }
  }

  private drawProjectiles(snapshot: CombatSnapshot, scale: number): void {
    this.projectileGraphics.clear()
    for (const projectile of snapshot.projectiles) {
      const position = this.toWorld(projectile.x, projectile.y)
      const color = projectile.kind === 'rivet' ? 0xffc06b : 0xddff68
      this.projectileGraphics.fillStyle(color, 0.2).fillCircle(position.x, position.y, 9 * scale * projectile.scale)
      this.projectileGraphics.fillStyle(color, 1).fillCircle(position.x, position.y, 3.5 * scale * projectile.scale)
    }
  }

  private drawEntityIndicators(enemies: readonly EnemySnapshot[], scale: number): void {
    this.entityGraphics.clear()

    for (const enemy of enemies) {
      const position = this.toWorld(enemy.x, enemy.y)
      this.drawSpecialEnemy(enemy, position, scale)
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
    }
  }

  private drawSpecialEnemy(enemy: EnemySnapshot, position: { x: number; y: number }, scale: number): void {
    if (enemy.kind === 'drifter' || enemy.kind === 'runner') {
      return
    }
    const alpha = enemy.targetable ? 0.94 : 0.28
    const s = scale * enemy.scale
    const coldColor = enemy.frozen ? 0xbff6ff : enemy.coldStacks > 0 ? 0x91d9df : undefined
    const colors: Record<EnemySnapshot['kind'], number> = {
      drifter: 0x9ab99f,
      runner: 0xffb35f,
      spitter: 0xd2e878,
      shellback: 0xd39b62,
      bloomer: 0xc88abf,
      burrower: 0x8fc7bd,
      shepherd: 0x83d9b4,
      maw: 0xe07a62,
      'fog-carrier': 0xa98bd8,
    }
    const color = coldColor ?? colors[enemy.kind]
    this.entityGraphics.fillStyle(color, alpha)

    if (enemy.kind === 'spitter') {
      this.entityGraphics.fillEllipse(position.x, position.y + 5 * s, 36 * s, 33 * s)
      this.entityGraphics.fillTriangle(position.x - 9 * s, position.y - 8 * s, position.x + 3 * s, position.y - 27 * s, position.x + 10 * s, position.y - 7 * s)
      this.entityGraphics.lineStyle(5 * s, color, alpha).lineBetween(position.x + 5 * s, position.y - 17 * s, position.x + 19 * s, position.y - 24 * s)
    } else if (enemy.kind === 'shellback') {
      this.entityGraphics.fillEllipse(position.x, position.y + 3 * s, 45 * s, 50 * s)
      this.entityGraphics.fillStyle(0x5c493b, alpha).fillEllipse(position.x, position.y - 5 * s, 52 * s, 31 * s)
    } else if (enemy.kind === 'bloomer') {
      this.entityGraphics.fillCircle(position.x, position.y, 23 * s)
      this.entityGraphics.fillStyle(0xf2b6de, alpha * 0.72).fillCircle(position.x - 10 * s, position.y - 13 * s, 8 * s)
      this.entityGraphics.fillCircle(position.x + 12 * s, position.y - 8 * s, 7 * s)
    } else if (enemy.kind === 'burrower') {
      this.entityGraphics.fillTriangle(position.x, position.y - 25 * s, position.x - 22 * s, position.y + 19 * s, position.x + 22 * s, position.y + 19 * s)
      this.entityGraphics.fillStyle(0x173d3a, alpha).fillRect(position.x - 13 * s, position.y + 12 * s, 26 * s, 11 * s)
    } else if (enemy.kind === 'shepherd') {
      this.entityGraphics.fillCircle(position.x, position.y - 18 * s, 11 * s)
      this.entityGraphics.fillTriangle(position.x, position.y - 9 * s, position.x - 20 * s, position.y + 25 * s, position.x + 20 * s, position.y + 25 * s)
      this.entityGraphics.lineStyle(4 * s, 0xf2d58a, alpha).lineBetween(position.x + 16 * s, position.y - 25 * s, position.x + 25 * s, position.y + 29 * s)
    } else if (enemy.kind === 'maw') {
      this.entityGraphics.fillRoundedRect(position.x - 34 * s, position.y - 23 * s, 68 * s, 46 * s, 15 * s)
      this.entityGraphics.fillStyle(0x241b1b, alpha).fillRoundedRect(position.x - 24 * s, position.y - 7 * s, 48 * s, 18 * s, 7 * s)
      this.entityGraphics.lineStyle(2 * s, 0xffd79b, alpha)
      for (let tooth = -2; tooth <= 2; tooth += 1) {
        this.entityGraphics.lineBetween(position.x + tooth * 8 * s, position.y - 6 * s, position.x + tooth * 8 * s, position.y + 8 * s)
      }
    } else if (enemy.kind === 'fog-carrier') {
      this.entityGraphics.fillRoundedRect(position.x - 58 * s, position.y - 42 * s, 116 * s, 70 * s, 18 * s)
      this.entityGraphics.fillStyle(0x6f55a0, alpha).fillCircle(position.x, position.y - 8 * s, 25 * s)
      this.entityGraphics.fillStyle(0xc9a9ff, alpha).fillCircle(position.x, position.y - 8 * s, 10 * s)
      this.entityGraphics.fillStyle(color, alpha).fillRect(position.x - 48 * s, position.y + 22 * s, 25 * s, 30 * s)
      this.entityGraphics.fillRect(position.x + 23 * s, position.y + 22 * s, 25 * s, 30 * s)
      if (enemy.bossLegs) {
        const legMax = 90
        for (const [index, health] of enemy.bossLegs.entries()) {
          const x = position.x + (index === 0 ? -35 : 35) * s
          this.entityGraphics.fillStyle(0x071820, 0.9).fillRect(x - 13 * s, position.y + 56 * s, 26 * s, 4 * s)
          this.entityGraphics.fillStyle(health > 0 ? 0xffc06b : 0x54615d, 0.95)
            .fillRect(x - 13 * s, position.y + 56 * s, 26 * s * (health / legMax), 4 * s)
        }
      }
    }
  }

  private drawWorld(layout: LayoutSnapshot): void {
    const { width, height } = layout.viewport
    const field = layout.battlefield
    this.worldGraphics.clear()
    this.worldGraphics.fillStyle(0x071820, 1).fillRect(0, 0, width, height)
    this.worldGraphics.fillStyle(0x0b252d, 1).fillRect(0, 0, width, height)
    this.worldGraphics.fillStyle(0x102f33, 0.94).fillRoundedRect(field.x, field.y, field.width, field.height, 24)
    this.worldGraphics.lineStyle(2, 0xa8ffb9, 0.18).strokeRoundedRect(field.x, field.y, field.width, field.height, 24)

    const laneSpacing = Math.max(42, 58 * Math.max(0.65, layout.referenceScale))
    this.worldGraphics.lineStyle(1, 0xa8ffb9, 0.07)
    for (let y = field.y + laneSpacing; y < field.y + field.height; y += laneSpacing) {
      this.worldGraphics.lineBetween(field.x + 10, y, field.x + field.width - 10, y)
    }
    for (let x = field.x + laneSpacing; x < field.x + field.width; x += laneSpacing) {
      this.worldGraphics.lineBetween(x, field.y + 10, x, field.y + field.height - 10)
    }

    const defenseY = field.y + field.height * 0.9
    this.worldGraphics.fillStyle(0xffb35f, 0.1)
      .fillRect(field.x + 8, defenseY - field.height * 0.08, field.width - 16, field.height * 0.1)
    this.worldGraphics.lineStyle(3, 0xffb35f, 0.55)
      .lineBetween(field.x + 10, defenseY, field.x + field.width - 10, defenseY)

    if (layout.orientation === 'landscape') {
      this.drawSideDecor(layout)
    }
  }

  private drawSideDecor(layout: LayoutSnapshot): void {
    const field = layout.battlefield
    const centerY = field.y + field.height * 0.48
    this.worldGraphics.fillStyle(0x173d3a, 0.72)
    this.worldGraphics.fillCircle(field.x * 0.46, centerY, Math.min(140, field.x * 0.38))
    this.worldGraphics.fillCircle(field.x + field.width + field.x * 0.54, centerY * 0.82, Math.min(170, field.x * 0.42))
    this.worldGraphics.lineStyle(3, 0xddff68, 0.12)
    this.worldGraphics.lineBetween(0, layout.viewport.height * 0.74, field.x, field.y + field.height * 0.62)
    this.worldGraphics.lineBetween(layout.viewport.width, layout.viewport.height * 0.7, field.x + field.width, field.y + field.height * 0.56)
  }

  private drawAim(snapshot: CombatSnapshot, scale: number): void {
    const aim = this.toWorld(snapshot.aim.x, snapshot.aim.y)
    const turret = this.toWorld(snapshot.turret.x, snapshot.turret.y)
    const radius = 22 * scale
    this.aimGraphics.clear()
    this.aimGraphics.lineStyle(2, 0xffb35f, snapshot.phase === 'running' ? 0.62 : 0.2)
    this.aimGraphics.lineBetween(turret.x, turret.y - 18 * scale, aim.x, aim.y)
    this.aimGraphics.lineStyle(3, 0xffcb7f, snapshot.phase === 'running' ? 0.95 : 0.35)
    this.aimGraphics.strokeCircle(aim.x, aim.y, radius)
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
    this.inputMapper.reset()
    this.platformAdapter.gameplayStop()
  }
}
