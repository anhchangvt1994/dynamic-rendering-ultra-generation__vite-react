/** Browser-console check of the "Bảng phong thần" panel on an already signed-in LOCAL dev account.
 * Open the team manager (/dang-nhap → Quản lý đội hình), then run:
 *   import('/scripts/pokemon-battle/rankings-browser-check.mjs').then(m => m.checkRankingsBrowser())
 * Read-only: opens/closes the panel and the first preview. Never presses "Xác nhận thay đội đang chỉnh" (the team manager autosaves on close, so that would change the real team), never saves.
 * Reports whether entries came from the live RPC; it cannot tell a real win from a fixture, so say which you ran.
 */
const until = async (predicate, what) => {
  const deadline = Date.now() + 8000
  while (!predicate()) {
    if (Date.now() > deadline) throw Error(`Timed out waiting for ${what}`)
    await new Promise((resolve) => setTimeout(resolve, 30))
  }
}

export async function checkRankingsBrowser() {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) throw Error('Local dev origin required')
  const manager = document.querySelector('[role="dialog"][aria-label="Đội hình"]')
  if (!manager) throw Error('Open the team manager first')
  const panel = manager.querySelector('section[aria-label="Bảng phong thần"]')
  if (!panel) throw Error('Rankings panel missing')
  const toggle = panel.querySelector('button[aria-expanded]')
  const wasOpen = toggle.getAttribute('aria-expanded') === 'true'
  if (!wasOpen) toggle.click()
  await until(() => panel.querySelector('select') && !panel.querySelector('[role="status"]')?.textContent.includes('Đang tải'), 'the panel to finish loading')

  const text = panel.textContent
  if (!/client báo cáo, chưa xác thực/.test(text)) throw Error('Client-reported disclaimer missing')
  if (/xác thực bằng mô phỏng server(?! )/.test(text) && !/chưa xác thực/.test(text)) throw Error('Panel claims server verification')
  if (/\d\s*%/.test(text.replace(/\d{4}-\d{2}-\d{2}/g, ''))) throw Error('A percentage appears in the rankings')
  if (/@|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(text)) throw Error('An email or UUID is visible in the rankings')
  for (const control of panel.querySelectorAll('button,select')) {
    if (control.getBoundingClientRect().height < 44) throw Error(`Control under 44px: ${control.textContent.slice(0, 30)}`)
  }
  if (panel.scrollWidth > panel.clientWidth + 1) throw Error('Horizontal overflow inside the rankings panel')
  if (panel.getBoundingClientRect().right > innerWidth + 1) throw Error('Panel extends past the viewport')

  const error = panel.querySelector('[role="alert"]')?.textContent ?? null
  const entries = [...panel.querySelectorAll('ol.br-list > li')]
  let preview = null
  if (entries.length) {
    const first = entries[0]
    const button = [...first.querySelectorAll('button')].find((b) => b.textContent.includes('Xem trước'))
    button.click()
    await until(() => button.getAttribute('aria-expanded') === 'true', 'the preview to open')
    preview = first.textContent.match(/Ghép được \d+\/\d+/)?.[0] ?? null
    if (!preview) throw Error('Preview does not state the match count')
    if (!/Không tự đổi chiêu, vai trò hay chuyển item/.test(first.textContent)) throw Error('Preview must say moves/roles/items are not changed')
    button.click()
  }
  if (!wasOpen) toggle.click()
  return { pass: true, loadError: error, entries: entries.length, preview, viewport: innerWidth }
}
