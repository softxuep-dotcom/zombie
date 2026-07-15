import Phaser from 'phaser'
import { ASSET_KEYS } from '../assets/manifest'
import { calculateLayout, readSafeAreaInsets, type LayoutSnapshot } from '../layout/LayoutService'

export class MenuScene extends Phaser.Scene {
  private backdrop!: Phaser.GameObjects.Graphics
  private logo!: Phaser.GameObjects.Image
  private turret!: Phaser.GameObjects.Image
  private enemies: Phaser.GameObjects.Image[] = []

  constructor() {
    super('MenuScene')
  }

  create(): void {
    this.backdrop = this.add.graphics()
    this.logo = this.add.image(0, 0, ASSET_KEYS.logo)
    this.turret = this.add.image(0, 0, ASSET_KEYS.turret)
    this.enemies = Array.from({ length: 5 }, () => this.add.image(0, 0, ASSET_KEYS.enemy))

    this.game.events.emit('ui:mode', 'menu')
    this.game.events.on('action:start', this.startPlay, this)
    this.scale.on(Phaser.Scale.Events.RESIZE, this.renderLayout, this)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.shutdown, this)
    this.renderLayout()
  }

  private startPlay(): void {
    this.scene.start('PlayScene')
  }

  private renderLayout(): void {
    const layout = calculateLayout(this.scale.gameSize.width, this.scale.gameSize.height, readSafeAreaInsets())
    this.drawBackdrop(layout)
    this.game.events.emit('ui:layout', layout)

    const visualScale = Math.max(0.7, layout.referenceScale)
    const rightFocus = layout.orientation === 'landscape'
      ? layout.safeRect.x + layout.safeRect.width * 0.73
      : layout.safeRect.x + layout.safeRect.width * 0.5

    this.logo
      .setPosition(rightFocus, layout.safeRect.y + layout.safeRect.height * 0.28)
      .setDisplaySize(92 * visualScale, 92 * visualScale)
      .setAlpha(layout.orientation === 'landscape' ? 0.72 : 0.18)

    this.turret
      .setPosition(rightFocus, layout.safeRect.y + layout.safeRect.height * 0.72)
      .setDisplaySize(150 * visualScale, 150 * visualScale)
      .setAlpha(0.78)

    this.enemies.forEach((enemy, index) => {
      const spread = (index - 2) * 76 * visualScale
      const wave = Math.abs(index - 2) * 28 * visualScale
      enemy
        .setPosition(rightFocus + spread, layout.safeRect.y + layout.safeRect.height * 0.48 + wave)
        .setDisplaySize(54 * visualScale, 66 * visualScale)
        .setAlpha(0.28 + (2 - Math.min(2, Math.abs(index - 2))) * 0.12)
    })
  }

  private drawBackdrop(layout: LayoutSnapshot): void {
    const { width, height } = layout.viewport
    this.cameras.main.setViewport(0, 0, width, height).setScroll(0, 0)
    this.backdrop.clear()
    this.backdrop.fillStyle(0x071820, 1).fillRect(0, 0, width, height)
    this.backdrop.fillStyle(0x0d2a31, 1).fillCircle(width * 0.78, height * 0.48, Math.max(width, height) * 0.48)

    const grid = Math.max(28, 44 * Math.max(0.75, layout.referenceScale))
    this.backdrop.lineStyle(1, 0x9ee3bb, 0.07)
    for (let x = -height; x < width + height; x += grid) {
      this.backdrop.lineBetween(x, 0, x + height, height)
    }
    for (let x = 0; x < width + height; x += grid) {
      this.backdrop.lineBetween(x, 0, x - height, height)
    }
  }

  private shutdown(): void {
    this.game.events.off('action:start', this.startPlay, this)
    this.scale.off(Phaser.Scale.Events.RESIZE, this.renderLayout, this)
  }
}
