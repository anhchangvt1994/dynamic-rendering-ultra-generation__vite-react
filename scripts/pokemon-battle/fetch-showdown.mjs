// Downloads the pinned Pokémon Showdown (MIT) data files used to build the battle data.
import fs from 'node:fs'
import path from 'node:path'

export const SHOWDOWN_COMMIT = '7e743761cd13cdb361fc0f58eb5a866284894f5b'
const DIR = path.resolve('.superpowers/showdown')

export async function fetchShowdown(file) {
  const out = path.join(DIR, file)
  if (fs.existsSync(out)) return fs.readFileSync(out, 'utf8')
  const url = `https://raw.githubusercontent.com/smogon/pokemon-showdown/${SHOWDOWN_COMMIT}/data/${file}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url} → ${res.status}`)
  const text = await res.text()
  fs.mkdirSync(DIR, { recursive: true })
  fs.writeFileSync(out, text)
  return text
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const t = await fetchShowdown('moves.ts')
  console.log('moves.ts', t.length)
}
