const normalize = (tag: string): string | null => {
  try {
    return Intl.getCanonicalLocales(tag.replaceAll('_', '-'))[0] ?? null
  } catch {
    return null
  }
}

const candidatesFor = (tag: string): string[] => {
  const canonical = normalize(tag)
  if (!canonical) {
    return []
  }
  const locale = new Intl.Locale(canonical)
  const maximized = locale.maximize()
  const candidates = [canonical]
  if (locale.language && locale.script) {
    candidates.push(`${locale.language}-${locale.script}`)
  }
  if (maximized.language && maximized.script) {
    candidates.push(`${maximized.language}-${maximized.script}`)
  }
  if (locale.language) {
    candidates.push(locale.language)
  }
  return [...new Set(candidates)]
}

export const resolveLocale = (
  requested: readonly string[],
  supported: readonly string[],
  fallback = 'en',
): string => {
  const supportedByCanonical = new Map<string, string>()
  for (const tag of supported) {
    const canonical = normalize(tag)
    if (canonical) {
      supportedByCanonical.set(canonical.toLowerCase(), tag)
    }
  }

  for (const tag of requested) {
    for (const candidate of candidatesFor(tag)) {
      const match = supportedByCanonical.get(candidate.toLowerCase())
      if (match) {
        return match
      }
    }
  }
  return supported.includes(fallback) ? fallback : supported[0] ?? fallback
}
