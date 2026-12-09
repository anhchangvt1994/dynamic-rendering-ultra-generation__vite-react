import path from 'path'
import fs from 'fs'

const dotenv = require('dotenv')

export const ENV = (
  ['development', 'production'].includes(process.env.ENV as string)
    ? process.env.ENV
    : 'production'
) as 'development' | 'production'
export const MODE = (
  ['development', 'preview', 'production'].includes(process.env.MODE as string)
    ? process.env.MODE
    : process.env.ENV === 'development'
      ? 'development'
      : 'production'
) as 'development' | 'preview' | 'production'

const envModeList = {
  // NOTE - This means you can debug staging and production in development environment
  development_development: 'development',
  development_preview: 'staging',
  development_production: 'production',

  // NOTE - This means your final environment you need to deploy
  production_development: 'staging',
  production_preview: 'uat',
  production_production: 'production',
}
export const ENV_MODE = envModeList[`${ENV}_${MODE}`] as
  'development' | 'staging' | 'uat' | 'production'

interface IProcessENV {
  // NOTE - Share cards (server/src/og), set in server/.env
  /** PokéAPI REST API, ex: https://pokeapi.co/api/v2 */
  POKEAPI_BASE_URL?: string
  /** PokéAPI sprite store: <base>/<id>.png, <base>/other/official-artwork/... */
  POKEAPI_SPRITES_BASE_URL?: string
  /** give up on a PokéAPI / sprite request after this long (default 8000) */
  SHARE_CARD_FETCH_TIMEOUT_MS?: string
  /** share cards rendered at the same time (default 2) */
  SHARE_CARD_MAX_RENDERS?: string
  /** where the server reads the built pictures (yarn build:pokemon-art), default <project root>/pokemon-art (or <rootCache>/pokemon-art when ServerConfig.rootCache is set), never /tmp */
  POKEMON_ART_DIR?: string
  // NOTE - Read by tools/image-build (yarn build:pokemon-art), not by the server
  /** where the small animation comes from, "{key}" replaced: https://x/{key}.gif. Unset: off */
  ANIMATED_SOURCE_URL?: string
  /** still served until the animation is built, "{key}" replaced */
  ANIMATED_STILL_URL?: string
  /** longest side of the output, px (default 800) */
  ANIMATED_SIZE?: string
  /** WebP quality (default 82) */
  ANIMATED_QUALITY?: string
  /** animations built at the same time (default 1) */
  ANIMATED_MAX_JOBS?: string
  /** requests allowed to wait for a build; more get 503 (default 24) */
  ANIMATED_MAX_QUEUE?: string
  ANIMATED_FETCH_TIMEOUT_MS?: string
  /** dir with realesrgan-ncnn-vulkan + models (needs a GPU); unset: sharp only */
  ANIMATED_ESRGAN_DIR?: string
  /** model in that dir's models/ (default realesr-animevideov3-x3) */
  ANIMATED_ESRGAN_MODEL?: string
  ANIMATED_RIFE_DIR?: string
  /**
   * Accounts (Supabase Auth + Data API). Off: the app runs without them.
   * The browser gets SUPABASE_PUBLIC_URL and the publishable key only
   * (config/utils/Supabase.mjs); yarn dev fills both from the local stack
   */
  ENABLE_SUPABASE: boolean
  SUPABASE_PUBLIC_URL?: string
  SUPABASE_PUBLISHABLE_KEY?: string
  /** Auth's redirect allowlist (comma separated), self-hosted stack */
  SUPABASE_REDIRECT_URLS?: string
  /**
   * Send-only mail of the self-hosted stack (infra/supabase): the server's
   * name (its PTR), the DKIM signed domain, the From address (@MAIL_DOMAIN)
   */
  MAIL_HOSTNAME?: string
  MAIL_DOMAIN?: string
  MAIL_FROM?: string
  /** Optional reply address for auth emails (configured privately per host) */
  MAIL_REPLY_TO?: string
  MAIL_SENDER_NAME?: string
  /** Optional authenticated outbound SMTP relay (keep credentials server-only) */
  MAIL_RELAY_HOST?: string
  MAIL_RELAY_PORT?: string
  MAIL_RELAY_USER?: string
  MAIL_RELAY_PASSWORD?: string
  MAIL_RELAY_SPF_DOMAIN?: string
  MAIL_RELAY_SPF_INCLUDE?: string
  MAIL_RELAY_DKIM_HOST?: string
  HOST: string
  PLATFORM: string
  HOSTNAME: string
  ADDRESS: string
  IS_SERVER: string
  IS_REMOTE_CRAWLER?: boolean
  DISABLE_COMPRESS: boolean
  DISABLE_OPTIMIZE: boolean
  DISABLE_DEEP_OPTIMIZE: boolean
  CRAWLER: string
  CRAWLER_SECRET_KEY: string
  ENABLE_URL_TESTING: boolean
  REDIS_HOST: any
  REDIS_PORT: any
  REDIS_PASSWORD: any
  REDIS_DB: any
  REDIS_MAX_MEMORY: any
  REDIS: boolean
  [key: string]: string | boolean | undefined
}

export const PROCESS_ENV = (() => {
  dotenv.config({
    path: path.resolve(__dirname, '../../.env'),
  })

  switch (ENV_MODE) {
    case 'development':
      break
    case 'staging':
      dotenv.config({
        path: path.resolve(__dirname, '../../.env.staging'),
        override: true,
      })
      break
    case 'uat':
      dotenv.config({
        path: path.resolve(__dirname, '../../.env.uat'),
        override: true,
      })
      break
    default:
      dotenv.config({
        path: path.resolve(__dirname, '../../.env.production'),
        override: true,
      })
      break
  }

  // Add private per-machine settings to the app config only. In particular,
  // do not place an SMTP API key on process.env, which child processes inherit.
  const localEnvPath = path.resolve(__dirname, '../../.env.local')
  const localEnv = fs.existsSync(localEnvPath)
    ? dotenv.parse(fs.readFileSync(localEnvPath))
    : {}
  const tmpProcessEnv = {
    ...(process.env as IProcessENV),
    ...localEnv,
  } as IProcessENV

  tmpProcessEnv.BUILD_TOOL = 'vite'
  tmpProcessEnv.RESET_RESOURCE = true

  if (process.env.IS_REMOTE_CRAWLER !== undefined) {
    tmpProcessEnv.IS_REMOTE_CRAWLER = ['false', '0', ''].includes(
      process.env.IS_REMOTE_CRAWLER as string
    )
      ? false
      : true
  }
  tmpProcessEnv.DISABLE_COMPRESS = Boolean(
    process.env.DISABLE_COMPRESS === undefined
      ? false
      : ['true', '1'].includes(
          (process.env.DISABLE_COMPRESS || '').toLowerCase()
        )
  )
  tmpProcessEnv.DISABLE_DEEP_OPTIMIZE =
    process.env.DISABLE_DEEP_OPTIMIZE === undefined
      ? false
      : ['true', '1'].includes(
          (process.env.DISABLE_DEEP_OPTIMIZE || '').toLowerCase()
        )
  tmpProcessEnv.DISABLE_OPTIMIZE =
    process.env.DISABLE_OPTIMIZE === undefined
      ? false
      : ['true', '1'].includes(
          (process.env.DISABLE_OPTIMIZE || '').toLowerCase()
        )
  tmpProcessEnv.ENABLE_URL_TESTING =
    process.env.ENABLE_URL_TESTING === undefined
      ? false
      : ['true', '1'].includes(
          (process.env.ENABLE_URL_TESTING || '').toLowerCase()
        )

  tmpProcessEnv.ENABLE_SUPABASE = ['true', '1'].includes(
    (process.env.ENABLE_SUPABASE || '').toLowerCase()
  )

  tmpProcessEnv.REDIS =
    process.env.REDIS === undefined
      ? false
      : ['true', '1'].includes((process.env.REDIS || '').toLowerCase())

  return tmpProcessEnv
})()
