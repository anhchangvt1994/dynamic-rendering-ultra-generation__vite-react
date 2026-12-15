/** Browser-console check of the "Phân tích đội" panel on an already signed-in LOCAL dev account.
 * Open the team manager (/dang-nhap → Quản lý đội hình), then run:
 *   import('/scripts/pokemon-battle/insights-browser-check.mjs').then(m => m.checkTeamInsights())
 * Read-only: it expands and collapses the panel, never presses Áp dụng.
 */
const until = async (predicate, what) => {
  const deadline = Date.now() + 5000
  while (!predicate()) {
    if (Date.now() > deadline) throw Error(`Timed out waiting for ${what}`)
    await new Promise((resolve) => setTimeout(resolve, 30))
  }
}

export async function checkTeamInsights() {
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) throw Error('Local dev origin required')
  const manager = document.querySelector('[role="dialog"][aria-label="Đội hình"]')
  if (!manager) throw Error('Open the team manager first')
  const panel = manager.querySelector('section[aria-label="Phân tích đội hình"]')
  if (!panel) throw Error('Insights panel missing')
  const toggle = panel.querySelector('button[aria-expanded]')
  if (toggle.getBoundingClientRect().height < 44) throw Error('Toggle target under 44px')
  const wasOpen = toggle.getAttribute('aria-expanded') === 'true'
  if (!wasOpen) toggle.click()
  await until(() => toggle.getAttribute('aria-expanded') === 'true' && panel.querySelector('.ti-note'), 'the panel to open')

  if (!/không phải dự đoán tỷ lệ thắng/.test(panel.textContent)) throw Error('Disclaimer missing')
  if (/\d\s*%/.test(panel.textContent)) throw Error('A percentage is shown in the insights')
  const strips = [...panel.querySelectorAll('ul.ti-strip')]
  if (strips.length && (strips.length !== 2 || strips.some((s) => s.children.length !== 18))) throw Error('Each diagram needs 18 cells')
  for (const cell of panel.querySelectorAll('.ti-cell')) {
    if (!cell.getAttribute('aria-label') || !cell.textContent.trim()) throw Error('Diagram cell without a name or symbol')
  }
  for (const button of panel.querySelectorAll('.ti-btn')) {
    if (button.getBoundingClientRect().height < 44) throw Error('Action button under 44px')
  }
  // only the panel itself: the team deck row above it has its own pre-existing few-pixel spill at 320px
  if (panel.scrollWidth > panel.clientWidth + 1) throw Error('Horizontal overflow inside the insights panel')
  // move advice is advisory: a link out, never an Áp dụng (setting a move cannot be undone)
  for (const card of panel.querySelectorAll('.ti-card')) {
    if (card.querySelector('a') && [...card.querySelectorAll('button')].some((b) => b.textContent === 'Áp dụng')) throw Error('Move advice must not have Áp dụng')
  }
  const right = panel.getBoundingClientRect().right
  if (right > innerWidth + 1) throw Error(`Panel extends past the viewport (${Math.round(right)} > ${innerWidth})`)

  const result = {
    pass: true,
    findings: panel.querySelectorAll('.ti-finding').length,
    suggestions: panel.querySelectorAll('.ti-card').length,
    cells: panel.querySelectorAll('.ti-cell').length,
  }
  if (!wasOpen) toggle.click()
  return result
}
