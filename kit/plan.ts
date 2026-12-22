import type { ItemStatus } from '../sdk/protocol.ts'

export interface PlanOptions {
  /** Questions in the round. */
  size?: number
  /** Largest part of the round given to difficult items. */
  difficultShare?: number
  /** New items are added only while fewer than this many still need work now. */
  maxUnfinished?: number
  random?: () => number
}

export function shuffle<T>(list: readonly T[], random: () => number = Math.random): T[] {
  const result = [...list]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[result[i], result[j]] = [result[j]!, result[i]!]
  }
  return result
}

/**
 * Chooses the items for a round, in the order to ask them.
 * `items` lists everything the game can ask, easiest first. `status` comes from `portal.items()`.
 */
export function plan(items: readonly string[], status: Record<string, ItemStatus>, options: PlanOptions = {}): string[] {
  const { size = 10, difficultShare = 0.5, maxUnfinished = 8, random = Math.random } = options
  if (!items.length) return []
  const is = (item: string, state: ItemStatus['state']) => status[item]?.state === state
  const mixed = (test: (item: string) => boolean) => shuffle(items.filter(test), random)

  const known = mixed(item => is(item, 'known'))
  const learning = mixed(item => is(item, 'learning'))
  const first = known[0] ?? learning[0] ?? items.find(item => !status[item]) ?? items[0]!

  const chosen = [first]
  const add = (candidates: string[], limit = size) => {
    for (const item of candidates) {
      if (chosen.length >= size || limit <= 0) return
      if (chosen.includes(item)) continue
      chosen.push(item)
      limit--
    }
  }

  add(mixed(item => is(item, 'difficult')), Math.floor(size * difficultShare))
  add(mixed(item => !is(item, 'difficult') && (status[item]?.due || status[item]?.missed) === true))
  // An item answered correctly has to wait for its review day. It must not hold up a child who is ready for more.
  const unfinished = items.filter(item => is(item, 'difficult') || (is(item, 'learning') && (status[item]!.due || status[item]!.missed))).length
  const newInFirst = status[first] ? 0 : 1
  add(items.filter(item => !status[item]), maxUnfinished - unfinished - newInFirst)
  add(learning)
  add(known)

  // A short list of items is asked more than once, but difficult ones keep to their share.
  const easier = chosen.filter(item => !is(item, 'difficult'))
  const repeatable = easier.length > 1 ? easier : chosen
  const rest = chosen.slice(1)
  for (let i = 0; rest.length + 1 < size; i++) rest.push(repeatable[i % repeatable.length]!)
  return spread(first, shuffle(rest, random))
}

/** Reorders `rest` so that no item follows itself, as far as that is possible. */
function spread(first: string, rest: string[]): string[] {
  const result = [first]
  while (rest.length) {
    const last = result.at(-1)
    const count = (item: string) => rest.filter(other => other === item).length
    const other = rest.filter(item => item !== last)
    // The most frequent item must go first once it fills half of what is left.
    const crowded = other.find(item => count(item) * 2 > rest.length)
    const next = crowded ?? other[0] ?? rest[0]!
    rest.splice(rest.indexOf(next), 1)
    result.push(next)
  }
  return result
}

/**
 * Brings a missed item back `gap` questions after position `index`.
 * Makes `queue` one longer and returns true, or returns false if the item is already waiting later in the round.
 */
export function retry(queue: string[], index: number, gap = 3): boolean {
  const item = queue[index]
  if (item === undefined || queue.indexOf(item, index + 1) !== -1) return false
  queue.splice(Math.min(index + gap, queue.length), 0, item)
  return true
}
