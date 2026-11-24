import { memo } from 'react'
import { staticChain } from '../sprites.mjs'
import Fitted from './Fitted'

export type Anim = 'cast' | 'hit' | 'dodge' | 'faint' | undefined

/** The portrait square. Official artwork mostly faces left, so your side is mirrored to face the opponent. */
const Avatar = memo(function Avatar({ species, name, anim, down, first, flip }: { species: number; name: string; anim?: Anim; down: boolean; first: boolean; flip: boolean }) {
  return (
    <div className="bt-card" data-anim={anim} data-down={down} data-first={first}>
      <Fitted chain={staticChain(species)} alt="" fill={0.88} flip={flip} />
    </div>
  )
})
export default Avatar
