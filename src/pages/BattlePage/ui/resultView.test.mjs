import test from 'node:test'
import assert from 'node:assert/strict'
import { resultView } from './resultView.mjs'

test('result view only returns a concise title and short outcome line', () => {
  assert.deepEqual(resultView({ winner: 0 }, 'Brock'), { title: 'CHIẾN THẮNG!', message: 'Bạn đã thắng Brock!' })
  assert.deepEqual(resultView({ winner: 1 }, 'Misty'), { title: 'THUA CUỘC', message: 'Misty đã thắng trận này.' })
  assert.deepEqual(resultView({ winner: 'draw' }, 'Gary'), { title: 'TRẬN HOÀ!', message: 'Hai bên đều kiệt sức.' })
})
