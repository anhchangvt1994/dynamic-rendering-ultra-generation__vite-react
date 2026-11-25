import { ROOM_TRAIN, roomTrainBlocked } from '../build/training.mjs'

const WHY = {
  train_daily_limit: `Hôm nay đã tập đủ ${ROOM_TRAIN.dailyLimit} buổi`,
  too_hungry: 'Đói quá — hãy cho ăn trước khi tập',
  too_dirty: 'Cần tắm rửa trước khi tập',
  too_tired: 'Cần vuốt ve cho vui hơn trước khi tập',
}

const STATUS_WHY = {
  unavailable: 'Đăng nhập để tập luyện',
  loading: 'Đang tải chỉ số…',
  error: 'Không tải được chỉ số, thử tải lại trang',
}

/**
 * The room's Tập button: its label (turns left, only once the build is known) and why it is off, or null.
 * status is useBuild's ('loading' | 'ready' | 'error' | 'unavailable').
 */
export function trainView({ status, build, needs }) {
  if (status !== 'ready') return { label: 'Tập', reason: STATUS_WHY[status] ?? STATUS_WHY.loading }
  const done = build?.trainedToday ?? 0
  const limit = build?.trainDailyLimit ?? ROOM_TRAIN.dailyLimit
  const code = needs ? roomTrainBlocked(needs, done) : null
  return { label: `Tập (${Math.max(0, limit - done)}/${limit})`, reason: code ? WHY[code] : null }
}
