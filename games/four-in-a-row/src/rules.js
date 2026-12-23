// The rules and the computer player. Cells are 0, 1 or 2, row by row from the top.
export const COLUMNS = 7
export const ROWS = 6

/** Every possible line of four. */
const LINES = []
for (let row = 0; row < ROWS; row++) for (let column = 0; column < COLUMNS; column++)
  for (const [x, y] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const [endX, endY] = [column + 3 * x, row + 3 * y]
    if (endX < COLUMNS && endY >= 0 && endY < ROWS) LINES.push([0, 1, 2, 3].map(i => (row + i * y) * COLUMNS + column + i * x))
  }

/** The lowest empty cell of a column, or -1. */
export function free(cells, column) {
  for (let row = ROWS - 1; row >= 0; row--) if (!cells[row * COLUMNS + column]) return row * COLUMNS + column
  return -1
}

export const winner = cells => LINES.find(([a, b, c, d]) => cells[a] && cells[a] === cells[b] && cells[a] === cells[c] && cells[a] === cells[d])

function value(cells, player) {
  let sum = 0
  for (const line of LINES) {
    let own = 0
    let other = 0
    for (const cell of line) if (cells[cell] === player) own++; else if (cells[cell]) other++
    if (!other) sum += [0, 1, 4, 16, 0][own]
    if (!own) sum -= [0, 1, 4, 16, 0][other]
  }
  return sum
}

/** How good the position is for `player`, who moves next, looking `depth` moves ahead. */
function search(cells, player, depth, low, high) {
  if (winner(cells)) return -10_000 - depth // the other one has just won
  if (depth === 0) return value(cells, player)
  let found = -Infinity
  for (const column of [3, 2, 4, 1, 5, 0, 6]) {
    const cell = free(cells, column)
    if (cell < 0) continue
    cells[cell] = player
    found = Math.max(found, -search(cells, 3 - player, depth - 1, -high, -Math.max(low, found)))
    cells[cell] = 0
    if (found >= high) break
  }
  return found === -Infinity ? 0 : found
}

/** The column to play. Moves that are about as good are chosen by chance, so no two games are the same. */
export function best(board, player, depth) {
  const cells = [...board]
  const rated = []
  for (let column = 0; column < COLUMNS; column++) {
    const cell = free(cells, column)
    if (cell < 0) continue
    cells[cell] = player
    rated.push({ column, value: -search(cells, 3 - player, depth, -Infinity, Infinity) })
    cells[cell] = 0
  }
  const top = Math.max(...rated.map(move => move.value))
  const good = rated.filter(move => move.value >= top - (depth > 1 ? 1 : 12))
  return good[Math.floor(Math.random() * good.length)].column
}
