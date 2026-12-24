import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { beforeEach, describe, test } from 'node:test'

const require = createRequire(import.meta.url)
require('sucrase/register')
const { PROCESS_ENV } = require('../../utils/InitEnv.ts')
const ServerConfig = require('../../server.config.ts').default
const uws = require('./FormatUrl.uws.ts')
const express = require('./FormatUrl.ts')

const SITE = 'https://site.test'
const INTERNAL = 'http://127.0.0.1:6379/private'

const servers = {
  uws: (query) =>
    uws.getUrl({ urlForCrawler: '/pokemon/25' }, { getQuery: (name) => query[name] ?? '' }),
  express: (query) => express.getUrl({ url: '/pokemon/25?ref=a', headers: {}, query }),
}

describe('the URL a server renders', () => {
  beforeEach(() => {
    PROCESS_ENV.BASE_URL = SITE
    PROCESS_ENV.ENABLE_URL_TESTING = false
    ServerConfig.isRemoteCrawler = false
  })

  for (const [name, getUrl] of Object.entries(servers)) {
    test(`${name}: a normal server renders only its own page, whatever ?url= says`, () => {
      assert.equal(getUrl({ url: INTERNAL }), `${SITE}/pokemon/25`)
    })

    test(`${name}: a remote crawler renders the ?url= its main server sends`, () => {
      ServerConfig.isRemoteCrawler = true
      assert.equal(getUrl({ url: 'https://main.test/a' }), 'https://main.test/a')
      assert.equal(getUrl({}), `${SITE}/pokemon/25`)
    })

    test(`${name}: urlTesting works only while URL testing is enabled`, () => {
      assert.equal(getUrl({ urlTesting: 'https://big.test' }), `${SITE}/pokemon/25`)
      PROCESS_ENV.ENABLE_URL_TESTING = true
      assert.equal(getUrl({ urlTesting: 'https://big.test' }), 'https://big.test')
      assert.equal(getUrl({ url: INTERNAL }), `${SITE}/pokemon/25`)
    })
  }
})
