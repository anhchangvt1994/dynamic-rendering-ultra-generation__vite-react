import { lazy, Suspense } from 'react'
import { useEvolutionQueue } from './evolutionStore'

// The dialog, effects and sprite rigs weigh hundreds of kB: they load when the
// first evolution is queued, never with every page of the app.
const EvolutionActive = lazy(() => import('./EvolutionActive'))

/** Mounted once in the layout: shows the head of the evolution queue. */
export default function EvolutionHost() {
  const queue = useEvolutionQueue()
  const head = queue[0]
  if (!head) return null
  return (
    <Suspense fallback={null}>
      <EvolutionActive key={head.id} request={head} />
    </Suspense>
  )
}
