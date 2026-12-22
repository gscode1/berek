// The connection to the portal, and what the child owns between races.
import { connect } from 'sdk'
import { CHAR, SHOP } from './characters.js'

export const berek = await connect()

export const player = { char: 'monkey', hat: 'santa', glasses: '', kart: 'red', coins: 0, owned: ['hat:santa', 'kart:red'] }
restore(berek.saved)

/** Takes only what this version still has, because the save may come from another one. */
function restore(saved) {
  if (!saved || typeof saved !== 'object') return
  if (Object.hasOwn(CHAR, saved.char)) player.char = saved.char
  if (Number.isInteger(saved.coins) && saved.coins > 0) player.coins = saved.coins
  for (const kind in SHOP) {
    for (const { id } of SHOP[kind]) {
      const key = `${kind}:${id}`
      if (Array.isArray(saved.owned) && saved.owned.includes(key) && !player.owned.includes(key)) player.owned.push(key)
    }
    if (saved[kind] === '' && kind !== 'kart') player[kind] = ''
    else if (player.owned.includes(`${kind}:${saved[kind]}`)) player[kind] = saved[kind]
  }
}

export const earn = coins => (player.coins += coins)
export const savePlayer = () => berek.save(player).catch(error => console.warn(error.message))
