// Every move id the engine plays through special.mjs. The data generator clears `unsupported` for these; a test keeps this list and
// the registry identical.
import { SPECIAL } from './special.mjs'

export const HANDLED = Object.keys(SPECIAL)
