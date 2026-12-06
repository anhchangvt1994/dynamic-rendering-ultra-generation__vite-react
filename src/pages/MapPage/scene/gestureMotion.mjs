// Pure gesture physics; velocities are units per second.
export function velocityFromSamples(samples, now, windowMs = 90) {
  const recent = samples.filter(s => now >= s.t && now - s.t <= windowMs)
  if (recent.length < 2) return { x: 0, y: 0 }
  const a = recent[0], b = recent.at(-1)
  if (b.t <= a.t) return { x: 0, y: 0 }
  const seconds = Math.max(0.008, (b.t - a.t) / 1000)
  return { x: (b.x - a.x) / seconds, y: (b.y - a.y) / seconds }
}

export function projectCarouselIndex(pos, velocity, count, reduced = false) {
  return Math.max(0, Math.min(count - 1, Math.round(pos + (reduced ? 0 : Math.max(-12, Math.min(12, velocity)) * 0.32))))
}

export function integrateVelocity(position, velocity, dt, damping = 5) {
  const decay = Math.exp(-damping * Math.max(0, dt))
  return { position: position + velocity * (1 - decay) / damping, velocity: velocity * decay }
}

// Exact critically damped spring: stable across frame rates, seeded on release.
export function springStep(position, velocity, target, dt, frequency = 9) {
  const x = position - target, b = velocity + frequency * x
  const decay = Math.exp(-frequency * dt)
  return { position: target + (x + b * dt) * decay, velocity: (velocity - frequency * b * dt) * decay }
}
