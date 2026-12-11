import { createHash, randomUUID } from 'crypto'
import fs from 'fs/promises'
import path from 'path'
import sharp from 'sharp'

export const MOBILE_PROFILE = { version: 1, size: 256, quality: 78, maxFps: 24 }
const hash = (body: Buffer) => createHash('sha256').update(body).digest('hex')

/** CPU-only derivative of the finished animation, never the original GIF/rig. */
export async function mobileAnimation(source: Buffer): Promise<Buffer> {
  // Metadata still includes all page delays/counts without opening the full
  // vertical frame stack, which can exceed Sharp's pixel limit for long loops.
  const meta = await sharp(source).metadata()
  const width = meta.width!
  const height = meta.pageHeight ?? meta.height!
  const pages = meta.pages ?? 1
  const scale = Math.min(1, MOBILE_PROFILE.size / Math.max(width, height))
  const tw = Math.max(1, Math.round(width * scale))
  const th = Math.max(1, Math.round(height * scale))
  const groups: { page: number; delay: number }[] = []
  const minDelay = Math.ceil(1000 / MOBILE_PROFILE.maxFps)
  let pending = 0
  let first = 0
  for (let page = 0; page < pages; page++) {
    pending += Math.max(1, meta.delay?.[page] ?? 100)
    if (pending >= minDelay) {
      groups.push({ page: first, delay: pending })
      pending = 0
      first = page + 1
    }
  }
  if (pending) {
    if (groups.length) groups[groups.length - 1].delay += pending
    else groups.push({ page: 0, delay: pending })
  }
  // Decode/resize each retained page separately, then stack raw pages using
  // sharp's raw pageHeight (resizing a raw stack would blend frame boundaries).
  const frames: Buffer[] = []
  for (const group of groups)
    frames.push(await sharp(source, { page: group.page, pages: 1 })
      .ensureAlpha().resize(tw, th, { fit: 'fill', withoutEnlargement: true })
      .raw().toBuffer())
  return sharp(Buffer.concat(frames), {
    raw: { width: tw, height: th * frames.length, channels: 4, pageHeight: th },
  }).webp({ quality: MOBILE_PROFILE.quality, alphaQuality: 100,
    loop: meta.loop ?? 0, delay: groups.map(g => g.delay) }).toBuffer()
}

/** Output first, stamp last: an interruption is detected and repaired next run. */
export async function ensureMobileAnimation(dir: string): Promise<boolean> {
  const source = await fs.readFile(path.join(dir, 'anim.webp'))
  const sourceHash = hash(source)
  const profile = JSON.stringify(MOBILE_PROFILE)
  try {
    const stamp = JSON.parse(await fs.readFile(path.join(dir, 'anim-mobile.json'), 'utf8'))
    if (stamp.sourceHash === sourceHash && stamp.profile === profile &&
        stamp.outputHash === hash(await fs.readFile(path.join(dir, 'anim-mobile.webp'))))
      return false
  } catch { /* missing/corrupt output or stamp: regenerate */ }
  const output = await mobileAnimation(source)
  // Do not publish against a source replaced while this CPU task was running.
  if (hash(await fs.readFile(path.join(dir, 'anim.webp'))) !== sourceHash)
    throw new Error('anim.webp changed during mobile generation; retry')
  const token = `${process.pid}.${randomUUID()}.tmp`
  const imageTmp = path.join(dir, `anim-mobile.webp.${token}`)
  const stampTmp = path.join(dir, `anim-mobile.json.${token}`)
  try {
    await fs.writeFile(imageTmp, output, { flag: 'wx' })
    await fs.writeFile(stampTmp, JSON.stringify({ sourceHash, profile, outputHash: hash(output) }), { flag: 'wx' })
    await fs.rename(imageTmp, path.join(dir, 'anim-mobile.webp'))
    await fs.rename(stampTmp, path.join(dir, 'anim-mobile.json'))
  } finally {
    await Promise.all([imageTmp, stampTmp].map(p => fs.rm(p, { force: true })))
  }
  return true
}
