import { handle } from './aiProtocol.mjs'

// Runs the opponent's search and the win-rate estimate off the main thread.
const scope = self as unknown as { onmessage: ((e: MessageEvent) => void) | null; postMessage: (m: unknown) => void }
scope.onmessage = (e: MessageEvent) => scope.postMessage(handle(e.data))
