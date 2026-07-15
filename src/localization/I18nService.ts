import { resolveLocale } from './localeResolver'
import type { LocaleDefinition, MessageCatalog, MessageParams, MessageValue } from './messageTypes'

export const LOCALE_STORAGE_KEY = 'fogline.settings.locale'

type I18nOptions = {
  locales: readonly LocaleDefinition[]
  requestedLocales?: readonly string[]
  storage?: Pick<Storage, 'getItem' | 'setItem'>
  documentElement?: Pick<HTMLElement, 'lang' | 'dir'>
}

const interpolate = (template: string, params: MessageParams): string => template.replace(
  /\{([a-zA-Z][\w-]*)\}/g,
  (_match, name: string) => String(params[name] ?? ''),
)

export class I18nService {
  private readonly locales = new Map<string, LocaleDefinition>()
  private readonly fallback: LocaleDefinition
  private readonly storage?: Pick<Storage, 'getItem' | 'setItem'>
  private readonly documentElement?: Pick<HTMLElement, 'lang' | 'dir'>
  private readonly listeners = new Set<() => void>()
  private current: LocaleDefinition

  constructor(options: I18nOptions) {
    for (const locale of options.locales) {
      this.locales.set(locale.tag, locale)
    }
    const fallback = this.locales.get('en')
    if (!fallback) {
      throw new Error('English locale is required')
    }
    this.fallback = fallback
    this.storage = options.storage
    this.documentElement = options.documentElement

    let saved: string | null = null
    try {
      saved = this.storage?.getItem(LOCALE_STORAGE_KEY) ?? null
    } catch {
      saved = null
    }
    const supported = [...this.locales.keys()]
    const requested = saved && this.locales.has(saved) ? [saved] : options.requestedLocales ?? []
    this.current = this.locales.get(resolveLocale(requested, supported)) ?? fallback
    this.syncDocument()
  }

  get locale(): string {
    return this.current.tag
  }

  get direction(): 'ltr' | 'rtl' {
    return this.current.direction
  }

  get availableLocales(): readonly LocaleDefinition[] {
    return [...this.locales.values()]
  }

  t(key: string, params: MessageParams = {}): string {
    const currentMessage = this.current.messages[key]
    const message = currentMessage ?? this.fallback.messages[key]
    if (message === undefined) {
      return this.fallback.messages['ui.missing'] as string
    }
    return interpolate(this.pickPlural(message, params, currentMessage === undefined ? this.fallback.tag : this.current.tag), params)
  }

  number(value: number, options?: Intl.NumberFormatOptions): string {
    return new Intl.NumberFormat(this.current.tag, options).format(value)
  }

  setLocale(tag: string): boolean {
    const locale = this.locales.get(tag)
    if (!locale) {
      return false
    }
    this.current = locale
    this.syncDocument()
    try {
      this.storage?.setItem(LOCALE_STORAGE_KEY, tag)
    } catch {
      // Current-session switching remains valid when storage is unavailable.
    }
    for (const listener of this.listeners) {
      listener()
    }
    return true
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private pickPlural(message: MessageValue, params: MessageParams, locale: string): string {
    if (typeof message === 'string') {
      return message
    }
    const count = Number(params.count ?? 0)
    const rule = new Intl.PluralRules(locale).select(count)
    return rule === 'one' ? message.one : message.other
  }

  private syncDocument(): void {
    if (this.documentElement) {
      this.documentElement.lang = this.current.tag
      this.documentElement.dir = this.current.direction
    }
  }
}

export const validateMessageCompleteness = (
  catalog: MessageCatalog,
  requiredKeys: readonly string[],
): string[] => requiredKeys.filter((key) => catalog[key] === undefined)
