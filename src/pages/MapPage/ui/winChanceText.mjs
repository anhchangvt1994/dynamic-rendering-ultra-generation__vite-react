const UNAVAILABLE = {
  empty: 'Đội hình đang trống, chưa ước tính được.',
  'held-item': 'Chưa ước tính cho đội có Pokémon giữ vật phẩm.',
  'team-size': 'Chỉ ước tính cho đội có 4–6 Pokémon.',
  level: 'Chỉ ước tính khi mọi Pokémon trong đội ở level 27–46.',
}

/** Copy for the Gym card's pre-battle win-chance estimate. headline is null whenever there is no number to show. */
export function winChanceText(state) {
  switch (state?.status) {
    case 'running':
      return { headline: null, note: 'Đang mô phỏng 32 trận Auto…', error: false }
    case 'done':
      return {
        headline: `Auto thắng khoảng ${state.summary.percent}% (trong 150 lượt)`,
        note: `Ước tính từ ${state.summary.samples} trận mô phỏng với đội hình hiện tại và Auto mặc định (sai số lấy mẫu: ${state.summary.low}% đến ${state.summary.high}%); đội hình đối thủ mỗi trận có thể khác. Độ chính xác chưa được kiểm định với IV/EV và chiêu thức riêng của đội bạn.`,
        error: false,
      }
    case 'unavailable':
      return {
        headline: null,
        note: UNAVAILABLE[state.reason] ?? 'Chưa ước tính được cho đội này.',
        error: false,
      }
    case 'failed':
      return {
        headline: null,
        note: state.code === 'deadline' ? 'Quá 30 giây chưa xong nên đã dừng, chưa có ước tính.' : 'Chưa mô phỏng được, hãy thử lại.',
        error: true,
      }
    default:
      return { headline: null, note: null, error: false }
  }
}
