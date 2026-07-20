import type * as Phaser from 'phaser'

export type CommercialBreakResult = 'completed' | 'unavailable' | 'error'
export type RewardedBreakResult = 'rewarded' | 'unavailable' | 'error'
export type RewardSize = 'small' | 'medium' | 'large'

export interface PlatformAdapter {
  readonly kind: 'local' | 'poki'
  attachGame(game: Phaser.Game): void
  loadingFinished(): void
  gameplayStart(): void
  gameplayStop(): void
  commercialBreak(): Promise<CommercialBreakResult>
  rewardedBreak(size?: RewardSize): Promise<RewardedBreakResult>
  movePill(topPercent: number, topPx: number): void
  setAdStateListener(listener: (active: boolean) => void): () => void
}

export abstract class BasePlatformAdapter implements PlatformAdapter {
  abstract readonly kind: 'local' | 'poki'

  private loadingReported = false
  private gameplayActive = false
  private adActive = false
  private readonly adStateListeners = new Set<(active: boolean) => void>()

  attachGame(_game: Phaser.Game): void {}

  loadingFinished(): void {
    if (this.loadingReported) return
    this.loadingReported = true
    this.onLoadingFinished()
  }

  gameplayStart(): void {
    if (this.gameplayActive) return
    this.gameplayActive = true
    this.onGameplayStart()
  }

  gameplayStop(): void {
    if (!this.gameplayActive) return
    this.gameplayActive = false
    this.onGameplayStop()
  }

  async commercialBreak(): Promise<CommercialBreakResult> {
    this.gameplayStop()
    return this.runDuringAd(() => this.onCommercialBreak(), 'error')
  }

  async rewardedBreak(size: RewardSize = 'medium'): Promise<RewardedBreakResult> {
    this.gameplayStop()
    return this.runDuringAd(() => this.onRewardedBreak(size), 'error')
  }

  movePill(topPercent: number, topPx: number): void {
    this.onMovePill(Math.min(50, Math.max(0, topPercent)), Math.round(topPx))
  }

  setAdStateListener(listener: (active: boolean) => void): () => void {
    this.adStateListeners.add(listener)
    return () => this.adStateListeners.delete(listener)
  }

  protected abstract onLoadingFinished(): void
  protected abstract onGameplayStart(): void
  protected abstract onGameplayStop(): void
  protected abstract onCommercialBreak(): Promise<CommercialBreakResult>
  protected abstract onRewardedBreak(size: RewardSize): Promise<RewardedBreakResult>
  protected abstract onMovePill(topPercent: number, topPx: number): void

  private async runDuringAd<T>(request: () => Promise<T>, fallback: T): Promise<T> {
    if (this.adActive) return fallback
    this.adActive = true
    this.emitAdState(true)
    try {
      return await request()
    } catch {
      return fallback
    } finally {
      this.adActive = false
      this.emitAdState(false)
    }
  }

  private emitAdState(active: boolean): void {
    for (const listener of this.adStateListeners) listener(active)
  }
}
