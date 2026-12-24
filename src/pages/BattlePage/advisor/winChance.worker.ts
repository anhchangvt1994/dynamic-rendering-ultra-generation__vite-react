import { runWinChanceJobs } from './winChance.mjs'

// Plays the pre-battle win-chance draws off the main thread.
const scope = self as unknown as { onmessage: ((e: MessageEvent) => void) | null; postMessage: (m: unknown) => void }
scope.onmessage = (e: MessageEvent) => {
  try {
    scope.postMessage({ outcomes: runWinChanceJobs(e.data.jobs) })
  } catch (err: any) {
    scope.postMessage({ error: String(err?.message ?? err) })
  }
}
