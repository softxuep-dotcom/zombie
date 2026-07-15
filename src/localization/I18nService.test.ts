import { describe, expect, it } from 'vitest'
import { ENEMY_DEFINITIONS } from '../game/data/enemies/enemyDefinitions'
import { SKILL_DEFINITIONS, SYNERGY_DEFINITIONS, UTILITY_DEFINITIONS } from '../game/data/skills/skillDefinitions'
import { MVP_WAVES } from '../game/data/waves/mvpWaves'
import { WORKSHOP_NODES } from '../save/workshopDefinitions'
import { I18nService, LOCALE_STORAGE_KEY, validateMessageCompleteness } from './I18nService'
import { LOCALES } from './config'
import { EN_MESSAGES } from './locales/en'
import { resolveLocale } from './localeResolver'

describe('locale resolution', () => {
  it('uses the first supported browser locale and reduces regional tags', () => {
    expect(resolveLocale(['fr-CA', 'zh-CN', 'en-US'], ['en', 'zh-Hans'])).toBe('zh-Hans')
    expect(resolveLocale(['es-MX'], ['en', 'zh-Hans'])).toBe('en')
  })

  it('prefers a saved choice and survives storage failures', () => {
    const documentElement = { lang: '', dir: '' }
    const savedStorage = {
      getItem: (key: string) => key === LOCALE_STORAGE_KEY ? 'zh-Hans' : null,
      setItem: () => undefined,
    }
    const service = new I18nService({ locales: LOCALES, requestedLocales: ['en'], storage: savedStorage, documentElement })
    expect(service.locale).toBe('zh-Hans')
    expect(documentElement).toEqual({ lang: 'zh-Hans', dir: 'ltr' })

    const brokenStorage = {
      getItem: () => { throw new Error('blocked') },
      setItem: () => { throw new Error('blocked') },
    }
    const session = new I18nService({ locales: LOCALES, requestedLocales: ['en'], storage: brokenStorage, documentElement })
    expect(session.setLocale('ar-XB')).toBe(true)
    expect(session.locale).toBe('ar-XB')
    expect(documentElement.dir).toBe('rtl')
  })
})

describe('I18nService messages', () => {
  it('falls back to English per key and formats variables and plurals', () => {
    const service = new I18nService({ locales: LOCALES, requestedLocales: ['zh-CN'] })
    expect(service.t('skill.kinetic-core-rivet.title')).toBe('Heavy Rivets')
    expect(service.t('hud.threatCount', { count: 1 })).toBe('1 threat')
    expect(service.t('hud.threatCount', { count: 4 })).toBe('4 threats')
    expect(service.t('missing.key')).toBe('Unavailable')
  })

  it('updates subscribers without touching application state', () => {
    const service = new I18nService({ locales: LOCALES, requestedLocales: ['en'] })
    let updates = 0
    service.subscribe(() => { updates += 1 })
    expect(service.setLocale('zh-Hans')).toBe(true)
    expect(service.t('menu.start')).toBe('进入阵地')
    expect(updates).toBe(1)
  })

  it('keeps the English source catalog complete for all content definitions', () => {
    const keys = [
      ...SKILL_DEFINITIONS.flatMap((definition) => [definition.titleKey, definition.descriptionKey]),
      ...UTILITY_DEFINITIONS.flatMap((definition) => [definition.titleKey, definition.descriptionKey]),
      ...SYNERGY_DEFINITIONS.flatMap((definition) => [definition.titleKey, definition.descriptionKey]),
      ...Object.values(ENEMY_DEFINITIONS).map((definition) => definition.titleKey),
      ...MVP_WAVES.map((definition) => definition.titleKey),
      ...WORKSHOP_NODES.flatMap((definition) => [definition.titleKey, definition.descriptionKey]),
      'wave.test.title',
    ]
    expect(validateMessageCompleteness(EN_MESSAGES, keys)).toEqual([])
  })
})
