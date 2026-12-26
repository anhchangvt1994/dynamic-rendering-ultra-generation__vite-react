import test from 'node:test'
import assert from 'node:assert/strict'
import { winChanceText } from './winChanceText.mjs'

test('a finished estimate names the event, the horizon and its basis', () => {
  const t = winChanceText({ status: 'done', summary: { samples: 32, wins: 13, timeouts: 1, probability: 13 / 32, percent: 41, low: 26, high: 58 } })
  assert.equal(t.headline, 'Auto thắng khoảng 41% (trong 150 lượt)')
  assert.match(t.note, /32 trận mô phỏng/)
  assert.match(t.note, /Auto mặc định/)
  assert.match(t.note, /chưa được kiểm định/, 'real builds differ from the evaluated ones')
  assert.match(t.note, /26% đến 58%/, 'shows the sampling range')
  assert.match(t.note, /sai số lấy mẫu/)
  assert.equal(t.error, false)
})

test('research scope warns without blocking a simulation result; invalid teams still have no number', () => {
  const result=winChanceText({status:'done',evidence:'level',summary:{samples:32,percent:50,low:34,high:66}})
  assert.match(result.headline,/50%/)
  assert.match(result.note,/ngoài phạm vi kiểm định/)
  assert.match(winChanceText({ status: 'unavailable', reason: 'empty' }).note, /trống/)
  assert.match(winChanceText({ status: 'unavailable', reason: 'team-size' }).note, /1–6/)
  assert.match(winChanceText({ status: 'unavailable', reason: 'level' }).note, /1–100/)
})

test('independent suggested-team estimate is never labeled as the current saved team',()=>{
 const t=winChanceText({status:'done',teamLabel:'đội đề xuất chưa áp dụng',summary:{samples:32,percent:50,low:34,high:66}})
 assert.match(t.note,/đội đề xuất chưa áp dụng/)
 assert.doesNotMatch(t.note,/với đội hình hiện tại/)
})

test('running, idle and failures have their own text; failures are errors without a number', () => {
  assert.match(winChanceText({ status: 'running' }).note, /Đang mô phỏng/)
  assert.equal(winChanceText({ status: 'idle' }).headline, null)
  const late = winChanceText({ status: 'failed', code: 'deadline' })
  assert.equal(late.headline, null)
  assert.equal(late.error, true)
  assert.match(late.note, /30 giây/)
  assert.match(winChanceText({ status: 'failed', code: 'worker' }).note, /thử lại/i)
  assert.match(winChanceText({ status: 'failed', code: 'unknown' }).note, /thử lại/i)
})

test('the estimate says when it played with the saved roles', () => {
  const t = winChanceText({ status: 'done', savedRoles: true, evidence: 'roles', summary: { samples: 32, percent: 50, low: 34, high: 66 } })
  assert.match(t.note, /vai trò bạn đã lưu/)
  assert.doesNotMatch(t.note, /Auto mặc định/)
  assert.match(t.note, /ngoài phạm vi kiểm định/)
})
