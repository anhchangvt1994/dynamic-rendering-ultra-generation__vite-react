/** Only the latest request of a still-mounted account may publish its bag. */
export function createHeldLoad(fetchBag, publish) {
  let generation = 0
  let active = true
  return {
    async load() {
      if (!active) return
      const mine = ++generation
      try {
        const bag = await fetchBag()
        if (active && mine === generation) publish(bag)
      } catch {
        if (active && mine === generation) publish({})
      }
    },
    dispose() {
      active = false
      generation++
    },
  }
}
