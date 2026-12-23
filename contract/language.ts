// Language tags and how they are matched (section 4 of docs/contract.md). No browser needed.

/** A BCP 47 tag in its usual form, such as "en", "pt-BR" or "zh-Hant". */
export function isLanguage(tag: unknown): tag is string {
  if (typeof tag !== 'string' || !/^[a-z]{2,3}(-|$)/.test(tag)) return false
  try {
    return Intl.getCanonicalLocales(tag)[0] === tag
  } catch {
    return false
  }
}

const written = (tag: string) => {
  const { language, script } = new Intl.Locale(tag).maximize()
  return `${language}-${script}`
}

/** The offered language somebody who wants `tag` can read: the same one, or a variant in the same script. */
export const fitting = (tag: string, offered: string[]): string | undefined =>
  isLanguage(tag) ? offered.find(other => other === tag) ?? offered.find(other => isLanguage(other) && written(other) === written(tag)) : undefined

/** The best offered language for a list of wishes, or else the first one offered. */
export function choose(wanted: string[], offered: string[]): string | undefined {
  for (const tag of wanted) {
    const found = fitting(tag, offered)
    if (found) return found
  }
  return offered[0]
}
