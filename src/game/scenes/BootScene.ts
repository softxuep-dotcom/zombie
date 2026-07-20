import * as Phaser from 'phaser'

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene')
  }

  create(): void {
    this.game.events.emit('ui:mode', 'boot')
    this.registry.set('prototypeVersion', 'T1')
    this.scene.start('LoadingScene')
  }
}
