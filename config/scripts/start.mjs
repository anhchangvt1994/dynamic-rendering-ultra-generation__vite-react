import preflight from '../utils/Preflight.mjs'
import runCommand from '../utils/RunCommand.mjs'

async function runScript() {
  try {
    await preflight()

    await runCommand(process.execPath, ['server/server-build.js'], { shell: false })

    await runCommand(process.execPath, [
      '-r', 'sucrase/register', 'server/dist/index.uws.js',
    ], { shell: false, env: { ...process.env, ENV: 'production' } })
  } catch (err) {
    console.error(err.message)
    process.exit(1)
  }
}

runScript()
