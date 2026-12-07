import fs from 'node:fs'
import path from 'node:path'

// Credentials stay in ignored node_modules/.cache, never in source or the browser.
export function readLocalStackCache(file, fingerprint, container) {
  try {
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (!container || saved.fingerprint !== fingerprint || saved.container !== container)
      return null
    if (!saved.stack?.url || !saved.stack?.publishableKey) return null
    return saved.stack
  } catch {
    return null
  }
}

export function writeLocalStackCache(file, fingerprint, container, stack) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, JSON.stringify({ fingerprint, container, stack }), { mode: 0o600 })
  } catch {
    // An unwritable cache must not prevent normal startup.
  }
}
