import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { beforeEach, describe, test } from 'node:test'

const require = createRequire(import.meta.url)
require('sucrase/register')
const { PROCESS_ENV } = require('../InitEnv.ts')
const { defineServerConfig } = require('./index.ts')

const roles = [
  ['a main server', false],
  ['a remote crawler', true],
]

describe('the remote crawler secret key', () => {
  beforeEach(() => {
    delete PROCESS_ENV.CRAWLER_SECRET_KEY
    delete PROCESS_ENV.CRAWLER
  })

  for (const [role, isRemote] of roles) {
    describe(role, () => {
      beforeEach(() => {
        PROCESS_ENV.IS_REMOTE_CRAWLER = isRemote
      })

      test('reads it from the environment, which wins over server.config', () => {
        PROCESS_ENV.CRAWLER_SECRET_KEY = 'from-env'
        assert.equal(defineServerConfig({ crawlerSecretKey: 'from-config' }).crawlerSecretKey, 'from-env')
      })

      test('falls back to server.config', () => {
        assert.equal(defineServerConfig({ crawlerSecretKey: 'from-config' }).crawlerSecretKey, 'from-config')
      })

      test('has none when nothing is set', () => {
        assert.ok(!defineServerConfig({}).crawlerSecretKey)
      })
    })
  }

  test('a remote crawler still never forwards to another crawler', () => {
    PROCESS_ENV.IS_REMOTE_CRAWLER = true
    PROCESS_ENV.CRAWLER = 'https://elsewhere.test'
    assert.equal(defineServerConfig({ crawler: 'https://elsewhere.test' }).crawler, '')
  })
})
