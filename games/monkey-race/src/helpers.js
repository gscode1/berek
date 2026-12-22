export const $ = id => document.getElementById(id)
export const esc = text => String(text).replace(/[&<>"']/g, character => `&#${character.charCodeAt(0)};`)
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
export const clamp = (value, low, high) => Math.max(low, Math.min(high, value))
export const pick = list => list[Math.floor(Math.random() * list.length)]
export function shuffle(list) {
  const result = [...list]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}
