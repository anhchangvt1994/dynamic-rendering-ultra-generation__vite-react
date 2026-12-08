// Role names and labels only: no battle data, so cheap pages (the map's
// auto-battle setup) can use them without loading every move and species.
export const TACTICAL_ROLES = ['tank', 'support', 'brawler', 'ranged', 'disruptor']

export const ROLE_META = {
  tank: {
    id: 'tank',
    label: 'Đỡ đòn',
    short: 'Đỡ đòn',
    soccer: 'Hậu vệ',
    col: 0,
    summary: 'Đứng sát lưới chắn đòn thẳng, hút sát thương và giữ nhịp cho đồng đội.',
  },
  support: {
    id: 'support',
    label: 'Hỗ trợ',
    short: 'Hỗ trợ',
    soccer: 'Tiền vệ',
    col: 0,
    summary: 'Dựng màn chắn, tăng tốc, hồi HP hoặc giải trạng thái cho cả đội.',
  },
  brawler: {
    id: 'brawler',
    label: 'Đấu sĩ',
    short: 'Đấu sĩ',
    soccer: 'Tiền đạo',
    col: 1,
    summary: 'Núp sau tuyến trước để tự buff rồi áp sát tung đòn dứt điểm mạnh.',
  },
  ranged: {
    id: 'ranged',
    label: 'Tầm xa',
    short: 'Tầm xa',
    soccer: 'Xạ thủ',
    col: 2,
    summary: 'Giữ hàng cuối, tận dụng tốc độ né đòn và xoay chiêu tầm xa gây áp lực.',
  },
  disruptor: {
    id: 'disruptor',
    label: 'Phá rối',
    short: 'Phá rối',
    soccer: 'Đánh chặn',
    col: 1,
    summary: 'Gây trạng thái bất lợi, hạ chỉ số, đánh rơi vật phẩm và dọn mục tiêu yếu.',
  },
}
