/**
 * NOTE - Supabase (Auth + Data API), behind ENABLE_SUPABASE (server/.env)
 * - supabaseClientEnv()   -> the only Supabase values the browser gets: the
 *                            public URL and the publishable key
 * - ensureLocalSupabase() -> yarn dev: the pinned CLI (config/build-tool-packages) starts
 *                            the stack of supabase/config.toml in a Docker
 *                            compatible runtime, then waits for its health
 * - ensureSelfHostedSupabase() -> yarn start (preflight): the stack of
 *                            infra/supabase/docker-compose.yml, its secrets
 *                            and DKIM key made on the first run, migrations
 *                            applied; then the public URL and the mail DNS
 *                            are checked and what is missing is printed
 * Nothing here installs Docker or changes nginx, DNS or the firewall.
 */
import { spawn, spawnSync } from 'child_process'
import crypto from 'crypto'
import dns from 'dns/promises'
import dotenv from 'dotenv'
import fs from 'fs'
import net from 'net'
import { fileURLToPath } from 'url'
import { isEnabled, loadEnv } from './ServerEnv.mjs'
import { loadSeeds, localSeedFiles, seedFiles } from './Seeds.mjs'
import { readLocalStackCache, writeLocalStackCache } from './LocalSupabaseCache.mjs'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
// NOTE - The package's JS entry, run with this Node: node_modules/.bin/supabase
// is a shell shim that Windows can not spawn directly (it needs supabase.cmd)
const CLI = `${ROOT}node_modules/supabase/dist/supabase.js`
const HEALTH_TIMEOUT = 90000
const COMPOSE_FILE = `${ROOT}infra/supabase/docker-compose.yml`
const SECRETS_FILE = `${ROOT}infra/supabase/.env`
const DKIM_SELECTOR = 'mail'

const log = (...args) => console.log('[supabase]', ...args)

/**
 * A key the browser may hold: publishable (sb_publishable_...) or the legacy
 * anon JWT. Secret / service-role keys are refused, never bundled.
 */
export const assertPublishableKey = (key, source) => {
  if (!key) throw new Error(`${source}: SUPABASE_PUBLISHABLE_KEY is empty`)
  if (key.startsWith('sb_publishable_')) return key
  if (key.startsWith('sb_secret_'))
    throw new Error(`${source}: a secret key can not be sent to the browser`)
  const role = (() => {
    try {
      return JSON.parse(Buffer.from(key.split('.')[1], 'base64url')).role
    } catch {
      return undefined
    }
  })()
  if (role !== 'anon')
    throw new Error(
      `${source}: SUPABASE_PUBLISHABLE_KEY must be a publishable (or anon) key`
    )
  return key
} // assertPublishableKey

/**
 * NOTE - For env/env.supabase.mjs. Flag off: nothing reaches the bundle.
 * yarn dev passes the local stack's values through process.env.
 */
export const supabaseClientEnv = () => {
  const mode =
    process.env.NODE_ENV === 'development' ? 'development' : 'production'
  const env = loadEnv(mode)
  if (!isEnabled(env.ENABLE_SUPABASE))
    return { enabled: false, url: '', publishable_key: '', dev_account: false }
  // NOTE - Self-hosted (yarn build on the VPS): the anon key of the stack,
  // whose secrets are made now if this build comes before the first start
  if (mode === 'production' && !env.SUPABASE_PUBLISHABLE_KEY)
    env.SUPABASE_PUBLISHABLE_KEY = ensureSupabaseSecrets().ANON_KEY

  // NOTE - SUPABASE_DEV_ACCOUNT=true (server/.env.local only, gitignored: the
  // VPS never has it): a local yarn build / yarn start:redis-api talks to the
  // CLI stack of yarn dev, where abc@gmail.com exists (supabase/dev-seed)
  if (mode === 'production' && isEnabled(env.SUPABASE_DEV_ACCOUNT)) {
    const status = localStatus()
    if (!status?.API_URL)
      throw new Error(
        'SUPABASE_DEV_ACCOUNT=true: the local Supabase stack is not running (start it once with yarn dev, or: yarn supabase start)'
      )
    return {
      enabled: true,
      url: status.API_URL.replace(/\/+$/, ''),
      publishable_key: assertPublishableKey(
        status.PUBLISHABLE_KEY || status.ANON_KEY,
        'supabase status'
      ),
      dev_account: true,
    }
  }

  const source = 'ENABLE_SUPABASE=true'
  const url = String(env.SUPABASE_PUBLIC_URL || '').replace(/\/+$/, '')
  try {
    new URL(url)
  } catch {
    throw new Error(`${source}: SUPABASE_PUBLIC_URL is not a URL ("${url}")`)
  }
  return {
    enabled: true,
    url,
    publishable_key: assertPublishableKey(env.SUPABASE_PUBLISHABLE_KEY, source),
    dev_account: false,
  }
} // supabaseClientEnv

const supabase = (args, options = {}) =>
  spawnSync(process.execPath, [CLI, ...args], { cwd: ROOT, encoding: 'utf8', ...options })

/** The running local stack (supabase status), or null */
const localStatus = () => {
  const result = supabase(['status', '-o', 'json'])
  if (result.status !== 0) return null
  try {
    // NOTE - The CLI may print notices before the JSON
    const json = result.stdout.slice(result.stdout.indexOf('{'))
    return JSON.parse(json)
  } catch {
    return null
  }
} // localStatus

const START_ATTEMPTS = 4
const START_RETRY_DELAY = 5000

const startLocalOnce = () =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [CLI, 'start'], { cwd: ROOT, stdio: 'inherit' })
    child.once('error', reject)
    child.once('close', (code) =>
      code === 0
        ? resolve()
        : reject(new Error(`supabase start exited with code ${code}`))
    )
  })

// NOTE - Right after the VM boots, containers are still restarting and
// supabase start fails with "container is not ready: starting": retry
const startLocal = async () => {
  log('Starting the local stack (the first run downloads its images)...')
  for (let attempt = 1; ; attempt++) {
    try {
      return await startLocalOnce()
    } catch (err) {
      if (attempt >= START_ATTEMPTS) throw err
      log(
        `${err.message}; containers may still be starting, retrying (${attempt}/${START_ATTEMPTS - 1})...`
      )
      await new Promise((res) => setTimeout(res, START_RETRY_DELAY))
    }
  }
} // startLocal

const waitForHealth = async (url, key) => {
  const startTime = Date.now()
  const headers = { apikey: key }
  let reason = ''
  while (Date.now() - startTime < HEALTH_TIMEOUT) {
    try {
      const [auth, rest] = await Promise.all(
        [`${url}/auth/v1/health`, `${url}/rest/v1/`].map((endpoint) =>
          fetch(endpoint, { headers, signal: AbortSignal.timeout(3000) })
        )
      )
      if (auth.ok && rest.ok) return
      reason = `auth ${auth.status}, rest ${rest.status}`
    } catch (err) {
      reason = err.cause?.code || err.message
    }
    await new Promise((res) => setTimeout(res, 1000))
  }
  throw new Error(`Supabase at ${url} is not healthy (${reason})`)
} // waitForHealth

const VPS_SCRIPT = `${ROOT}scripts/vps-setup/supabase.sh`
const has = (command) =>
  spawnSync('sh', ['-c', `command -v ${command}`], { stdio: 'ignore' })
    .status === 0
const run = (command, args) => {
  log(`$ ${command} ${args.join(' ')}`)
  const result = spawnSync(command, args, { stdio: 'inherit' })
  if (result.status !== 0)
    throw new Error(`${command} ${args.join(' ')} failed`)
}

/** missing | denied | down | no-compose | ready */
const dockerState = () => {
  const info = spawnSync('docker', ['info'], {
    encoding: 'utf8',
    timeout: 20000,
  })
  if (info.error?.code === 'ENOENT') return 'missing'
  if (info.status !== 0)
    return /permission denied/i.test(info.stderr) ? 'denied' : 'down'
  return spawnSync('docker', ['compose', 'version'], { stdio: 'ignore' }).status
    ? 'no-compose'
    : 'ready'
} // dockerState

// NOTE - macOS: Homebrew's docker CLI + Compose + Colima (a light VM), or the
// runtime already there (Docker Desktop / OrbStack are only started)
const installDockerMac = (state) => {
  if (!has('brew'))
    throw new Error(
      'Docker is needed and Homebrew is not installed: install Homebrew (https://brew.sh), then run this again'
    )
  const formulae = ['docker', 'docker-compose', 'colima'].filter(
    (formula) =>
      spawnSync('brew', ['list', '--versions', formula], { stdio: 'ignore' })
        .status !== 0
  )
  if (state === 'missing' || state === 'no-compose' || !has('colima'))
    if (formulae.length) run('brew', ['install', ...formulae])

  // docker finds Compose v2 among its CLI plugins
  const prefix = spawnSync('brew', ['--prefix'], {
    encoding: 'utf8',
  }).stdout.trim()
  const plugins = `${process.env.HOME}/.docker/cli-plugins`
  const plugin = `${plugins}/docker-compose`
  if (!fs.existsSync(plugin)) {
    fs.mkdirSync(plugins, { recursive: true })
    fs.symlinkSync(`${prefix}/opt/docker-compose/bin/docker-compose`, plugin)
    log(`Linked Compose v2 into ${plugins}`)
  }

  if (dockerState() !== 'down') return
  for (const app of ['OrbStack', 'Docker'])
    if (fs.existsSync(`/Applications/${app}.app`)) {
      run('open', ['-a', app])
      return
    }
  // NOTE - Its own Colima profile: a profile used for something else is
  // left alone (colima start switches the docker context to this one)
  run('colima', [
    'start',
    '--profile',
    'supabase',
    '--cpu',
    '2',
    '--memory',
    '4',
  ])
} // installDockerMac

/**
 * NOTE - Linux (the VPS): scripts/vps-setup/supabase.sh installs Docker +
 * Compose and lets this user use them. It needs root: as root, or with sudo
 * from a terminal (asks the password); a service without sudo gets the
 * command to run once instead.
 */
const installDockerLinux = () => {
  const user = spawnSync('id', ['-un'], { encoding: 'utf8' }).stdout.trim()
  const args = [VPS_SCRIPT, '--docker-only', '--app-user', user]
  if (process.getuid?.() === 0) return run('bash', args)
  const canSudo =
    has('sudo') &&
    (process.stdin.isTTY ||
      spawnSync('sudo', ['-n', 'true'], { stdio: 'ignore' }).status === 0)
  if (!canSudo)
    throw new Error(
      'Docker is needed: run once, from a terminal on this server: sudo bash scripts/vps-setup/supabase.sh'
    )
  run('sudo', ['bash', ...args])
} // installDockerLinux

// NOTE - Windows: Docker Desktop's CLI is often installed without being on
// PATH (resources\bin); it is added for this process and the app is started
const installDockerWindows = (state) => {
  const desktopDirs = [
    process.env.ProgramFiles,
    process.env.ProgramW6432,
    process.env.LOCALAPPDATA && `${process.env.LOCALAPPDATA}\\Programs`,
  ]
    .filter(Boolean)
    .map((base) => `${base}\\Docker\\Docker`)
  const desktopDir = desktopDirs.find((dir) =>
    fs.existsSync(`${dir}\\Docker Desktop.exe`)
  )
  if (!desktopDir)
    throw new Error(
      `Docker is ${state}: install Docker Desktop (https://www.docker.com/products/docker-desktop), then run this again`
    )
  if (state === 'missing') {
    const bin = `${desktopDir}\\resources\\bin`
    const pathKey =
      Object.keys(process.env).find((key) => key.toUpperCase() === 'PATH') ||
      'PATH'
    process.env[pathKey] = `${bin};${process.env[pathKey] || ''}`
    log(`Using the Docker CLI of Docker Desktop: ${bin}`)
    state = dockerState()
  }
  if (state !== 'down') return
  log('Starting Docker Desktop...')
  spawn(`${desktopDir}\\Docker Desktop.exe`, [], {
    detached: true,
    stdio: 'ignore',
  }).unref()
} // installDockerWindows

/** A running Docker runtime with Compose v2: installed and started if not */
const ensureDocker = async () => {
  let state = dockerState()
  if (state === 'ready') return
  log(
    `Docker is ${state === 'no-compose' ? 'missing Compose v2' : state}: setting it up...`
  )
  if (process.platform === 'darwin') installDockerMac(state)
  else if (process.platform === 'linux') installDockerLinux()
  else if (process.platform === 'win32') installDockerWindows(state)
  else
    throw new Error(
      `Docker is ${state}: install Docker Desktop, then run this again`
    )
  // a runtime just started takes a moment to answer (Docker Desktop on
  // Windows boots its WSL VM first: give it longer)
  const waitSeconds = process.platform === 'win32' ? 180 : 30
  for (let i = 0; i < waitSeconds && (state = dockerState()) === 'down'; i++)
    await new Promise((res) => setTimeout(res, 1000))
  if (state !== 'ready')
    throw new Error(
      state === 'denied'
        ? 'This user can not use Docker yet: log out and in again (or restart the app service)'
        : `Docker is still ${state} after setting it up (see above)`
    )
  log('Docker is ready')
} // ensureDocker

/** yarn dev with ENABLE_SUPABASE=true: { url, publishableKey, mailUrl } */
export async function ensureLocalSupabase() {
  if (!fs.existsSync(CLI))
    throw new Error(
      'The Supabase CLI is missing: run yarn install (it is pinned in config/build-tool-packages/package.json)'
    )
  if (!fs.existsSync(`${ROOT}supabase/config.toml`))
    throw new Error('supabase/config.toml is missing')

  // A live, unchanged container with unchanged config/seeds needs no CLI
  // discovery or reseeding. Health probes still run on every invocation.
  const fingerprint = crypto.createHash('sha256')
  const migrationDir = `${ROOT}supabase/migrations/`
  const migrations = fs.existsSync(migrationDir)
    ? fs.readdirSync(migrationDir).filter((name) => name.endsWith('.sql')).sort().map((name) => `${migrationDir}${name}`)
    : []
  for (const file of [`${ROOT}supabase/config.toml`, ...migrations, ...localSeedFiles()]) {
    fingerprint.update(file).update(fs.readFileSync(file))
  }
  const digest = fingerprint.digest('hex')
  const cacheFile = `${ROOT}node_modules/.cache/local-supabase/stack.json`
  const inspect = spawnSync('docker', ['inspect', '--format', '{{.Id}}:{{.State.Running}}:{{.State.StartedAt}}', 'supabase_db_pokedex'], {
    encoding: 'utf8', timeout: 1500, windowsHide: true,
  })
  const container = inspect.status === 0 && inspect.stdout.includes(':true:')
    ? inspect.stdout.trim() : ''
  const cached = readLocalStackCache(cacheFile, digest, container)
  if (cached) {
    try {
      const healthy = await Promise.all(['/auth/v1/health', '/rest/v1/'].map(async (endpoint) => {
        const response = await fetch(`${cached.url}${endpoint}`, {
          headers: { apikey: cached.publishableKey }, signal: AbortSignal.timeout(500),
        })
        await response.body?.cancel()
        return response.ok
      }))
      if (healthy.every(Boolean)) return cached
    } catch { /* Fall back to normal provisioning when the stack is unhealthy. */ }
  }

  await ensureDocker()

  let status = localStatus()
  if (!status?.API_URL) {
    await startLocal()
    status = localStatus()
  }
  if (!status?.API_URL)
    throw new Error('supabase status reports no API_URL after supabase start')

  const url = status.API_URL.replace(/\/+$/, '')
  const publishableKey = assertPublishableKey(
    status.PUBLISHABLE_KEY || status.ANON_KEY,
    'supabase status'
  )
  await waitForHealth(url, publishableKey)
  seedLocal()

  const mailUrl = status.MAILPIT_URL || status.INBUCKET_URL
  log(`Ready at ${url}${mailUrl ? ` (emails: ${mailUrl})` : ''}`)
  // the quiz's media proxy (server/src/api/routes/quiz) reads rounds with it
  const serviceRoleKey = status.SERVICE_ROLE_KEY || status.SECRET_KEY || ''
  const stack = { url, publishableKey, mailUrl, serviceRoleKey }
  if (container) writeLocalStackCache(cacheFile, digest, container, stack)
  return stack
} // ensureLocalSupabase

// ---------------------------------------------------------------------------
// Self-hosted stack (yarn start)
// ---------------------------------------------------------------------------

const signJwt = (payload, secret) => {
  const part = (value) =>
    Buffer.from(JSON.stringify(value)).toString('base64url')
  const unsigned = `${part({ alg: 'HS256', typ: 'JWT' })}.${part(payload)}`
  const signature = crypto
    .createHmac('sha256', secret)
    .update(unsigned)
    .digest('base64url')
  return `${unsigned}.${signature}`
} // signJwt

/**
 * NOTE - infra/supabase/.env (mode 600, never committed): the database
 * password, the JWT secret and the two keys signed with it. Made once; delete
 * it only with the database volume (docker compose down -v), they belong
 * together.
 */
export const ensureSupabaseSecrets = () => {
  if (fs.existsSync(SECRETS_FILE))
    return dotenv.parse(fs.readFileSync(SECRETS_FILE))

  const random = (bytes) => crypto.randomBytes(bytes).toString('hex')
  const jwtSecret = random(32)
  const iat = Math.floor(Date.now() / 1000)
  const exp = iat + 10 * 365 * 24 * 3600
  const secrets = {
    POSTGRES_PASSWORD: random(24),
    JWT_SECRET: jwtSecret,
    ANON_KEY: signJwt({ role: 'anon', iss: 'supabase', iat, exp }, jwtSecret),
    SERVICE_ROLE_KEY: signJwt(
      { role: 'service_role', iss: 'supabase', iat, exp },
      jwtSecret
    ),
  }
  fs.writeFileSync(
    SECRETS_FILE,
    '# Generated by config/utils/Supabase.mjs: never commit, never send to the browser (only ANON_KEY is public)\n' +
      Object.entries(secrets)
        .map(([key, value]) => `${key}=${value}`)
        .join('\n') +
      '\n',
    { mode: 0o600 }
  )
  log(`Generated the stack's secrets in ${SECRETS_FILE}`)
  return secrets
} // ensureSupabaseSecrets

/** server env -> the values docker-compose.yml reads (no secrets) */
const stackEnv = (env) => {
  const required = (key) => {
    const value = String(env[key] || '').trim()
    if (!value)
      throw new Error(`ENABLE_SUPABASE=true: ${key} is missing in server/.env`)
    return value
  }
  const publicUrl = required('SUPABASE_PUBLIC_URL').replace(/\/+$/, '')
  const mailDomain = required('MAIL_DOMAIN')
  const mailFrom = required('MAIL_FROM')
  const mailReplyTo = String(env.MAIL_REPLY_TO || '').trim()
  // NOTE - DMARC passes only when the From domain is the DKIM signed one
  if (!mailFrom.toLowerCase().endsWith(`@${mailDomain.toLowerCase()}`))
    throw new Error(`MAIL_FROM (${mailFrom}) must be an address @${mailDomain}`)
  if (mailReplyTo && !/^[^\s@<>]+@[^\s@<>]+$/.test(mailReplyTo))
    throw new Error('MAIL_REPLY_TO must be a valid email address')
  const relayHost = String(env.MAIL_RELAY_HOST || '').trim()
  const relayPort = String(env.MAIL_RELAY_PORT || '587').trim()
  const relayUser = String(env.MAIL_RELAY_USER || '').trim()
  const relayPassword = String(env.MAIL_RELAY_PASSWORD || '')
  if (relayHost) {
    if (!/^[a-zA-Z0-9.-]+$/.test(relayHost))
      throw new Error('MAIL_RELAY_HOST must be a hostname (no URL or port)')
    if (
      !/^\d{1,5}$/.test(relayPort) ||
      Number(relayPort) < 1 ||
      Number(relayPort) > 65535
    )
      throw new Error('MAIL_RELAY_PORT must be an integer from 1 to 65535')
    if (!relayUser || !relayPassword)
      throw new Error(
        'MAIL_RELAY_HOST requires MAIL_RELAY_USER and MAIL_RELAY_PASSWORD'
      )
    // Postfix map syntax uses whitespace and a colon as delimiters.
    if (/[\s:]/.test(relayUser) || /[\r\n]/.test(relayPassword))
      throw new Error(
        'SMTP relay credentials contain unsupported Postfix map delimiters'
      )
  } else if (relayUser || relayPassword) {
    throw new Error('MAIL_RELAY_USER/PASSWORD require MAIL_RELAY_HOST')
  }
  return {
    SUPABASE_PUBLIC_URL: publicUrl,
    SUPABASE_SITE_URL: required('HOST').replace(/\/+$/, ''),
    SUPABASE_REDIRECT_URLS: String(env.SUPABASE_REDIRECT_URLS || ''),
    SUPABASE_DB_PORT: String(env.SUPABASE_DB_PORT || 54322),
    SUPABASE_AUTH_PORT: String(env.SUPABASE_AUTH_PORT || 54331),
    SUPABASE_REST_PORT: String(env.SUPABASE_REST_PORT || 54332),
    SUPABASE_STUDIO_PORT: String(env.SUPABASE_STUDIO_PORT || 54323),
    MAIL_HOSTNAME: required('MAIL_HOSTNAME'),
    MAIL_DOMAIN: mailDomain,
    MAIL_FROM: mailFrom,
    SMTP_HEADERS_JSON: JSON.stringify(
      mailReplyTo ? { 'Reply-To': [mailReplyTo] } : {}
    ),
    MAIL_SENDER_NAME: String(env.MAIL_SENDER_NAME || 'Pokédex'),
    MAIL_RELAY_HOST: relayHost,
    MAIL_RELAY_PORT: relayPort,
    MAIL_RELAY_USER: relayUser,
    MAIL_RELAY_PASSWORD: relayPassword,
    MAIL_RELAY_SPF_DOMAIN: String(
      env.MAIL_RELAY_SPF_DOMAIN || `send.${mailDomain}`
    ),
    MAIL_RELAY_SPF_INCLUDE: String(
      env.MAIL_RELAY_SPF_INCLUDE || 'amazonses.com'
    ),
    MAIL_RELAY_DKIM_HOST: String(
      env.MAIL_RELAY_DKIM_HOST || `resend._domainkey.${mailDomain}`
    ),
    DEFAULT_RELAY_HOST: relayHost ? `[${relayHost}]:${relayPort}` : '',
  }
} // stackEnv

/** Keep relay credentials out of Compose/container environment metadata. */
const RELAY_CREDENTIALS_FILE = `${ROOT}infra/supabase/postfix-sasl-password.cf`
const ensureRelayCredentials = (stack) => {
  const contents = stack.MAIL_RELAY_HOST
    ? `[${stack.MAIL_RELAY_HOST}]:${stack.MAIL_RELAY_PORT} ${stack.MAIL_RELAY_USER}:${stack.MAIL_RELAY_PASSWORD}\n`
    : ''
  const previous = fs.existsSync(RELAY_CREDENTIALS_FILE)
    ? fs.readFileSync(RELAY_CREDENTIALS_FILE, 'utf8')
    : null
  const changed = previous !== contents
  if (changed)
    fs.writeFileSync(RELAY_CREDENTIALS_FILE, contents, { mode: 0o600 })
  fs.chmodSync(RELAY_CREDENTIALS_FILE, 0o600)
  return changed
}

const compose = (args, stack, options = {}) => {
  const childEnv = { ...process.env, ...stack }
  // SMTP credentials only belong in the root-only SASL map file. Strip
  // them from the child environment even if dotenv loaded them globally.
  delete childEnv.MAIL_RELAY_USER
  delete childEnv.MAIL_RELAY_PASSWORD
  return spawnSync(
    'docker',
    ['compose', '-f', COMPOSE_FILE, '--env-file', SECRETS_FILE, ...args],
    {
      cwd: ROOT,
      encoding: 'utf8',
      env: childEnv,
      ...options,
    }
  )
}

const composeOrThrow = (args, stack, what) => {
  const result = compose(args, stack, { stdio: 'inherit' })
  if (result.status !== 0)
    throw new Error(
      `${what} failed: docker compose -f infra/supabase/docker-compose.yml ${args.join(' ')}`
    )
}

/** The DKIM public key record (p=...) of MAIL_DOMAIN, made on first use */
const ensureDkim = (stack) => {
  const file = `/tmp/docker-mailserver/opendkim/keys/${stack.MAIL_DOMAIN}/${DKIM_SELECTOR}.txt`
  let record = compose(['exec', '-T', 'mail', 'cat', file], stack)
  if (record.status !== 0) {
    log(`Generating the DKIM key of ${stack.MAIL_DOMAIN}...`)
    composeOrThrow(
      [
        'exec',
        '-T',
        'mail',
        'setup',
        'config',
        'dkim',
        'domain',
        stack.MAIL_DOMAIN,
        'keysize',
        '2048',
        'selector',
        DKIM_SELECTOR,
      ],
      stack,
      'DKIM key generation'
    )
    // NOTE - The keys reach OpenDKIM when the container is created: a
    // restart keeps the old filesystem and skips that setup
    composeOrThrow(
      ['up', '-d', '--wait', '--force-recreate', 'mail'],
      stack,
      'Mail server recreation'
    )
    record = compose(['exec', '-T', 'mail', 'cat', file], stack)
  } else if (
    compose(
      ['exec', '-T', 'mail', 'grep', '-q', '.', '/etc/opendkim/SigningTable'],
      stack
    ).status !== 0
  ) {
    log('Loading the DKIM key into the mail server...')
    composeOrThrow(
      ['up', '-d', '--wait', '--force-recreate', 'mail'],
      stack,
      'Mail server recreation'
    )
  }
  // mail._domainkey IN TXT ( "v=DKIM1; h=sha256; k=rsa; " "p=MII..." "..." )
  const value = [...(record.stdout || '').matchAll(/"([^"]*)"/g)]
    .map((match) => match[1])
    .join('')
  if (!value.includes('p='))
    throw new Error(`No DKIM key in the mail server (${file})`)
  return value.replace(/\s+/g, ' ').trim()
} // ensureDkim

const waitFor = async (what, check) => {
  const startTime = Date.now()
  let reason = ''
  while (Date.now() - startTime < HEALTH_TIMEOUT) {
    try {
      reason = await check()
      if (!reason) return
    } catch (err) {
      reason = err.cause?.code || err.message
    }
    await new Promise((res) => setTimeout(res, 1000))
  }
  throw new Error(`${what} is not healthy (${reason})`)
} // waitFor

const resolver = new dns.Resolver({ timeout: 4000, tries: 2 })
resolver.setServers(['1.1.1.1', '8.8.8.8'])
const lookup = (method, name) => resolver[method](name).catch(() => [])
const txt = async (name) =>
  (await lookup('resolveTxt', name)).map((parts) => parts.join(''))

const canReach = (host, port) =>
  new Promise((resolve) => {
    const socket = net.connect({ host, port })
    const done = (ok) => {
      socket.destroy()
      resolve(ok)
    }
    socket.setTimeout(5000, () => done(false))
    socket.once('connect', () => done(true))
    socket.once('error', () => done(false))
  })

/**
 * NOTE - What receivers check before trusting the mail: outbound port 25,
 * forward-confirmed reverse DNS, SPF, DKIM, DMARC. Each missing piece is
 * printed with the record to create; none of them stops the start.
 */
const checkMail = async (stack, dkim) => {
  const { MAIL_HOSTNAME: host, MAIL_DOMAIN: domain } = stack
  const lines = []
  const todo = []
  const check = (ok, label, fix) => {
    lines.push(`  ${ok ? '✓' : '✗'} ${label}`)
    if (!ok && fix) todo.push(fix)
  }

  if (stack.MAIL_RELAY_HOST) {
    const reachable = await canReach(
      stack.MAIL_RELAY_HOST,
      Number(stack.MAIL_RELAY_PORT)
    )
    check(
      reachable,
      `SMTP relay ${stack.MAIL_RELAY_HOST}:${stack.MAIL_RELAY_PORT}`,
      `Allow outbound TCP ${stack.MAIL_RELAY_PORT} from this VPS to ${stack.MAIL_RELAY_HOST}`
    )
    check(
      fs.existsSync(RELAY_CREDENTIALS_FILE) &&
        (fs.statSync(RELAY_CREDENTIALS_FILE).mode & 0o777) === 0o600,
      'SMTP relay credentials file exists with mode 0600',
      'Re-run the Supabase startup command to regenerate the private relay credentials file'
    )

    const spf = (await txt(stack.MAIL_RELAY_SPF_DOMAIN)).find((value) =>
      value.startsWith('v=spf1')
    )
    check(
      Boolean(
        spf &&
        (!stack.MAIL_RELAY_SPF_INCLUDE ||
          spf.includes(stack.MAIL_RELAY_SPF_INCLUDE))
      ),
      `SPF ${stack.MAIL_RELAY_SPF_DOMAIN}: ${spf || 'missing'}`,
      `Add/merge the Resend-provided SPF record at ${stack.MAIL_RELAY_SPF_DOMAIN}; do not publish multiple SPF records at the same DNS name`
    )
    const dkimTxt = (await txt(stack.MAIL_RELAY_DKIM_HOST)).join('')
    const dkimCname = await lookup('resolveCname', stack.MAIL_RELAY_DKIM_HOST)
    check(
      Boolean(dkimTxt || dkimCname.length),
      `DKIM ${stack.MAIL_RELAY_DKIM_HOST}`,
      `Add the exact DKIM record (TXT or CNAME) shown by Resend at ${stack.MAIL_RELAY_DKIM_HOST}`
    )
    const dmarc = (await txt(`_dmarc.${domain}`)).find((value) =>
      value.startsWith('v=DMARC1')
    )
    check(
      Boolean(dmarc),
      `DMARC _dmarc.${domain}: ${dmarc || 'missing'}`,
      `TXT   _dmarc.${domain}  =  "v=DMARC1; p=none; adkim=s; rua=mailto:<your email>"`
    )
    log(
      `Mail (${stack.MAIL_FROM} via ${stack.MAIL_RELAY_HOST}:${stack.MAIL_RELAY_PORT}):\n${lines.join('\n')}`
    )
    if (todo.length)
      log(
        `Until these are in place, mail may go to spam or be refused:\n${todo.map((line) => `    ${line}`).join('\n')}`
      )
    return
  }

  // the server's IP: the mail host's A record, else the site's
  const hostIps = await lookup('resolve4', host)
  const [ip] = hostIps.length
    ? hostIps
    : await lookup('resolve4', new URL(stack.SUPABASE_SITE_URL).hostname)
  const ipHint = ip || '<IP of this server>'

  check(
    await canReach('gmail-smtp-in.l.google.com', 25),
    'Outbound port 25 (Gmail)',
    'Outbound port 25 is blocked: ask the VPS provider to open it, mail can not be delivered'
  )
  check(
    hostIps.length > 0,
    `A ${host} -> ${hostIps.join(', ') || 'missing'}`,
    `A     ${host}  ->  ${ipHint}`
  )
  const ptr = ip ? await lookup('reverse', ip) : []
  check(
    ptr.includes(host),
    `PTR ${ip || '?'} -> ${ptr.join(', ') || 'missing'}`,
    `PTR   ${ipHint}  ->  ${host}   (reverse DNS, set at the VPS provider: Contabo > Reverse DNS management)`
  )
  const spf = (await txt(domain)).find((value) => value.startsWith('v=spf1'))
  check(
    Boolean(
      spf && ip && (spf.includes(`ip4:${ip}`) || /\b(a|mx)(:|\s|$)/.test(spf))
    ),
    `SPF ${domain}: ${spf || 'missing'}`,
    `TXT   ${domain}  =  "v=spf1 ip4:${ipHint} -all"`
  )
  const heloSpf = (await txt(host)).find((value) => value.startsWith('v=spf1'))
  check(
    Boolean(heloSpf),
    `SPF ${host} (HELO): ${heloSpf || 'missing'}`,
    `TXT   ${host}  =  "v=spf1 a -all"`
  )
  const publicKey = dkim.match(/p=([A-Za-z0-9+/=]+)/)?.[1]
  const dkimDns = (await txt(`${DKIM_SELECTOR}._domainkey.${domain}`)).join('')
  check(
    Boolean(publicKey && dkimDns.replace(/\s+/g, '').includes(publicKey)),
    `DKIM ${DKIM_SELECTOR}._domainkey.${domain}`,
    `TXT   ${DKIM_SELECTOR}._domainkey.${domain}  =  "${dkim}"`
  )
  const dmarc = (await txt(`_dmarc.${domain}`)).find((value) =>
    value.startsWith('v=DMARC1')
  )
  check(
    Boolean(dmarc),
    `DMARC _dmarc.${domain}: ${dmarc || 'missing'}`,
    `TXT   _dmarc.${domain}  =  "v=DMARC1; p=none; adkim=s; aspf=s; rua=mailto:<your email>"`
  )
  const mx = await lookup('resolveMx', domain)
  check(
    mx.length > 0,
    `MX ${domain}: ${mx.map((record) => record.exchange).join(', ') || 'missing (recommended)'}`,
    `MX    ${domain}  ->  10 ${host}   (recommended: some receivers want the sender domain to have one)`
  )

  log(`Mail (${stack.MAIL_FROM} via ${host}):\n${lines.join('\n')}`)
  if (todo.length)
    log(
      `Until these are in place, mail may go to spam or be refused:\n${todo
        .map((line) => `    ${line}`)
        .join('\n')}`
    )
} // checkMail

/**
 * Migrations, then every supabase/seed/*.sql (the amber catalog among them;
 * idempotent, so safe on every start). The stack's db must be running.
 */
const migrateSelfHosted = (secrets, stack) => {
  if (!fs.existsSync(CLI))
    throw new Error(
      'The Supabase CLI is missing (it applies the migrations): yarn install --production=false'
    )
  const dbUrl = `postgresql://postgres:${encodeURIComponent(secrets.POSTGRES_PASSWORD)}@127.0.0.1:${stack.SUPABASE_DB_PORT}/postgres?sslmode=disable`
  const migrate = supabase(['migration', 'up', '--db-url', dbUrl], {
    stdio: 'inherit',
  })
  if (migrate.status !== 0)
    throw new Error('Applying supabase/migrations failed (see above)')
  const loaded = loadSeeds(seedFiles(), (sql) =>
    compose(
      [
        'exec',
        '-T',
        'db',
        'psql',
        '-v',
        'ON_ERROR_STOP=1',
        '-q',
        '-U',
        'supabase_admin',
        '-d',
        'postgres',
      ],
      stack,
      { input: sql, stdio: ['pipe', 'inherit', 'inherit'] }
    )
  )
  if (loaded.length) log(`Seeds loaded: ${loaded.join(', ')}`)
} // migrateSelfHosted

/** yarn migrate: migrations + seeds on a stack that is already up */
export async function migrateSelfHostedSupabase(env) {
  await ensureDocker()
  const secrets = ensureSupabaseSecrets()
  const stack = stackEnv(env)
  if (!compose(['ps', '-q', 'db'], stack).stdout?.trim())
    throw new Error(
      'The database is not running: yarn start (or docker compose up -d)'
    )
  migrateSelfHosted(secrets, stack)
  log('Database is up to date')
} // migrateSelfHostedSupabase

/** yarn migrate --local: the same, on the CLI stack of yarn dev */
export async function migrateLocalSupabase() {
  if (!fs.existsSync(CLI))
    throw new Error('The Supabase CLI is missing: yarn install')
  await ensureDocker()
  if (!localStatus()?.API_URL)
    throw new Error(
      'The local stack is not running: yarn dev (ENABLE_SUPABASE=true)'
    )
  const migrate = supabase(['migration', 'up', '--local'], { stdio: 'inherit' })
  if (migrate.status !== 0)
    throw new Error('Applying supabase/migrations failed (see above)')
  seedLocal()
  log('Local database is up to date')
} // migrateLocalSupabase

/** The CLI stack's db container is supabase_db_<project_id> */
const seedLocal = () => {
  const loaded = loadSeeds(localSeedFiles(), (sql) =>
    spawnSync(
      'docker',
      [
        'exec',
        '-i',
        'supabase_db_pokedex',
        'psql',
        '-v',
        'ON_ERROR_STOP=1',
        '-q',
        '-U',
        'postgres',
        '-d',
        'postgres',
      ],
      { input: sql, stdio: ['pipe', 'inherit', 'inherit'], encoding: 'utf8' }
    )
  )
  if (loaded.length) log(`Seeds loaded: ${loaded.join(', ')}`)
} // seedLocal

/** yarn start with ENABLE_SUPABASE=true (preflight) */
export async function ensureSelfHostedSupabase(env) {
  await ensureDocker()
  const secrets = ensureSupabaseSecrets()
  const stack = stackEnv(env)
  const relayCredentialsChanged = ensureRelayCredentials(stack)
  const previousMailContainer = compose(
    ['ps', '-q', 'mail'],
    stack
  ).stdout?.trim()

  log('Starting the self-hosted stack (the first run downloads its images)...')
  composeOrThrow(['up', '-d', '--wait'], stack, 'Starting the stack')
  const currentMailContainer = compose(
    ['ps', '-q', 'mail'],
    stack
  ).stdout?.trim()
  // Compose cannot detect changes to a bind-mounted file's contents. If the
  // mail container stayed running across the normal `up`, recreate just it so
  // Docker Mailserver reloads the SASL map (key rotation / relay toggle).
  if (
    relayCredentialsChanged &&
    previousMailContainer &&
    currentMailContainer === previousMailContainer
  )
    composeOrThrow(
      ['up', '-d', '--wait', '--force-recreate', 'mail'],
      stack,
      'Applying SMTP relay credentials'
    )

  const dkim = ensureDkim(stack)

  migrateSelfHosted(secrets, stack)

  const headers = {
    apikey: secrets.ANON_KEY,
    Authorization: `Bearer ${secrets.ANON_KEY}`,
  }
  await waitFor('Supabase Auth and Data API', async () => {
    const [auth, rest] = await Promise.all(
      [
        `http://127.0.0.1:${stack.SUPABASE_AUTH_PORT}/health`,
        `http://127.0.0.1:${stack.SUPABASE_REST_PORT}/`,
      ].map((url) => fetch(url, { headers, signal: AbortSignal.timeout(3000) }))
    )
    return auth.ok && rest.ok ? '' : `auth ${auth.status}, rest ${rest.status}`
  })
  log(
    `Ready: Auth 127.0.0.1:${stack.SUPABASE_AUTH_PORT}, Data API 127.0.0.1:${stack.SUPABASE_REST_PORT}`
  )

  await reportSelfHostedSupabase(stack, dkim)
} // ensureSelfHostedSupabase

/**
 * NOTE - What is still missing outside Docker, printed with the fix: the
 * public URL (nginx site + certificate, scripts/vps-setup/supabase.sh) and
 * the mail DNS. Checked, never changed.
 */
const reportSelfHostedSupabase = async (stack, dkim) => {
  const publicHost = new URL(stack.SUPABASE_PUBLIC_URL).hostname
  const reachable = await fetch(`${stack.SUPABASE_PUBLIC_URL}/auth/v1/health`, {
    signal: AbortSignal.timeout(5000),
  })
    .then((res) => res.ok)
    .catch(() => false)
  if (reachable) log(`Public URL ${stack.SUPABASE_PUBLIC_URL} answers`)
  else if (!(await lookup('resolve4', publicHost)).length)
    log(
      `Warning: ${publicHost} has no A record yet: create A ${publicHost} -> the IP of this server`
    )
  else
    log(
      `Warning: ${stack.SUPABASE_PUBLIC_URL} does not answer: run once, from a terminal on this server: sudo bash scripts/vps-setup/supabase.sh`
    )

  await checkMail(stack, dkim)
} // reportSelfHostedSupabase

/** yarn supabase:check: the self-hosted stack's state, nothing started */
export async function checkSelfHostedSupabase(env) {
  const stack = stackEnv(env)
  if (dockerState() !== 'ready' || !fs.existsSync(SECRETS_FILE))
    throw new Error(
      'The stack is not set up yet: sudo bash scripts/vps-setup/supabase.sh'
    )
  await reportSelfHostedSupabase(stack, ensureDkim(stack))
}
