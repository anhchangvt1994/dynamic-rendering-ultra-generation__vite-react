import fs from 'fs'
import path from 'path'
import ServerConfig from '../../server.config'
import Console from '../ConsoleHandler'
import { PROCESS_ENV } from '../InitEnv'

export const getPagesPath = () => {
  const pagesPath = PROCESS_ENV.IS_SERVER
    ? (() => {
        let root = '/tmp'
        if (ServerConfig.rootCache) {
          if (fs.existsSync(ServerConfig.rootCache)) {
            root = ServerConfig.rootCache
          } else {
            try {
              fs.mkdirSync(ServerConfig.rootCache, { recursive: true })
              root = ServerConfig.rootCache
            } catch (err) {
              Console.error(err.message)
            }
          }
        }

        if (fs.existsSync(root)) return root + '/pages'

        return path.resolve(
          __dirname,
          '../../puppeteer-ssr/utils/Cache.worker/pages'
        )
      })()
    : path.resolve(__dirname, '../../puppeteer-ssr/utils/Cache.worker/pages')

  if (!fs.existsSync(pagesPath)) {
    try {
      fs.mkdirSync(pagesPath, { recursive: true })
    } catch (err) {
      Console.error(err)
    }
  }

  if (fs.existsSync(pagesPath) && !fs.existsSync(`${pagesPath}/info`)) {
    try {
      fs.mkdirSync(`${pagesPath}/info`, { recursive: true })
    } catch (err) {
      Console.error(err)
    }
  }

  return pagesPath
} // getPagesPath

export const getViewsPath = () => {
  const viewsPath = PROCESS_ENV.IS_SERVER
    ? (() => {
        let root = '/tmp'
        if (ServerConfig.rootCache) {
          if (fs.existsSync(ServerConfig.rootCache)) {
            root = ServerConfig.rootCache
          } else {
            try {
              fs.mkdirSync(ServerConfig.rootCache, { recursive: true })
              root = ServerConfig.rootCache
            } catch (err) {
              Console.error(err.message)
            }
          }
        }

        if (fs.existsSync(root)) return root + '/views'

        return path.resolve(
          __dirname,
          '../../puppeteer-ssr/utils/Cache.worker/views'
        )
      })()
    : path.resolve(__dirname, '../../puppeteer-ssr/utils/Cache.worker/views')

  if (!fs.existsSync(viewsPath)) {
    try {
      fs.mkdirSync(viewsPath, { recursive: true })
    } catch (err) {
      console.error(err)
    }
  }

  if (fs.existsSync(viewsPath) && !fs.existsSync(`${viewsPath}/info`)) {
    try {
      fs.mkdirSync(`${viewsPath}/info`, { recursive: true })
    } catch (err) {
      Console.error(err)
    }
  }

  return viewsPath
} // getViewsPath

export const getDataPath = () => {
  return PROCESS_ENV.IS_SERVER
    ? (() => {
        let root = '/tmp'
        if (ServerConfig.rootCache) {
          if (fs.existsSync(ServerConfig.rootCache)) {
            root = ServerConfig.rootCache
          } else {
            try {
              fs.mkdirSync(ServerConfig.rootCache, { recursive: true })
              root = ServerConfig.rootCache
            } catch (err) {
              Console.error(err.message)
            }
          }
        }

        if (fs.existsSync(root)) return root + '/data'

        return path.resolve(__dirname, '../../api/utils/CacheManager/data')
      })()
    : path.resolve(__dirname, '../../api/utils/CacheManager/data')
} // getDataPath

export const getStorePath = () => {
  return PROCESS_ENV.IS_SERVER
    ? (() => {
        let root = '/tmp'
        if (ServerConfig.rootCache) {
          if (fs.existsSync(ServerConfig.rootCache)) {
            root = ServerConfig.rootCache
          } else {
            try {
              fs.mkdirSync(ServerConfig.rootCache, { recursive: true })
              root = ServerConfig.rootCache
            } catch (err) {
              Console.error(err.message)
            }
          }
        }

        if (fs.existsSync(root)) return root + '/store'

        return path.resolve(__dirname, '../../api/utils/CacheManager/store')
      })()
    : path.resolve(__dirname, '../../api/utils/CacheManager/store')
} // getStorePath

export const getUserDataPath = () => {
  return PROCESS_ENV.IS_SERVER
    ? (() => {
        const tmpPath = '/tmp'
        if (fs.existsSync(tmpPath)) return tmpPath + '/browsers'

        return path.resolve(__dirname, '../../puppeteer-ssr/browsers')
      })()
    : path.resolve(__dirname, '../../puppeteer-ssr/browsers')
} // getUserDataPath

export const getWorkerManagerPath = () => {
  return PROCESS_ENV.IS_SERVER
    ? (() => {
        const tmpPath = '/tmp'
        if (fs.existsSync(tmpPath)) return tmpPath + '/WorkerManager'

        return path.resolve(__dirname, '../../utils/WorkerManager')
      })()
    : path.resolve(__dirname, '../../utils/WorkerManager')
} // getWorkerManagerPath

export const getResourcePath = () => {
  return PROCESS_ENV.IS_SERVER
    ? (() => {
        let root = '/tmp'
        if (ServerConfig.rootCache) {
          if (fs.existsSync(ServerConfig.rootCache)) {
            root = ServerConfig.rootCache
          } else {
            try {
              fs.mkdirSync(ServerConfig.rootCache, { recursive: true })
              root = ServerConfig.rootCache
            } catch (err) {
              Console.error(err.message)
            }
          }
        }

        if (fs.existsSync(root)) return root + '/resources'

        return path.resolve(__dirname, '../../../resources')
      })()
    : path.resolve(__dirname, '../../../resources')
} // getResourcePath

/**
 * Where api/image reads the Pokémon art built by `yarn build:pokemon-art`
 * (<dir>/<key>/{anim.webp,rig.json,sheet-N.webp,flow.webp,flow-lo.webp,eye.png,region.png}).
 *   1. POKEMON_ART_DIR, when set (explicit)
 *   2. on the server, when ServerConfig.rootCache is set: <rootCache>/pokemon-art
 *   3. otherwise <project root>/pokemon-art (where the CLI writes by default)
 * Never /tmp: the art is uploaded, not rebuilt on the server, so a temp folder
 * (cleaned on reboot, often a small tmpfs) silently loses or truncates it.
 * The deploy and the watcher resolve it through this same function, so all
 * three agree without any PM2 environment.
 */
export const getPokemonArtPath = () => {
  if (PROCESS_ENV.POKEMON_ART_DIR)
    return path.resolve(PROCESS_ENV.POKEMON_ART_DIR)

  if (PROCESS_ENV.IS_SERVER && ServerConfig.rootCache) {
    try {
      fs.mkdirSync(ServerConfig.rootCache, { recursive: true })
      return path.join(ServerConfig.rootCache, 'pokemon-art')
    } catch (err) {
      Console.error(err.message)
    }
  }

  return path.resolve(__dirname, '../../../../pokemon-art')
} // getPokemonArtPath
