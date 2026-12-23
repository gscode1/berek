// The words, their kind, and a picture for each.
const COLOURS = {
  red: '#e0372e', blue: '#2f6fe0', yellow: '#ffd91f', green: '#35a045', black: '#1d1d1f', white: '#ffffff',
  orange: '#ff8a1c', pink: '#ff8fc0', brown: '#85522b', purple: '#8440b8',
}
const NUMBERS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
const FOOD = {
  apple: '<path d="M50 32c-10-10-38-8-36 22 2 24 20 42 36 34 16 8 34-10 36-34 2-30-26-32-36-22z" fill="#d8403a"/><path d="M50 32q0-16 8-22" stroke="#7a4a2a" stroke-width="6" fill="none"/><path d="M58 20q16-14 26-4-12 14-26 4z" fill="#58a849"/>',
  banana: '<path d="M22 12l10-3q-2 44 50 58l4 10Q22 84 22 12z" fill="#ffd93b" stroke="#d9a514" stroke-width="3" stroke-linejoin="round"/><path d="M22 12l10-3v-6h-8zM82 67l4 10 6-4z" fill="#6b4a1e"/>',
  milk: '<path d="M28 34L38 14h24l10 20v56H28z" fill="#f7fbff" stroke="#6c8fb8" stroke-width="4" stroke-linejoin="round"/><path d="M28 34h44M38 14h24" stroke="#6c8fb8" stroke-width="4"/><path d="M28 54h44v22H28z" fill="#5b9be0"/><path d="M50 57q9 11 0 16-9-5 0-16z" fill="#fff"/>',
  water: '<path d="M24 16h52l-7 74H31z" fill="#eef8ff" stroke="#7fa9c9" stroke-width="4" stroke-linejoin="round"/><path d="M28 40q11-7 22 0t22 0l-5 46H33z" fill="#5db4ec"/>',
}

/** Easiest first: a few of each kind, then the rest. */
const ORDER = ['red', 'one', 'apple', 'blue', 'two', 'banana', 'yellow', 'three', 'milk', 'green', 'four', 'water', 'black', 'five', 'white', 'six', 'orange', 'seven', 'pink', 'eight', 'brown', 'nine', 'purple', 'ten']
export const WORDS = Object.fromEntries(ORDER.map(word => [word, COLOURS[word] ? 'colours' : FOOD[word] ? 'food' : 'numbers']))

const dots = count => Array.from({ length: count }, (_, i) => {
  const row = Math.floor(i / 5)
  return `<circle cx="${14 + (i % 5) * 18}" cy="${count > 5 ? 38 + row * 26 : 50}" r="8" fill="#3a2447"/>`
}).join('')

export const picture = word => `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">${
  COLOURS[word] ? `<path d="M50 6q14 10 30 6 12 22 8 40 6 26-18 34-20 12-38 2-24-4-22-30-6-24 12-36 12-14 28-16z" fill="${COLOURS[word]}" stroke="#3a2447" stroke-width="3"/>`
    : FOOD[word] ?? `<rect x="2" y="${NUMBERS.indexOf(word) > 4 ? 22 : 34}" width="96" height="${NUMBERS.indexOf(word) > 4 ? 58 : 32}" rx="10" fill="#fff" stroke="#3a2447" stroke-width="3"/>${dots(NUMBERS.indexOf(word) + 1)}`}</svg>`
