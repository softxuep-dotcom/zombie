export type MessageParams = Record<string, string | number>

export type PluralMessage = {
  one: string
  other: string
}

export type MessageValue = string | PluralMessage
export type MessageCatalog = Record<string, MessageValue>

export type LocaleDirection = 'ltr' | 'rtl'

export type LocaleDefinition = {
  tag: string
  direction: LocaleDirection
  name: string
  messages: MessageCatalog
}
