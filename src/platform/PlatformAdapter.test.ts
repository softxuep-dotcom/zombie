import { describe, expect, it, vi } from 'vitest'
import { LocalAdapter } from './LocalAdapter'
import { PokiAdapter, type PokiPluginPort } from './PokiAdapter'

const createPlugin = (rewarded = true): PokiPluginPort => ({
  hasAdblock: false,
  gameLoadingFinished: vi.fn(),
  gameplayStart: vi.fn(),
  gameplayStop: vi.fn(),
  commercialBreak: vi.fn(async () => undefined),
  rewardedBreak: vi.fn(async () => rewarded),
  movePill: vi.fn(),
})

describe('platform lifecycle adapters', () => {
  it('deduplicates loading, gameplay start, and gameplay stop events', () => {
    const local = new LocalAdapter()
    local.loadingFinished()
    local.loadingFinished()
    local.gameplayStop()
    local.gameplayStart()
    local.gameplayStart()
    local.gameplayStop()
    local.gameplayStop()
    expect(local.events).toEqual(['loading-finished', 'gameplay-start', 'gameplay-stop'])
  })

  it('does not start gameplay when the Poki plugin attaches or loading finishes', () => {
    const plugin = createPlugin()
    const adapter = new PokiAdapter(plugin)
    adapter.loadingFinished()
    expect(plugin.gameLoadingFinished).toHaveBeenCalledOnce()
    expect(plugin.gameplayStart).not.toHaveBeenCalled()
    adapter.gameplayStart()
    adapter.gameplayStart()
    expect(plugin.gameplayStart).toHaveBeenCalledOnce()
  })

  it('stops gameplay and restores the interruption gate for every ad outcome', async () => {
    const local = new LocalAdapter({ rewardedResult: 'rewarded', commercialResult: 'error' })
    const states: boolean[] = []
    local.setAdStateListener((active) => states.push(active))
    local.gameplayStart()
    expect(await local.commercialBreak()).toBe('error')
    expect(await local.rewardedBreak('large')).toBe('rewarded')
    expect(local.events).toEqual([
      'gameplay-start', 'gameplay-stop', 'commercial-break', 'rewarded-break:large',
    ])
    expect(states).toEqual([true, false, true, false])
  })

  it('maps Poki rewarded success, unavailable ads, and promise errors safely', async () => {
    const successPlugin = createPlugin(true)
    const success = new PokiAdapter(successPlugin)
    expect(await success.rewardedBreak()).toBe('rewarded')

    const unavailablePlugin = createPlugin(false)
    unavailablePlugin.hasAdblock = true
    const unavailable = new PokiAdapter(unavailablePlugin)
    expect(await unavailable.commercialBreak()).toBe('unavailable')
    expect(await unavailable.rewardedBreak()).toBe('unavailable')

    const errorPlugin = createPlugin()
    errorPlugin.rewardedBreak = vi.fn(async () => { throw new Error('sdk failure') })
    const error = new PokiAdapter(errorPlugin)
    const states: boolean[] = []
    error.setAdStateListener((active) => states.push(active))
    expect(await error.rewardedBreak()).toBe('error')
    expect(states).toEqual([true, false])
  })
})
