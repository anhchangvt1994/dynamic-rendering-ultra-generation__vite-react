// React Router feature-detects optional React 19 APIs. Preact intentionally
// lacks these exports: useSafe throws for unsupported RSC, and
// useOptimisticSafe explicitly falls back to [value, noop]. Do not hide any
// other missing exports, including direct application imports of these APIs.
export function isOptionalRouterApiWarning(warning) {
  if (warning.code !== 'IMPORT_IS_UNDEFINED') return false
  const message = warning.message || ''
  const importer = String(warning.id || warning.loc?.file || '') .replaceAll('\\', '/')
  const text = `${importer}\n${message.replaceAll('\\', '/')}`
  return /react-router\/dist\/(?:development|production)\//.test(text)
    && /preact\/compat\/dist\/compat\.module\.js/.test(message.replaceAll('\\', '/'))
    && /Import [`'"](?:use|useOptimistic)[`'"] will always be undefined/.test(message)
}
