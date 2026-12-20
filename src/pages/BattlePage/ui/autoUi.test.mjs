import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8')

test('AutoSetupModal has dialog a11y, Esc/Tab trap, speed/toggle, formation summary, /dang-nhap link, and no rule builder', () => {
  const src = read('./AutoSetupModal.tsx')
  assert.match(src, /role="dialog"/)
  assert.match(src, /aria-modal="true"/)
  assert.match(src, /Escape/)
  assert.match(src, /onCloseRef/)
  assert.match(src, /\}, \[\]\)/)
  assert.match(src, /e\.key === 'Tab'/)
  assert.match(src, /Lưu mặc định/)
  assert.match(src, /prefers-reduced-motion/)
  assert.match(src, /\/dang-nhap/)
  assert.match(src, /selectOpeningFormation|ROLE_META/)
  assert.ok(!src.includes('AUTO_PRESETS') && !src.includes('CONDITION_KINDS') && !src.includes('presetScript'))
})

test('BattlePage styles define compact in-battle Auto bar with 320px responsiveness and reduced-motion rule', () => {
  const css = read('../styles.tsx')
  assert.match(css, /\.bt-auto-bar\b/)
  assert.match(css, /\.bt-auto-btn\[data-on='true'\]/)
  assert.ok(css.slice(css.lastIndexOf('prefers-reduced-motion')).includes('.bt-auto-btn'))
})

test('Map InfoCard wires pre-battle Auto/speed controls and AutoSetupModal into battleUrl', () => {
  const card = read('../../MapPage/ui/InfoCard.tsx')
  assert.match(card, /AutoSetupModal/)
  assert.match(card, /readCachedAutoConfig/)
  assert.match(card, /loadAutoConfig/)
  assert.match(card, /battleUrl\(\{[^}]*auto:\s*autoOn[^}]*speed/)
})

test('GameSheet runs off-thread Auto turns with cancellation guard, cleanups, pause on manual click, and passes timeScale', () => {
  const gs = read('./GameSheet.tsx')
  const ub = read('../session/useBattle.ts')
  assert.match(ub, /chooseAuto/)
  assert.match(gs, /b\.chooseAuto/)
  assert.match(gs, /cancelled/)
  assert.match(gs, /decideAutoReplacement/)
  assert.match(gs, /useBattle\([^\n]*\{\s*timeScale:\s*speed,\s*auto:\s*autoOn\s*\}/)
  assert.match(gs, /timeScale:\s*speed/)
  assert.match(gs, /clearTimeout/)
  assert.match(gs, /Đã tạm dừng Auto/)
  assert.match(gs, /AutoSetupModal/)
  assert.match(gs, /config=\{\{\s*\.\.\.autoConfig,\s*enabled:\s*autoOn,\s*speed\s*\}\}/)
  assert.match(gs, /onApplyBattle=\{\(next\)\s*=>\s*\{[^}]*setAutoOn\(next\.enabled\)[^}]*setSpeed\(next\.speed/)
})

test('TeamManager on /dang-nhap configures tactical roles and live 3x3 opening formation', () => {
  const tm = read('../../MiniGamePage/trainer/TeamManager.tsx')
  const ed = read('../../MiniGamePage/trainer/TeamRolesEditor.tsx')
  const tc = read('../../AccountPage/TrainerCard.tsx')
  assert.match(tm, /TeamRolesEditor/)
  assert.match(tm, /rolesTouched\.current/)
  assert.match(ed, /TACTICAL_ROLES/)
  assert.match(ed, /selectOpeningFormation/)
  assert.match(ed, /Gợi ý/)
  assert.match(tc, /saveAutoConfig/)
})

test('tapping Auto or a speed (map card and battle bar) is remembered as the default; pausing for a manual move is not', () => {
  const card = read('../../MapPage/ui/InfoCard.tsx')
  const gs = read('./GameSheet.tsx')
  for (const src of [card, gs]) {
    assert.match(src, /createAutoRemember/)
    assert.match(src, /remember\(\{ enabled: next \}\)/)
  }
  assert.match(card, /remember\(\{ speed: sp \}\)/)
  assert.match(gs, /remember\(\{ speed: next \}\)/)
  assert.match(card, /được nhớ cho mọi trận/)
  const openFor = gs.slice(gs.indexOf('const openFor'), gs.indexOf('const confirm'))
  assert.ok(!openFor.includes('remember('), 'a temporary pause must not rewrite the default')
  assert.match(gs, /onApplyBattle=\{\(next\) => \{(?:(?!remember\().)*\}\}/s)
})

test('the battle screen and the offline simulator share one battle policy (livePolicy.mjs), so they cannot drift', () => {
  const page = read('../index.tsx')
  const ub = read('../session/useBattle.ts')
  const gs = read('./GameSheet.tsx')
  const sim = read('../advisor/sessionSimulate.mjs')
  assert.match(page, /import \{[^}]*\bbuildOpening\b[^}]*\} from '\.\/session\/livePolicy\.mjs'/)
  assert.match(ub, /import \{[^}]*\benemyChooseOpts\b[^}]*\} from '\.\/livePolicy\.mjs'/)
  assert.match(gs, /import \{[^}]*\bapplyPlayerEmergency\b[^}]*\bswitchMarks\b[^}]*\} from '\.\.\/session\/livePolicy\.mjs'/)
  for (const name of ['applyPlayerEmergency', 'buildOpening', 'enemyChooseOpts', 'switchMarks']) assert.match(sim, new RegExp(`\\b${name}\\b`))
  assert.match(sim, /from '\.\.\/session\/livePolicy\.mjs'/)
  assert.match(sim, /import \{ createSession \} from '\.\.\/session\/session\.mjs'/)
  assert.match(sim, /import \{ handle \} from '\.\.\/session\/aiProtocol\.mjs'/)
  // the logic that moved must not be written out a second time in the screen files
  assert.doesNotMatch(page, /selectOpeningFormation/)
  assert.doesNotMatch(gs, /planEmergencyAuto/)
  assert.doesNotMatch(ub, /tactical:\s*true/)
})
