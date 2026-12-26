import test from 'node:test'
import assert from 'node:assert/strict'
import { compareText, deadlineText, errorText, fitsMoves, reasonText, roleText, undoText } from './moveAdviceText.mjs'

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

test('advice stays on screen for the set it was made for and the set it saved, not for one picked elsewhere', () => {
  const member = { before: ['tackle', 'growl', null, null], after: ['surf', 'growl', 'bite', null] }
  assert.equal(fitsMoves(member, ['tackle', 'growl']), true)
  assert.equal(fitsMoves(member, ['surf', 'growl', 'bite', null]), true)
  assert.equal(fitsMoves(member, ['tackle', 'growl', 'bite', null]), false)
})

test('undo names each move that did not come back and why', () => {
  assert.equal(undoText([], 2), 'Đã trả lại bộ chiêu cũ.')
  const kept = [{ name: 'Raichu', move: 'Bubble', reason: 'Cần cấp 40' }]
  assert.equal(undoText(kept, 2), 'Đã trả lại các chiêu lấy lại được. Chưa lấy lại được: Bubble của Raichu (Cần cấp 40).')
  assert.equal(undoText(kept, 0), 'Chưa lấy lại được: Bubble của Raichu (Cần cấp 40).')
})

test('an error names the Pokémon left half changed; a page that failed to load is not shown in English', () => {
  assert.equal(errorText({ code: 'partial', message: 'Mất kết nối. Một số Pokémon mới đổi được một phần chiêu.', uids: ['a', 'b'] }, 'save', (u) => ({ a: 'Raichu', b: 'Mew' })[u]), 'Mất kết nối. Một số Pokémon mới đổi được một phần chiêu: Raichu, Mew.')
  assert.equal(errorText(TypeError('Failed to fetch dynamically imported module'), 'load'), 'Chưa làm được, hãy thử lại.')
  assert.match(errorText({ code: 'deadline', message: 'Took too long' }, 'load'), /30 giây/)
  assert.equal(errorText(Error('Đội hình đang trống.'), 'load'), 'Đội hình đang trống.')
})
