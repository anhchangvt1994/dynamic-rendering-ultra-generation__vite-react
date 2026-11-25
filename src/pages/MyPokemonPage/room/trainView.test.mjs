import test from 'node:test'
import assert from 'node:assert/strict'
import { trainView } from './trainView.mjs'

const fine = { hunger: 90, clean: 90, fun: 90 }

test('ready: turns left in the label, no reason', () => {
  assert.deepEqual(trainView({ status: 'ready', build: { trainedToday: 1, trainDailyLimit: 3 }, needs: fine }), { label: 'Tập (2/3)', reason: null })
})

test('loading shows no count it does not know yet', () => {
  assert.deepEqual(trainView({ status: 'loading', build: null, needs: fine }), { label: 'Tập', reason: 'Đang tải chỉ số…' })
})

test('a failed load says so instead of loading forever', () => {
  assert.deepEqual(trainView({ status: 'error', build: null, needs: fine }), { label: 'Tập', reason: 'Không tải được chỉ số, thử tải lại trang' })
})

test('signed out', () => {
  assert.equal(trainView({ status: 'unavailable', build: null, needs: fine }).reason, 'Đăng nhập để tập luyện')
})

test('needs and the daily limit block with their reason', () => {
  assert.equal(trainView({ status: 'ready', build: { trainedToday: 3, trainDailyLimit: 3 }, needs: fine }).reason, 'Hôm nay đã tập đủ 3 buổi')
  assert.equal(trainView({ status: 'ready', build: { trainedToday: 0 }, needs: { ...fine, hunger: 10 } }).reason, 'Đói quá — hãy cho ăn trước khi tập')
  assert.equal(trainView({ status: 'ready', build: { trainedToday: 0 }, needs: { ...fine, clean: 10 } }).reason, 'Cần tắm rửa trước khi tập')
  assert.equal(trainView({ status: 'ready', build: { trainedToday: 0 }, needs: { ...fine, fun: 10 } }).reason, 'Cần vuốt ve cho vui hơn trước khi tập')
})
