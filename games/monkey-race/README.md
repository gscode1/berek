# Świąteczny wyścig

A kart race for children who learn their first English words. The interface is Polish.

## Voice recordings

The game speaks with the voice of the device until it has recordings. A recording is one MP3 per
sentence in `assets/voice/`, named in small letters with dashes: "Merry Christmas!" is
`merry-christmas.mp3`. A text with one missing sentence is spoken by the device, so record in groups:

- Words: apple, banana, milk, water, red, yellow, green, blue, two, three, four, five
- Race: Yes! · Jump! · Oops! · Watch out! · Three! · Two! · One! · Go! · You win! · Good job!
- Surprises: Snow! · A star! · A present! · Merry Christmas! · Ho ho ho! · Hello!
- Drivers and shop: the `en` names in `src/characters.js`

Speak slowly and clearly, cut the silence at both ends, and use mono at 64 kbit/s. Add a credit for
`assets/voice/` to `game.json`.
