import type { MessageCatalog, MessageValue } from '../messageTypes'

const preserveVariables = (value: string, transform: (chunk: string) => string): string => value
  .split(/(\{[a-zA-Z][\w-]*\})/g)
  .map((chunk) => chunk.startsWith('{') ? chunk : transform(chunk))
  .join('')

const mapMessage = (message: MessageValue, transform: (value: string) => string): MessageValue => typeof message === 'string'
  ? transform(message)
  : { one: transform(message.one), other: transform(message.other) }

export const createLongPseudo = (english: MessageCatalog): MessageCatalog => Object.fromEntries(
  Object.entries(english).map(([key, value]) => [key, mapMessage(value, (text) => preserveVariables(text, (chunk) => `⟦${chunk.replace(/[aeiou]/gi, '$&$&')}⟧`))]),
)

export const createRtlPseudo = (english: MessageCatalog): MessageCatalog => Object.fromEntries(
  Object.entries(english).map(([key, value]) => [key, mapMessage(value, (text) => preserveVariables(text, (chunk) => `‏⟪${[...chunk].reverse().join('')}⟫`))]),
)
