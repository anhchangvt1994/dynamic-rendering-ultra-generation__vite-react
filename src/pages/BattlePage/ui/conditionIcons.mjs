// Condition pills are pictures only: a stat or status glyph, plus up/down chevrons for stat stages.
// Glyphs are Lucide icons (lucide.dev, ISC licence, v0.460.0) copied as 24×24 stroke paths, each in its own colour.

export const GLYPHS = {
  atk: { color: '#e53935', parts: [{ s: 'M14.5 17.5L3 6L3 3L6 3L17.5 14.5' }, { s: 'M13 19L19 13' }, { s: 'M16 16L20 20' }, { s: 'M19 21L21 19' }, { s: 'M14.5 6.5L18 3L21 3L21 6L17.5 9.5' }, { s: 'M5 14L9 18' }, { s: 'M7 17L4 20' }, { s: 'M3 19L5 21' }] }, // Công — lucide swords
  def: { color: '#8d6e63', parts: [{ s: 'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z' }] }, // Thủ — lucide shield
  spa: { color: '#ec407a', parts: [{ s: 'm21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72' }, { s: 'm14 7 3 3' }, { s: 'M5 6v4' }, { s: 'M19 14v4' }, { s: 'M10 2v2' }, { s: 'M7 8H3' }, { s: 'M21 16h-4' }, { s: 'M11 3H9' }] }, // Công đặc biệt — lucide wand-sparkles
  spd: { color: '#7e57c2', parts: [{ s: 'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z' }, { s: 'm9 12 2 2 4-4' }] }, // Thủ đặc biệt — lucide shield-check
  spe: { color: '#0288d1', parts: [{ s: 'm12 14 4-4' }, { s: 'M3.34 19a10 10 0 1 1 17.32 0' }] }, // Tốc độ — lucide gauge
  acc: { color: '#ef6c00', parts: [{ s: 'M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0' }, { s: 'M22 12L18 12' }, { s: 'M6 12L2 12' }, { s: 'M12 6L12 2' }, { s: 'M12 22L12 18' }] }, // Chính xác — lucide crosshair
  eva: { color: '#546e7a', parts: [{ s: 'M15 14L20 9L15 4' }, { s: 'M4 20v-7a4 4 0 0 1 4-4h12' }] }, // Né tránh — lucide corner-up-right
  brn: { color: '#ff7043', parts: [{ s: 'M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z' }] }, // Bỏng — lucide flame
  par: { color: '#f2b705', parts: [{ s: 'M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z' }] }, // Tê liệt — lucide zap
  psn: { color: '#9c27b0', parts: [{ s: 'M10 11.9a2 2 0 1 0 4 0a2 2 0 1 0 -4 0' }, { s: 'M6.7 3.4c-.9 2.5 0 5.2 2.2 6.7C6.5 9 3.7 9.6 2 11.6' }, { s: 'm8.9 10.1 1.4.8' }, { s: 'M17.3 3.4c.9 2.5 0 5.2-2.2 6.7 2.4-1.2 5.2-.6 6.9 1.5' }, { s: 'm15.1 10.1-1.4.8' }, { s: 'M16.7 20.8c-2.6-.4-4.6-2.6-4.7-5.3-.2 2.6-2.1 4.8-4.7 5.2' }, { s: 'M12 13.9v1.6' }, { s: 'M13.5 5.4c-1-.2-2-.2-3 0' }, { s: 'M17 16.4c.7-.7 1.2-1.6 1.5-2.5' }, { s: 'M5.5 13.9c.3.9.8 1.8 1.5 2.5' }] }, // Độc — lucide biohazard
  tox: { color: '#6a1b9a', parts: [{ s: 'm12.5 17-.5-1-.5 1h1z' }, { s: 'M15 22a1 1 0 0 0 1-1v-1a2 2 0 0 0 1.56-3.25 8 8 0 1 0-11.12 0A2 2 0 0 0 8 20v1a1 1 0 0 0 1 1z' }, { s: 'M14 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0' }, { s: 'M8 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0' }] }, // Độc nặng — lucide skull
  slp: { color: '#5c6bc0', parts: [{ s: 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z' }] }, // Ngủ — lucide moon
  frz: { color: '#29b6f6', parts: [{ s: 'M2 12L22 12' }, { s: 'M12 2L12 22' }, { s: 'm20 16-4-4 4-4' }, { s: 'm4 8 4 4-4 4' }, { s: 'm16 4-4 4-4-4' }, { s: 'm8 20 4-4 4 4' }] }, // Đóng băng — lucide snowflake
  confusion: { color: '#ab47bc', parts: [{ s: 'M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z' }, { s: 'M9 13a4.5 4.5 0 0 0 3-4' }, { s: 'M6.003 5.125A3 3 0 0 0 6.401 6.5' }, { s: 'M3.477 10.896a4 4 0 0 1 .585-.396' }, { s: 'M6 18a4 4 0 0 1-1.967-.516' }, { s: 'M12 13h4' }, { s: 'M12 18h6a2 2 0 0 1 2 2v1' }, { s: 'M12 8h8' }, { s: 'M16 8V5a2 2 0 0 1 2-2' }, { s: 'M15.5 13a0.5 0.5 0 1 0 1 0a0.5 0.5 0 1 0 -1 0' }, { s: 'M17.5 3a0.5 0.5 0 1 0 1 0a0.5 0.5 0 1 0 -1 0' }, { s: 'M19.5 21a0.5 0.5 0 1 0 1 0a0.5 0.5 0 1 0 -1 0' }, { s: 'M19.5 8a0.5 0.5 0 1 0 1 0a0.5 0.5 0 1 0 -1 0' }] }, // Rối loạn — lucide brain-circuit
  leechSeed: { color: '#43a047', parts: [{ s: 'M7 20h10' }, { s: 'M10 20c5.5-2.5.8-6.4 3-10' }, { s: 'M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z' }, { s: 'M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z' }] }, // Bị gieo hạt — lucide sprout
  trap: { color: '#6d4c41', parts: [{ s: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71' }, { s: 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71' }] }, // Bị trói — lucide link
  protect: { color: '#00acc1', parts: [{ s: 'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z' }, { s: 'M9 12h6' }, { s: 'M12 9v6' }] }, // Đang bảo vệ — lucide shield-plus
  focus: { color: '#d84315', parts: [{ s: 'M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0' }, { s: 'M3 7V5a2 2 0 0 1 2-2h2' }, { s: 'M17 3h2a2 2 0 0 1 2 2v2' }, { s: 'M21 17v2a2 2 0 0 1-2 2h-2' }, { s: 'M7 21H5a2 2 0 0 1-2-2v-2' }] }, // Tập trung — lucide focus
  reflect: { color: '#f2b705', parts: [{ s: 'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z' }, { s: 'M12 22V2' }] }, // Reflect — lucide shield-half
  lightscreen: { color: '#ec407a', parts: [{ s: 'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z' }, { s: 'M8 12h.01' }, { s: 'M12 12h.01' }, { s: 'M16 12h.01' }] }, // Light Screen — lucide shield-ellipsis
  auroraveil: { color: '#29b6f6', parts: [{ s: 'M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z' }, { s: 'M20 3v4' }, { s: 'M22 5h-4' }, { s: 'M4 17v2' }, { s: 'M5 18H3' }] }, // Aurora Veil — lucide sparkles
  tailwind: { color: '#0288d1', parts: [{ s: 'M12.8 19.6A2 2 0 1 0 14 16H2' }, { s: 'M17.5 8a2.5 2.5 0 1 1 2 4H2' }, { s: 'M9.8 4.4A2 2 0 1 1 11 8H2' }] }, // Tailwind — lucide wind
  mist: { color: '#78909c', parts: [{ s: 'M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242' }, { s: 'M16 17H7' }, { s: 'M17 21H9' }] }, // Mist — lucide cloud-fog
  safeguard: { color: '#43a047', parts: [{ s: 'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z' }, { s: 'm9 12 2 2 4-4' }] }, // Safeguard — lucide shield-check
}

const BY_LABEL = { 'Bỏng': 'brn', 'Tê liệt': 'par', 'Độc': 'psn', 'Độc nặng': 'tox', 'Ngủ': 'slp', 'Đóng băng': 'frz', 'Rối loạn': 'confusion', 'Bị gieo hạt': 'leechSeed', 'Bị trói': 'trap', 'Đang bảo vệ': 'protect', 'Tập trung': 'focus', Reflect: 'reflect', 'Light Screen': 'lightscreen', 'Aurora Veil': 'auroraveil', Tailwind: 'tailwind', Mist: 'mist', Safeguard: 'safeguard' }
const STAT = { 'Công': 'atk', 'Thủ': 'def', 'Công đặc biệt': 'spa', 'Thủ đặc biệt': 'spd', 'Tốc độ': 'spe', 'Chính xác': 'acc', 'Né tránh': 'eva' }

/** The picture of one condition chip: its glyph and, for a stat stage, the direction and 1–3 chevrons. Words stay in title/aria-label. */
export function iconOf(chip) {
  if (BY_LABEL[chip.label]) return { icon: BY_LABEL[chip.label], dir: null, steps: 0 }
  const m = chip.label.match(/^(.+?) ([+−])(\d+)$/)
  if (m && STAT[m[1]]) return { icon: STAT[m[1]], dir: m[2] === '+' ? 'up' : 'down', steps: Math.min(3, Number(m[3])) }
  return { icon: chip.kind === 'status' ? 'psn' : 'focus', dir: chip.kind === 'buff' ? 'up' : chip.kind === 'debuff' ? 'down' : null, steps: chip.kind === 'status' ? 0 : 1 }
}
