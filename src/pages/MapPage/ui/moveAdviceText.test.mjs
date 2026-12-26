import test from 'node:test'
import assert from 'node:assert/strict'
import { compareText, deadlineText, reasonText, roleText } from './moveAdviceText.mjs'

test('a new move says why it was picked, in plain words', () => {
  assert.equal(reasonText({ superEffective: 67, stab: true, reach: false }), 'khắc hệ 67% đối thủ hay gặp, cùng hệ với Pokémon')
  assert.equal(reasonText({ superEffective: 5, stab: false, reach: true }), 'đánh được từ hàng sau')
  assert.equal(reasonText({ superEffective: 0, stab: false, reach: false, newType: true }), 'thêm hệ tấn công')
  assert.equal(reasonText({ superEffective: 0, stab: false, reach: false, stronger: true }), 'mạnh hơn chiêu cùng hệ đang có')
  assert.equal(reasonText({ superEffective: 0, stab: false, reach: false }), 'có ích hơn chiêu bị thay')
  assert.equal(reasonText({ status: true, role: 'tank' }), 'hợp vai trò Đỡ đòn')
})

test('a role that follows the moves is announced; one that stays is just named', () => {
  assert.equal(roleText({ roleBefore: 'brawler', roleAfter: 'ranged' }), 'Đấu sĩ → Tầm xa')
  assert.equal(roleText({ roleBefore: 'tank', roleAfter: 'tank' }), 'Đỡ đòn')
})

test('the comparison gives both counts and never calls an unclear result better', () => {
  const at = (verdict) => compareText({ oldWins: 5, newWins: 11, draws: 16, verdict })
  assert.match(at('better'), /Bộ cũ thắng 5\/16, bộ mới thắng 11\/16/)
  assert.match(at('better'), /thắng nhiều hơn rõ/)
  assert.match(at('unclear'), /chưa đủ để kết luận/i)
  assert.doesNotMatch(at('unclear'), /nhiều hơn rõ|tốt hơn/)
  assert.match(at('worse'), /nên giữ bộ cũ/)
})

test('equal counts are said plainly, and no win at all is only that', () => {
  assert.match(compareText({ oldWins: 7, newWins: 7, draws: 16, verdict: 'unclear' }), /thắng 7\/16.*thắng 7\/16\. Hai bộ thắng như nhau\./)
  assert.match(compareText({ oldWins: 0, newWins: 0, draws: 16, verdict: 'unclear' }), /Cả hai bộ đều không thắng trận nào trong 16 trận, nên chưa so được/)
})

test('a timeout names what is missing: only a comparison leaves advice on screen', () => {
  assert.match(deadlineText('sim'), /chưa có so sánh.*Gợi ý bên dưới vẫn dùng được/)
  assert.match(deadlineText('load'), /chưa có gợi ý/)
  assert.doesNotMatch(deadlineText('load'), /bên dưới/)
})
