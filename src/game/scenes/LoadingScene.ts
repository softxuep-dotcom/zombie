import * as Phaser from 'phaser'
import { IMAGE_ASSETS } from '../assets/manifest'
import type { PlatformAdapter } from '../../platform/PlatformAdapter'

export class LoadingScene extends Phaser.Scene {
  constructor() {
    super('LoadingScene')
  }

  preload(): void {
    this.game.events.emit('ui:mode', 'loading')
    this.game.events.emit('ui:loading', 0)

    this.load.on(Phaser.Loader.Events.PROGRESS, (progress: number) => {
      this.game.events.emit('ui:loading', progress)
    })

    for (const asset of IMAGE_ASSETS) {
      this.load.svg(asset.key, asset.url)
    }
  }

  create(): void {
    this.game.events.emit('ui:loading', 1)
    const platform = this.registry.get('platformAdapter') as PlatformAdapter | undefined
    platform?.loadingFinished()
    this.scene.start('MenuScene')
  }
}
