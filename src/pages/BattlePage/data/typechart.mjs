// Gen 9 type chart (no Stellar). Rows = attacking type, columns = defending type, in TYPES order.
// '.' neutral · 'h' resisted (×0.5) · '2' super effective · '0' immune.
export const TYPES = [
  'normal', 'fire', 'water', 'electric', 'grass', 'ice', 'fighting', 'poison', 'ground',
  'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy',
]
const ROWS = {
  normal:   '. . . . . . . . . . . . h 0 . . h .',
  fire:     '. h h . 2 2 . . . . . 2 h . h . 2 .',
  water:    '. 2 h . h . . . 2 . . . 2 . h . . .',
  electric: '. . 2 h h . . . 0 2 . . . . h . . .',
  grass:    '. h 2 . h . . h 2 h . h 2 . h . h .',
  ice:      '. h h . 2 h . . 2 2 . . . . 2 . h .',
  fighting: '2 . . . . 2 . h . h h h 2 0 . 2 2 h',
  poison:   '. . . . 2 . . h h . . . h h . . 0 2',
  ground:   '. 2 . 2 h . . 2 . 0 . h 2 . . . 2 .',
  flying:   '. . . h 2 . 2 . . . . 2 h . . . h .',
  psychic:  '. . . . . . 2 2 . . h . . . . 0 h .',
  bug:      '. h . . 2 . h h . h 2 . . h . 2 h h',
  rock:     '. 2 . . . 2 h . h 2 . 2 . . . . h .',
  ghost:    '0 . . . . . . . . . 2 . . 2 . h . .',
  dragon:   '. . . . . . . . . . . . . . 2 . h 0',
  dark:     '. . . . . . h . . . 2 . . 2 . h . h',
  steel:    '. h h h . 2 . . . . . . 2 . . . h 2',
  fairy:    '. h . . . . 2 h . . . . . . 2 2 h .',
}
const VALUE = { '.': 1, h: 0.5, 2: 2, 0: 0 }
export const TYPE_CHART = Object.fromEntries(
  TYPES.map((atk) => [atk, Object.fromEntries(ROWS[atk].split(' ').map((c, i) => [TYPES[i], VALUE[c]]))])
)
