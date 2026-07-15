import type { LocaleDefinition } from './messageTypes'
import { EN_MESSAGES } from './locales/en'
import { createLongPseudo, createRtlPseudo } from './locales/pseudo'
import { ZH_HANS_MESSAGES } from './locales/zhHans'

export const LOCALES: readonly LocaleDefinition[] = [
  { tag: 'en', direction: 'ltr', name: 'English', messages: EN_MESSAGES },
  { tag: 'zh-Hans', direction: 'ltr', name: '简体中文', messages: ZH_HANS_MESSAGES },
  { tag: 'en-XA', direction: 'ltr', name: 'Long text test', messages: createLongPseudo(EN_MESSAGES) },
  { tag: 'ar-XB', direction: 'rtl', name: 'RTL layout test', messages: createRtlPseudo(EN_MESSAGES) },
]
