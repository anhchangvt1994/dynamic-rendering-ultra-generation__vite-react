import test from 'node:test'
import assert from 'node:assert/strict'
import { resultView } from './resultView.mjs'

test('result view only returns a concise title and short outcome line', () => {
  assert.deepEqual(resultView({ winner: 0 }, 'Brock'), { title: 'CHIẾN THẮNG!', message: 'Bạn đã thắng Brock!' })
  assert.deepEqual(resultView({ winner: 1 }, 'Misty'), { title: 'THUA CUỘC', message: 'Misty đã thắng trận này.' })
  assert.deepEqual(resultView({ winner: 'draw' }, 'Gary'), { title: 'TRẬN HOÀ!', message: 'Hai bên đều kiệt sức.' })
})

test('a stalemate says why the battle ended, and who led on HP', () => {
  const why = 'Không bên nào gây được sát thương suốt nhiều lượt nên trận kết thúc.'
  assert.deepEqual(resultView({ winner: 'draw', stalemate: true }, 'Gary'), { title: 'TRẬN HOÀ!', message: 'Hai bên đều kiệt sức.', reason: `${why} HP hai bên ngang nhau.` })
  assert.deepEqual(resultView({ winner: 0, stalemate: true }, 'Brock'), { title: 'CHIẾN THẮNG!', message: 'Bạn đã thắng Brock!', reason: `${why} Bạn còn nhiều HP hơn.` })
  assert.deepEqual(resultView({ winner: 1, stalemate: true }, 'Misty'), { title: 'THUA CUỘC', message: 'Misty đã thắng trận này.', reason: `${why} Misty còn nhiều HP hơn.` })
})
