import {
  BasePlatformAdapter,
  type CommercialBreakResult,
  type RewardedBreakResult,
  type RewardSize,
} from './PlatformAdapter'

export type LocalAdapterOptions = {
  commercialResult?: CommercialBreakResult
  rewardedResult?: RewardedBreakResult
  delayMs?: number
}

export class LocalAdapter extends BasePlatformAdapter {
  readonly kind = 'local' as const
  readonly events: string[] = []

  constructor(private readonly options: LocalAdapterOptions = {}) {
    super()
  }

  protected onLoadingFinished(): void { this.events.push('loading-finished') }
  protected onGameplayStart(): void { this.events.push('gameplay-start') }
  protected onGameplayStop(): void { this.events.push('gameplay-stop') }

  protected async onCommercialBreak(): Promise<CommercialBreakResult> {
    this.events.push('commercial-break')
    await this.delay()
    if (this.options.commercialResult === 'error') throw new Error('Simulated commercial failure')
    return this.options.commercialResult ?? 'unavailable'
  }

  protected async onRewardedBreak(size: RewardSize): Promise<RewardedBreakResult> {
    this.events.push(`rewarded-break:${size}`)
    await this.delay()
    if (this.options.rewardedResult === 'error') throw new Error('Simulated rewarded failure')
    return this.options.rewardedResult ?? 'unavailable'
  }

  protected onMovePill(topPercent: number, topPx: number): void {
    this.events.push(`move-pill:${topPercent}:${topPx}`)
  }

  private async delay(): Promise<void> {
    const delayMs = Math.max(0, this.options.delayMs ?? 0)
    if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs))
  }
}
