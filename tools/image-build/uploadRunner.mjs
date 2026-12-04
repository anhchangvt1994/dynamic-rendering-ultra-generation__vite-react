const quoteShell = (value) => `'${value.replaceAll("'", "'\\''")}'`

/** Upload a complete inbox while preventing the watcher from adopting partial rsync writes. */
export async function uploadPokemonArt({ local, target, remote, port, dry, ssh, rsync, log = console.log }) {
  const remotePath = remote.replace(/\/+$/, '')
  const lock = `${remotePath}/.upload-lock`
  if (!dry) {
    const acquired = await ssh(`set -eu; mkdir -p -- ${quoteShell(remotePath)}; mkdir -- ${quoteShell(lock)}`)
    if (acquired.status !== 0) return { status: acquired.status ?? 1, error: 'Could not acquire upload lock; another upload may be active.' }
  }
  const args = [
    '-a', '--stats', '--exclude', 'build.json', '--exclude', '.stage',
    '-e', `ssh -p ${port}`,
    ...(dry ? ['-n', '-v'] : []),
    `${local.replace(/\/+$/, '')}/`, `${target}:${remotePath}/`,
  ]
  log(`rsync ${args.join(' ')}`)
  const result = await rsync(args)
  if (dry) return { status: result.status ?? 1 }
  if (result.status !== 0) return { status: result.status ?? 1, error: `Upload failed; inbox left intact at ${remotePath}. Lock ${lock} remains to protect it; remove only after confirming rsync stopped.` }
  const finish = await ssh(`set -eu; rmdir -- ${quoteShell(lock)}; if command -v pm2 >/dev/null 2>&1 && pm2 describe pokemon-art-watch >/dev/null 2>&1; then pm2 restart pokemon-art-watch; fi`)
  return { status: finish.status ?? 1 }
}
