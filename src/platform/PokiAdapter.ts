import type Phaser from 'phaser'
import type { PokiPlugin, RewardedBreakParams } from '@poki/phaser-3'
import {
  BasePlatformAdapter,
  type CommercialBreakResult,
  type RewardedBreakResult,
  type RewardSize,
} from './PlatformAdapter'

export type PokiPluginPort = Pick<PokiPlugin,
  'gameLoadingFinished' | 'gameplayStart' | 'gameplayStop' | 'commercialBreak' | 'rewardedBreak' | 'movePill' | 'hasAdblock'>

export class PokiAdapter extends BasePlatformAdapter {
  readonly kind = 'poki' as const

  constructor(private plugin?: PokiPluginPort) {
    super()
  }

  override attachGame(game: Phaser.Game): void {
    this.plugin = game.plugins.get('poki') as unknown as PokiPluginPort
  }

  protected onLoadingFinished(): void { this.plugin?.gameLoadingFinished() }
  protected onGameplayStart(): void { this.plugin?.gameplayStart() }
  protected onGameplayStop(): void { this.plugin?.gameplayStop() }

  protected async onCommercialBreak(): Promise<CommercialBreakResult> {
    if (!this.plugin) return 'unavailable'
    await this.plugin.commercialBreak()
    return this.plugin.hasAdblock ? 'unavailable' : 'completed'
  }

  protected async onRewardedBreak(size: RewardSize): Promise<RewardedBreakResult> {
    if (!this.plugin) return 'unavailable'
    const params: RewardedBreakParams = { size }
    const rewarded = await this.plugin.rewardedBreak(params)
    return rewarded ? 'rewarded' : 'unavailable'
  }

  protected onMovePill(topPercent: number, topPx: number): void {
    this.plugin?.movePill(topPercent, topPx)
  }
}
