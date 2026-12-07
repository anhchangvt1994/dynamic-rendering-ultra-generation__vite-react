export function resolveBrowserEngine(engine, platform = process.platform) {
  return String(engine || '').toLowerCase() === 'lightpanda' && platform !== 'win32'
    ? 'lightpanda'
    : 'chromium'
}
