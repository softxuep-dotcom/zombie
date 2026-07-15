import Phaser from 'phaser'
import { PokiPlugin } from '@poki/phaser-3'
import { BootScene } from '../game/scenes/BootScene'
import { LoadingScene } from '../game/scenes/LoadingScene'
import { MenuScene } from '../game/scenes/MenuScene'
import { PlayScene } from '../game/scenes/PlayScene'
import { I18nService } from '../localization/I18nService'
import { LOCALES } from '../localization/config'
import { SaveService } from '../save/SaveService'
import { LocalAdapter } from '../platform/LocalAdapter'
import { PokiAdapter } from '../platform/PokiAdapter'
import type { PlatformAdapter } from '../platform/PlatformAdapter'
import { GameShell } from './GameShell'

export function bootstrap(): Phaser.Game {
  const root = document.querySelector<HTMLDivElement>('#app')

  if (!root) {
    throw new Error('Missing #app mount element')
  }

  const saveService = new SaveService(window.localStorage)
  const debugParams = new URLSearchParams(window.location.search)
  const usePoki = import.meta.env.PROD && import.meta.env.VITE_PLATFORM !== 'local'
  const platformAdapter: PlatformAdapter = usePoki
    ? new PokiAdapter()
    : new LocalAdapter({
        commercialResult: debugParams.get('pokiCommercial') === 'success' ? 'completed' : debugParams.get('pokiCommercial') === 'error' ? 'error' : 'unavailable',
        rewardedResult: debugParams.get('pokiReward') === 'success' ? 'rewarded' : debugParams.get('pokiReward') === 'error' ? 'error' : 'unavailable',
        delayMs: debugParams.has('pokiDelay') ? 350 : 0,
      })
  const i18n = new I18nService({
    locales: LOCALES,
    requestedLocales: [...navigator.languages, navigator.language],
    storage: {
      getItem: () => saveService.getLocale(),
      setItem: (_key, locale) => saveService.setLocale(locale),
    },
    documentElement: document.documentElement,
  })
  const shell = new GameShell(root, import.meta.env.DEV, i18n, saveService, platformAdapter)

  window.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === ' ') event.preventDefault()
  })
  window.addEventListener('wheel', (event) => event.preventDefault(), { passive: false })

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: shell.canvasHostId,
    backgroundColor: '#071820',
    transparent: false,
    antialias: true,
    render: {
      pixelArt: false,
      roundPixels: false,
      powerPreference: 'high-performance',
    },
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.NO_CENTER,
      width: window.innerWidth,
      height: window.innerHeight,
    },
    input: {
      activePointers: 2,
      touch: {
        capture: true,
      },
    },
    plugins: usePoki ? {
      global: [{
        plugin: PokiPlugin,
        key: 'poki',
        start: true,
        data: { autoCommercialBreak: false },
      }],
    } : undefined,
    scene: [BootScene, LoadingScene, MenuScene, PlayScene],
    callbacks: {
      preBoot: (bootingGame) => {
        bootingGame.registry.set('saveService', saveService)
        bootingGame.registry.set('platformAdapter', platformAdapter)
        platformAdapter.attachGame(bootingGame)
        shell.attachGame(bootingGame)
      },
    },
  })

  return game
}
