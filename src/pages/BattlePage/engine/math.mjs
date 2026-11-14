// Fixed-point maths copied from Pokémon Showdown's battle.modify / chainModify (numerators are over 4096).
export const ONE = 4096

/** value × num/4096, rounding half down. */
export const mod4096 = (value, num) => Math.floor((Math.floor(value * num) + 2047) / ONE)

/** Combine several 4096-based numerators into one (a single rounding per step). */
export const chain = (nums) => nums.reduce((m, n) => Math.floor((m * n + 2048) / ONE), ONE)

export const stageMult = (s) => (s >= 0 ? (2 + s) / 2 : 2 / (2 - s))
export const applyStage = (stat, s) => (s >= 0 ? Math.floor((stat * (2 + s)) / 2) : Math.floor((stat * 2) / (2 - s)))
export const accStageMult = (s) => (s >= 0 ? (3 + s) / 3 : 3 / (3 - s))
