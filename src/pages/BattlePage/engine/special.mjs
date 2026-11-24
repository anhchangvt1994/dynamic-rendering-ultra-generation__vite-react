import { DAMAGE } from './special-damage.mjs'
import { STATUS } from './special-status.mjs'
import { EXTRA_DAMAGE, EXTRA_STATUS } from './special-extra.mjs'

/** Every move the engine plays by id. DAMAGE entries are rule hooks around the normal hit; STATUS entries replace the status handler. */
export const SPECIAL = { ...DAMAGE, ...STATUS, ...EXTRA_DAMAGE, ...EXTRA_STATUS }
