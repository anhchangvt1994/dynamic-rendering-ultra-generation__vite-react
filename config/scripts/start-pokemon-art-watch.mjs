// yarn watch:pokemon-art — puts config/scripts/watch-pokemon-art.mjs under PM2
// (name: pokemon-art-watch). Run it with the same user / PM2_HOME / environment
// as the website: the watcher resolves the art folder from ITS environment
// (POKEMON_ART_DIR, rootCache...), so it must match what the server reads.
// Already registered: it is restarted with the current environment instead of
// being started a second time. To run it in the foreground without PM2:
// yarn watch:pokemon-art:foreground
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const NAME = 'pokemon-art-watch'

const root = fileURLToPath(new URL('../../', import.meta.url))
const pm2Bin = path.join(root, 'node_modules/pm2/bin/pm2')

const runPm2 = (args, { quiet = false } = {}) =>
  spawnSync(process.execPath, [pm2Bin, ...args], {
    cwd: root,
    env: process.env,
    stdio: quiet ? 'ignore' : 'inherit',
  }).status

export function startPokemonArtWatch(pm2 = runPm2) {
  const registered = pm2(['describe', NAME], { quiet: true }) === 0
  const status = registered
    ? pm2(['restart', NAME, '--update-env'])
    : pm2([
        'start',
        path.join(root, 'config/scripts/watch-pokemon-art.mjs'),
        '--name',
        NAME,
        '--cwd',
        root,
        '--update-env',
      ])
  return { registered, status }
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const { status } = startPokemonArtWatch()
  if (status === 0)
    console.log(
      `[pokemon-art-watch] running under PM2 as "${NAME}"; logs: pm2 logs ${NAME}`
    )
  process.exit(status ?? 1)
}
