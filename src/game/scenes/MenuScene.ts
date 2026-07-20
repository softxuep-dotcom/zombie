import * as Phaser from 'phaser'
import { ASSET_KEYS } from '../assets/manifest'
import { calculateLayout, readSafeAreaInsets, type LayoutSnapshot } from '../layout/LayoutService'

export class MenuScene extends Phaser.Scene {
  private backdrop!: Phaser.GameObjects.Graphics
  private ambience!: Phaser.GameObjects.Graphics
  private logo!: Phaser.GameObjects.Image
  private turret!: Phaser.GameObjects.Image
  private mechanic!: Phaser.GameObjects.Image
  private enemies: Phaser.GameObjects.Image[] = []
  private layout?: LayoutSnapshot
  private turretBaseY = 0
  private mechanicBaseY = 0
  private enemyBasePositions: Array<{ x: number; y: number }> = []

  constructor() {
    super('MenuScene')
  }

  create(): void {
    this.backdrop = this.add.graphics().setDepth(0)
    this.ambience = this.add.graphics().setDepth(2).setBlendMode(Phaser.BlendModes.ADD)
    this.logo = this.add.image(0, 0, ASSET_KEYS.logo).setDepth(3)
    this.turret = this.add.image(0, 0, ASSET_KEYS.turret).setDepth(5)
    this.mechanic = this.add.image(0, 0, ASSET_KEYS.mechanic).setDepth(6)
    const enemyKeys = [ASSET_KEYS.drifter, ASSET_KEYS.runner, ASSET_KEYS.spitter, ASSET_KEYS.shellback, ASSET_KEYS.bloomer]
    this.enemies = enemyKeys.map((key) => this.add.image(0, 0, key).setDepth(4))

    this.game.events.emit('ui:mode', 'menu')
    this.game.events.on('action:start', this.startPlay, this)
    this.scale.on(Phaser.Scale.Events.RESIZE, this.renderLayout, this)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.shutdown, this)
    this.renderLayout()
  }

  update(time: number): void {
    if (!this.layout) return
    const scale = Math.max(0.7, this.layout.referenceScale)
    this.turret.setY(this.turretBaseY + Math.sin(time * 0.0017) * 1.4 * scale)
    this.mechanic.setY(this.mechanicBaseY + Math.sin(time * 0.0021 + 1.2) * 2.1 * scale)
    this.enemies.forEach((enemy, index) => {
      const base = this.enemyBasePositions[index]
      if (base) enemy.setPosition(base.x, base.y + Math.sin(time * 0.0024 + index * 1.1) * (1.5 + index % 2) * scale)
    })
    this.drawAmbience(this.layout, time)
  }

  private startPlay(): void {
    this.scene.start('PlayScene')
  }

  private renderLayout(): void {
    const layout = calculateLayout(this.scale.gameSize.width, this.scale.gameSize.height, readSafeAreaInsets())
    this.layout = layout
    this.drawBackdrop(layout)
    this.game.events.emit('ui:layout', layout)

    const visualScale = Math.max(0.7, layout.referenceScale)
    const rightFocus = layout.orientation === 'landscape'
      ? layout.safeRect.x + layout.safeRect.width * 0.73
      : layout.safeRect.x + layout.safeRect.width * 0.5
    const turretY = layout.orientation === 'landscape' ? 0.72 : 0.4
    const enemyY = layout.orientation === 'landscape' ? 0.48 : 0.19

    this.logo
      .setPosition(rightFocus, layout.safeRect.y + layout.safeRect.height * 0.28)
      .setDisplaySize(92 * visualScale, 92 * visualScale)
      .setAlpha(layout.orientation === 'landscape' ? 0.72 : 0.18)

    this.turret
      .setPosition(rightFocus, layout.safeRect.y + layout.safeRect.height * turretY)
      .setDisplaySize(178 * visualScale, 178 * visualScale)
      .setAlpha(0.96)
    this.turretBaseY = this.turret.y

    this.mechanic
      .setPosition(rightFocus + 86 * visualScale, layout.safeRect.y + layout.safeRect.height * (turretY - 0.01))
      .setDisplaySize(74 * visualScale, 104 * visualScale)
      .setAlpha(0.94)
    this.mechanicBaseY = this.mechanic.y

    this.enemyBasePositions = []
    this.enemies.forEach((enemy, index) => {
      const spread = (index - 2) * 76 * visualScale
      const wave = Math.abs(index - 2) * 28 * visualScale
      enemy
        .setPosition(rightFocus + spread, layout.safeRect.y + layout.safeRect.height * enemyY + wave)
        .setDisplaySize(61 * visualScale, 76 * visualScale)
        .setAlpha(0.4 + (2 - Math.min(2, Math.abs(index - 2))) * 0.16)
      this.enemyBasePositions.push({ x: enemy.x, y: enemy.y })
    })
    this.drawAmbience(layout, this.time.now)
  }

  private drawBackdrop(layout: LayoutSnapshot): void {
    const { width, height } = layout.viewport
    this.cameras.main.setViewport(0, 0, width, height).setScroll(0, 0)
    this.backdrop.clear()
    this.backdrop.fillStyle(0x061014, 1).fillRect(0, 0, width, height)
    this.backdrop.fillStyle(0x0c2227, 1).fillRect(0, height * 0.28, width, height * 0.72)

    // Ruined refinery skyline.
    this.backdrop.fillStyle(0x09171b, 1)
    for (let building = 0; building < 12; building += 1) {
      const x = building * width / 11 - width * 0.03
      const bw = width * (0.055 + (building % 3) * 0.012)
      const bh = height * (0.11 + (building % 5) * 0.035)
      this.backdrop.fillRect(x, height * 0.42 - bh, bw, bh)
      if (building % 3 === 0) this.backdrop.fillRect(x + bw * 0.62, height * 0.42 - bh * 1.55, bw * 0.16, bh * 0.6)
    }
    this.backdrop.lineStyle(3, 0x456364, 0.28).lineBetween(0, height * 0.42, width, height * 0.42)

    // Searchlight wedges guide the eye toward the defenders.
    const focusX = layout.orientation === 'landscape' ? width * 0.74 : width * 0.5
    const focusY = layout.orientation === 'landscape' ? height * 0.72 : height * 0.42
    this.backdrop.fillStyle(0x73c6b2, 0.055).fillPoints([
      new Phaser.Math.Vector2(width * 0.92, 0), new Phaser.Math.Vector2(width, 0),
      new Phaser.Math.Vector2(focusX + width * 0.09, focusY), new Phaser.Math.Vector2(focusX - width * 0.06, focusY),
    ], true)
    this.backdrop.fillStyle(0xffa24c, 0.04).fillPoints([
      new Phaser.Math.Vector2(width * 0.5, 0), new Phaser.Math.Vector2(width * 0.56, 0),
      new Phaser.Math.Vector2(focusX + width * 0.03, focusY), new Phaser.Math.Vector2(focusX - width * 0.08, focusY),
    ], true)

    // Service road and defense deck.
    const horizon = height * (layout.orientation === 'landscape' ? 0.43 : 0.34)
    this.backdrop.fillStyle(0x142b2e, 1).fillPoints([
      new Phaser.Math.Vector2(width * 0.56, horizon), new Phaser.Math.Vector2(width * 0.9, horizon),
      new Phaser.Math.Vector2(width, height), new Phaser.Math.Vector2(width * 0.34, height),
    ], true)
    this.backdrop.lineStyle(2, 0x78928c, 0.12)
    for (const lane of [0.48, 0.61, 0.74, 0.87]) {
      this.backdrop.lineBetween(width * lane, height, width * (0.68 + (lane - 0.68) * 0.25), horizon)
    }
    for (let seam = 1; seam < 8; seam += 1) {
      const t = Math.pow(seam / 8, 1.55)
      this.backdrop.lineBetween(Phaser.Math.Linear(width * 0.56, width * 0.34, t), Phaser.Math.Linear(horizon, height, t), Phaser.Math.Linear(width * 0.9, width, t), Phaser.Math.Linear(horizon, height, t))
    }
    this.backdrop.lineStyle(7, 0x071114, 0.9).lineBetween(width * 0.3, height * 0.84, width, height * 0.84)
    this.backdrop.lineStyle(3, 0xffa347, 0.55).lineBetween(width * 0.3, height * 0.84, width, height * 0.84)

    // Edge fog stays behind the menu and characters.
    this.backdrop.fillStyle(0x2c615d, 0.12).fillEllipse(width * 0.2, height * 0.66, width * 0.38, height * 0.18)
    this.backdrop.fillStyle(0x775779, 0.09).fillEllipse(width * 0.92, height * 0.24, width * 0.34, height * 0.2)
    this.backdrop.fillStyle(0x96704a, 0.08).fillEllipse(width * 0.83, height * 0.9, width * 0.44, height * 0.13)
  }

  private drawAmbience(layout: LayoutSnapshot, time: number): void {
    const { width, height } = layout.viewport
    this.ambience.clear()
    const scanY = ((time * 0.025) % (height + 120)) - 60
    this.ambience.lineStyle(1, 0x9cead5, 0.07).lineBetween(0, scanY, width, scanY)
    for (let mote = 0; mote < 18; mote += 1) {
      const x = (((mote * 67) + time * (0.004 + (mote % 3) * 0.002)) % 101) / 100 * width
      const y = (((mote * 41) + time * (0.006 + (mote % 4) * 0.001)) % 97) / 100 * height
      const color = mote % 5 === 0 ? 0xffad50 : 0x8ce8cd
      this.ambience.fillStyle(color, 0.12 + (mote % 3) * 0.04).fillCircle(x, y, 1 + (mote % 2))
    }
  }

  private shutdown(): void {
    this.game.events.off('action:start', this.startPlay, this)
    this.scale.off(Phaser.Scale.Events.RESIZE, this.renderLayout, this)
  }
}
