import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  NAME,
  startPokemonArtWatch,
} from '../../config/scripts/start-pokemon-art-watch.mjs'

test('starts the watcher under PM2 with the current environment when it is not registered', () => {
  const calls = []
  const result = startPokemonArtWatch((args) => {
    calls.push(args)
    return args[0] === 'describe' ? 1 : 0
  })
  assert.equal(result.registered, false)
  assert.equal(result.status, 0)
  const start = calls.find(([command]) => command === 'start')
  assert.match(start[1], /watch-pokemon-art\.mjs$/)
  assert.equal(start[start.indexOf('--name') + 1], NAME)
  assert.ok(start.includes('--update-env'))
})

test('restarts instead of starting a duplicate when it is already registered', () => {
  const calls = []
  const result = startPokemonArtWatch((args) => {
    calls.push(args)
    return 0
  })
  assert.equal(result.registered, true)
  assert.deepEqual(calls[1], ['restart', NAME, '--update-env'])
  assert.equal(
    calls.some(([command]) => command === 'start'),
    false
  )
})
