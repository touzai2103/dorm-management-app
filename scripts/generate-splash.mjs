// iPhone・iPad のホーム画面のアプリを起動したときの画面（起動画像）を作る。
// 起動画像がないと、サーバーの応答を待つあいだ真っ白な画面になる。
// iOS は画面の大きさがぴったり合う画像しか使わないので、端末の大きさごとに縦向き・横向きを用意する。
//
// 使い方：node scripts/generate-splash.mjs
//   public/splash/ に画像を、app/splash-screens.json に一覧（app/layout.tsx が読む）を書き出す。
//   新しい大きさの端末が出たら DEVICES に足して、もう一度実行する。
import sharp from 'sharp'
import { mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT_DIR = join(ROOT, 'public', 'splash')
const ICON = join(ROOT, 'public', 'icon-512.png')
const BACKGROUND = '#a9b4ba' // 画面の背景と同じ（docs/design-guidelines.md）

// [画面の幅, 高さ（どちらも CSS の px、縦向き）, 画素の倍率]
const DEVICES = [
  // iPad
  [1032, 1376, 2], // iPad Pro 13インチ（M4）
  [1024, 1366, 2], // iPad Pro 12.9インチ
  [834, 1210, 2],  // iPad Pro 11インチ（M4）
  [834, 1194, 2],  // iPad Pro 11インチ
  [820, 1180, 2],  // iPad Air 10.9インチ・iPad（第10世代）
  [834, 1112, 2],  // iPad Air 10.5インチ
  [810, 1080, 2],  // iPad 10.2インチ
  [768, 1024, 2],  // iPad 9.7インチ・iPad mini（第5世代）
  [744, 1133, 2],  // iPad mini（第6世代以降）
  // iPhone
  [440, 956, 3],   // Pro Max（16・17）
  [402, 874, 3],   // Pro（16・17）
  [420, 912, 3],   // Air
  [430, 932, 3],   // 14 Pro Max・15 Plus・15 Pro Max・16 Plus
  [393, 852, 3],   // 14 Pro・15・15 Pro・16
  [428, 926, 3],   // 12・13 Pro Max・14 Plus
  [390, 844, 3],   // 12・13・14・16e
  [375, 812, 3],   // X・XS・11 Pro・12 mini・13 mini
  [414, 896, 3],   // XS Max・11 Pro Max
  [414, 896, 2],   // XR・11
  [414, 736, 3],   // 6〜8 Plus
  [375, 667, 2],   // 6〜8・SE（第2・3世代）
  [320, 568, 2],   // SE（第1世代）
]

async function roundedIcon(size) {
  const radius = Math.round(size * 0.22)
  const mask = Buffer.from(
    `<svg width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${radius}" ry="${radius}"/></svg>`,
  )
  return sharp(ICON).resize(size, size).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer()
}

rmSync(OUT_DIR, { recursive: true, force: true })
mkdirSync(OUT_DIR, { recursive: true })

const entries = []
for (const [w, h, ratio] of DEVICES) {
  for (const orientation of ['portrait', 'landscape']) {
    const [cssW, cssH] = orientation === 'portrait' ? [w, h] : [h, w]
    const pxW = cssW * ratio
    const pxH = cssH * ratio
    // アイコンは短い辺の3割ほど（読み込み中の画面のアイコンと同じくらいの見た目）
    const iconSize = Math.round(Math.min(pxW, pxH) * 0.28)
    const icon = await roundedIcon(iconSize)
    const file = `splash-${pxW}x${pxH}.png`
    await sharp({ create: { width: pxW, height: pxH, channels: 3, background: BACKGROUND } })
      .composite([{ input: icon, gravity: 'center' }])
      .png({ compressionLevel: 9, palette: true })
      .toFile(join(OUT_DIR, file))
    entries.push({
      url: `/splash/${file}`,
      media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: ${orientation})`,
    })
  }
}

writeFileSync(join(ROOT, 'app', 'splash-screens.json'), JSON.stringify(entries, null, 2) + '\n')
console.log(`${entries.length} 枚を作りました`)
