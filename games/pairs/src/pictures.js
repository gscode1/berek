// Simple pictures that differ in shape as well as in colour.
const picture = content => `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">${content}</svg>`
const petals = (count, colour) => Array.from({ length: count }, (_, i) => `<ellipse cx="50" cy="24" rx="13" ry="20" fill="${colour}" transform="rotate(${i * 360 / count} 50 48)"/>`).join('')

export const PICTURES = {
  sun: picture(`${Array.from({ length: 8 }, (_, i) => `<path d="M50 4l8 16H42z" fill="#f59f2c" transform="rotate(${i * 45} 50 50)"/>`).join('')}<circle cx="50" cy="50" r="26" fill="#ffcf4a"/>`),
  moon: picture('<path d="M62 8a43 43 0 1 0 28 62A36 36 0 0 1 62 8z" fill="#7b86d8"/>'),
  star: picture('<path d="M50 6l13 29 31 3-23 21 7 31-28-16-28 16 7-31L6 38l31-3z" fill="#ffc93c" stroke="#e09a12" stroke-width="3" stroke-linejoin="round"/>'),
  heart: picture('<path d="M50 90C-10 48 12 8 36 12c8 1 12 8 14 13 2-5 6-12 14-13 24-4 46 36-14 78z" fill="#e8536b"/>'),
  house: picture('<path d="M18 48h64v42H18z" fill="#f4d9a8"/><path d="M8 50L50 12l42 38z" fill="#c4513c"/><path d="M42 62h16v28H42z" fill="#7a4a2a"/>'),
  tree: picture('<path d="M44 66h12v28H44z" fill="#8a5a34"/><path d="M50 4l30 38H66l20 28H14l20-28H20z" fill="#3e9b5f"/>'),
  fish: picture('<path d="M66 50L94 26v48z" fill="#e8743b"/><ellipse cx="42" cy="50" rx="36" ry="25" fill="#ff9d4d"/><path d="M44 28q14 22 0 44" fill="none" stroke="#fff" stroke-width="6"/><circle cx="22" cy="44" r="5" fill="#222"/>'),
  apple: picture('<path d="M50 32c-10-10-38-8-36 22 2 24 20 42 36 34 16 8 34-10 36-34 2-30-26-32-36-22z" fill="#d8403a"/><path d="M50 32q0-16 8-22" stroke="#7a4a2a" stroke-width="6" fill="none"/><path d="M58 20q16-14 26-4-12 14-26 4z" fill="#58a849"/>'),
  flower: picture(`<path d="M50 50V96" stroke="#4d9a4a" stroke-width="7"/>${petals(6, '#e77fc0')}<circle cx="50" cy="48" r="13" fill="#ffd34d"/>`),
  boat: picture('<path d="M10 66h80L76 88H24z" fill="#8a4f2d"/><path d="M48 8v52H16z" fill="#f2f2f2" stroke="#aab" stroke-width="3"/><path d="M54 20v40h28z" fill="#4d8fd6"/>'),
  mushroom: picture('<path d="M38 52h24l5 36q-17 8-34 0z" fill="#f3e3c8"/><path d="M8 54Q12 10 50 10t42 44z" fill="#cf3f3a"/><circle cx="34" cy="34" r="7" fill="#fff"/><circle cx="58" cy="26" r="6" fill="#fff"/><circle cx="70" cy="43" r="7" fill="#fff"/>'),
  balloon: picture('<path d="M50 72q-8 12 2 24" stroke="#666" stroke-width="3" fill="none"/><ellipse cx="50" cy="38" rx="28" ry="33" fill="#8e5bd0"/><path d="M42 74h16l-8-8z" fill="#8e5bd0"/><ellipse cx="40" cy="26" rx="6" ry="10" fill="#c6a6ee"/>'),
  umbrella: picture('<path d="M50 46v36q0 12 12 10" stroke="#555" stroke-width="6" fill="none"/><path d="M6 52Q10 12 50 10q40 2 44 42-11-10-22 0-11-10-22 0-11-10-22 0-11-10-22 0z" fill="#2f9fb0"/>'),
  key: picture('<circle cx="30" cy="34" r="19" fill="none" stroke="#d69a1e" stroke-width="11"/><path d="M43 47l42 42M70 74l11-11M80 84l9-9" stroke="#d69a1e" stroke-width="10" stroke-linecap="round"/>'),
  cloud: picture('<path d="M26 78a20 20 0 0 1-2-40 27 27 0 0 1 51-6 23 23 0 0 1 1 46z" fill="#8fc3e8"/>'),
  car: picture('<path d="M6 54h12l12-24h34l16 24h14v22H6z" fill="#3f73c8"/><path d="M34 36h12v18H25zM52 36h9l12 18H52z" fill="#dff0ff"/><circle cx="28" cy="77" r="11" fill="#333"/><circle cx="72" cy="77" r="11" fill="#333"/>'),
}
