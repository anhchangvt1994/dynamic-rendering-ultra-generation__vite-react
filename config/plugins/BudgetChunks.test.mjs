import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { rolldown } from 'rolldown'
import BudgetChunks, { splitData } from './BudgetChunks.mjs'
import { findChunkCycles } from '../utils/ChunkCycles.mjs'

test('shards reconstruct nested arrays and objects without changing values or order', () => {
  for (const value of [
    {
      a: Array.from({ length: 60 }, (_, i) => ({
        id: i,
        name: 'abc'.repeat(20),
      })),
      b: { x: 'test' },
      c: [],
    },
    Array.from({ length: 50 }, (_, i) => [i, { x: 'xyz'.repeat(30) }]),
  ]) {
    const values = new Map()
    const emit = (part) => {
      const id = `id${values.size}`
      values.set(id, evaluate(part))
      return id
    }
    function evaluate(part) {
      if (typeof part === 'string') return JSON.parse(part)
      const names = part.imports.map(([name]) => name)
      const args = part.imports.map(([, id]) => values.get(id))
      return Function(...names, `return (${part.expression})`)(...args)
    }
    assert.deepEqual(evaluate(splitData(value, emit, 200)), value)
  }
})

test('real generated battle data exports survive a split build with no chunk cycles', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'budget-chunks-'))
  try {
    const input = path.resolve('src/pages/BattlePage/data/battle-data.mjs')
    const bundle = await rolldown({
      input,
      preserveEntrySignatures: 'allow-extension',
      plugins: [BudgetChunks()],
    })
    await bundle.write({
      dir: root,
      format: 'es',
      entryFileNames: 'entry.mjs',
      chunkFileNames: '[name]-[hash].mjs',
    })
    await bundle.close()
    const actual = await import(
      pathToFileURL(path.join(root, 'entry.mjs')).href
    )
    const expected = await import(pathToFileURL(input).href)
    assert.deepEqual(actual.MOVES, expected.MOVES)
    assert.deepEqual(actual.SPECIES, expected.SPECIES)
    assert.deepEqual(findChunkCycles(root), [])
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
