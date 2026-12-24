/** Copy for the Gym card's pre-battle win-chance estimate. headline is null whenever there is no number to show. */
export function winChanceText(state) {
  switch (state?.status) {
    case 'running':
      return { headline: null, note: 'Đang mô phỏng 32 trận Auto…', error: false }
    case 'done':
      return {
        headline: `Auto thắng khoảng ${state.summary.percent}% (trong 150 lượt)`,
        note: `Ước tính từ ${state.summary.samples} trận mô phỏng với đội hình hiện tại và Auto mặc định; đội hình đối thủ mỗi trận có thể khác.`,
        error: false,
      }
    case 'unavailable':
      return {
        headline: null,
        note: state.reason === 'held-item' ? 'Chưa ước tính cho đội có Pokémon giữ vật phẩm.' : 'Đội hình đang trống, chưa ước tính được.',
        error: false,
      }
    case 'failed':
      return {
        headline: null,
        note: state.code === 'deadline' ? 'Mô phỏng quá 30 giây trên máy này, chưa có ước tính.' : 'Chưa mô phỏng được, hãy thử lại.',
        error: true,
      }
    default:
      return { headline: null, note: null, error: false }
  }
}
