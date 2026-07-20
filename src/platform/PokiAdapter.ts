import type * as Phaser from 'phaser'
import {
  BasePlatformAdapter,
  type CommercialBreakResult,
  type RewardedBreakResult,
  type RewardSize,
} from './PlatformAdapter'

type RewardedBreakParams = { size: RewardSize; onStart?: () => void }

export type PokiPluginPort = {
  init?: () => Promise<void>
  gameLoadingFinished: () => void
  gameplayStart: () => void
  gameplayStop: () => void
  commercialBreak: (onStart?: () => void) => Promise<void>
  rewardedBreak: (params?: RewardedBreakParams) => Promise<boolean>
  movePill: (topPercent: number, topPx: number) => void
  hasAdblock?: boolean
}

declare global {
  interface Window {
    PokiSDK?: PokiPluginPort
  }
}

const POKI_SDK_URL = 'https://game-cdn.poki.com/scripts/v2/poki-sdk.js'

const loadPokiSdk = async (): Promise<PokiPluginPort | undefined> => {
  if (typeof window === 'undefined') return undefined
  if (window.PokiSDK) return window.PokiSDK

  await new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${POKI_SDK_URL}"]`)
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener('error', () => reject(new Error('Poki SDK failed to load')), { once: true })
      return
    }

    const script = document.createElement('script')
    script.src = POKI_SDK_URL
    script.async = true
    script.addEventListener('load', () => resolve(), { once: true })
    script.addEventListener('error', () => reject(new Error('Poki SDK failed to load')), { once: true })
    document.head.append(script)
  })

  return window.PokiSDK
}

export class PokiAdapter extends BasePlatformAdapter {
  readonly kind = 'poki' as const
  private readonly ready: Promise<PokiPluginPort | undefined>
  private readonly immediate?: PokiPluginPort

  constructor(plugin?: PokiPluginPort) {
    super()
    this.immediate = plugin
    this.ready = plugin
      ? Promise.resolve(plugin)
      : loadPokiSdk().then(async (sdk) => {
          if (!sdk) return undefined
          try {
            await sdk.init?.()
          } catch {
            // Poki requires games to continue even when SDK initialization fails.
          }
          return sdk
        }).catch(() => undefined)
  }

  override attachGame(_game: Phaser.Game): void {}

  protected onLoadingFinished(): void {
    if (this.immediate) this.immediate.gameLoadingFinished()
    else void this.ready.then((sdk) => sdk?.gameLoadingFinished())
  }

  protected onGameplayStart(): void {
    if (this.immediate) this.immediate.gameplayStart()
    else void this.ready.then((sdk) => sdk?.gameplayStart())
  }

  protected onGameplayStop(): void {
    if (this.immediate) this.immediate.gameplayStop()
    else void this.ready.then((sdk) => sdk?.gameplayStop())
  }

  protected async onCommercialBreak(): Promise<CommercialBreakResult> {
    const sdk = await this.ready
    if (!sdk) return 'unavailable'
    await sdk.commercialBreak()
    return sdk.hasAdblock ? 'unavailable' : 'completed'
  }

  protected async onRewardedBreak(size: RewardSize): Promise<RewardedBreakResult> {
    const sdk = await this.ready
    if (!sdk) return 'unavailable'
    const params: RewardedBreakParams = { size }
    const rewarded = await sdk.rewardedBreak(params)
    return rewarded ? 'rewarded' : 'unavailable'
  }

  protected onMovePill(topPercent: number, topPx: number): void {
    if (this.immediate) this.immediate.movePill(topPercent, topPx)
    else void this.ready.then((sdk) => sdk?.movePill(topPercent, topPx))
  }
}
