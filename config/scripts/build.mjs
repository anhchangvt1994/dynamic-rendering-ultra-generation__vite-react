import { spawn } from 'node:child_process'
import { findChunkCycles } from '../utils/ChunkCycles.mjs'

function runCommand(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'inherit', shell: false })
    child.once('error', reject)
    child.once('close', (code, signal) => {
      if (code === 0) resolve()
      else
        reject(new Error(`${command} exited with ${signal || `code ${code}`}`))
    })
  })
}

async function runScript() {
  try {
    await runCommand(process.execPath, [
      '-r',
      'sucrase/register',
      'server/src/utils/BeforeBuildHandler.ts',
    ])

    const checks = await Promise.allSettled([
      // NOTE - TypeScript 7 (native) is a type-checker only, ~6x faster than the
      // JS tsc; typescript-eslint keeps using TypeScript 5. Run through node so
      // it also works on Windows (no .bin shim)
      runCommand(process.execPath, [
        'node_modules/typescript-native/bin/tsc',
        '--incremental',
        '--tsBuildInfoFile',
        'node_modules/.cache/build-tsconfig.tsbuildinfo',
      ]),
      runCommand(process.execPath, [
        'node_modules/eslint/bin/eslint.js',
        'src/**/*.{t,j}s{,x}',
        '--no-error-on-unmatched-pattern',
        '--quiet',
        '--cache',
        '--cache-strategy',
        'content',
        '--cache-location',
        'node_modules/.cache/build-eslint',
      ]),
    ])
    const failedCheck = checks.find((result) => result.status === 'rejected')
    if (failedCheck) throw failedCheck.reason

    const staging = process.env.DEPLOY_STAGING_DIR
    await runCommand(process.execPath, [
      'node_modules/vite/bin/vite.js',
      'build',
      ...(staging ? ['--outDir', `${staging}/dist`] : []),
    ])

    const cycles = findChunkCycles(staging ? `${staging}/dist` : 'dist')
    if (cycles.length)
      throw new Error(
        `Built chunks import each other (pages would fail to load):\n${cycles.join('\n')}\nMove the modules they share into their own chunk (config/vite.production.config/utils/splitChunkPageParts.ts).`
      )

    if (!staging)
      await runCommand(process.execPath, [
        '-r',
        'sucrase/register',
        'server/src/utils/AfterBuildHandler.ts',
      ])
  } catch (err) {
    console.error(err.message)
    process.exitCode = 1
  }
}

runScript()
