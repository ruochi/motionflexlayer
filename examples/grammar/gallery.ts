/**
 * 批量出样片：每个种子一个目录，里面是视频（或联系表）和配方 JSON，外加一份总目录。
 *
 *   npx tsx examples/grammar/gallery.ts 1 12               # 种子 1–12，半尺寸视频
 *   npx tsx examples/grammar/gallery.ts 1 12 --stills      # 只出联系表，快
 *   npx tsx examples/grammar/gallery.ts 1 12 --clean       # 不要配方卡
 *   npx tsx examples/grammar/gallery.ts 1 12 --scale 1     # 全尺寸
 *   GRAMMAR_LOCK=feel=floaty npx tsx examples/grammar/gallery.ts 1 6
 *
 * 输出在 out/grammar/。每个种子单独起一个进程渲染：入口模块会被缓存，同一进程里换不了种子。
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { AXIS_ZH, GLOBAL_AXES, zh } from './axes.js'
import { plan } from './plan.js'
import { generate, parseLock } from './sample.js'
import { describe, SECTION_ZH } from './score.js'

const args = process.argv.slice(2)
const flag = (k: string) => args.includes(`--${k}`)
const opt = (k: string, d: string) => {
  const i = args.indexOf(`--${k}`)
  return i >= 0 && args[i + 1] ? args[i + 1]! : d
}
const nums = args.filter((a, i) => /^\d+$/.test(a) && args[i - 1] !== '--scale')
const from = Number(nums[0] ?? 1)
const to = Number(nums[1] ?? from + 5)
const lockText = process.env.GRAMMAR_LOCK
const lock = parseLock(lockText)
const root = resolve('out/grammar')
const entry = resolve('examples/grammar/index.ts')
mkdirSync(root, { recursive: true })

const lines: string[] = ['# 动效语法样片', '', lockText ? `锁定：\`${lockText}\`` : '没有锁定，全部随机。', '']
for (let seed = from; seed <= to; seed++) {
  const score = generate(seed, { lock })
  const p = plan(score)
  const dir = join(root, `seed-${String(seed).padStart(3, '0')}`)
  mkdirSync(dir, { recursive: true })
  const recipe = join(dir, 'recipe.json')
  writeFileSync(recipe, JSON.stringify(score, null, 2))

  const cmd = flag('stills') ? ['stills', entry, '--cues', '--outdir', dir] : ['render', entry, '--scale', opt('scale', '0.5'), '--outdir', dir]
  console.log(`\n${describe(score)}`)
  const r = spawnSync('npx', ['tsx', 'src/cli.ts', ...cmd], {
    stdio: ['ignore', 'inherit', 'inherit'],
    env: { ...process.env, GRAMMAR_SCORE: recipe, GRAMMAR_HUD: flag('clean') ? '0' : '1', GRAMMAR_ID: `seed-${String(seed).padStart(3, '0')}` },
  })
  if (r.status !== 0) throw new Error(`种子 ${seed} 渲染失败`)

  const g = score.global
  lines.push(`## 种子 ${seed} · ${p.duration.toFixed(1)} 秒`, '')
  lines.push(GLOBAL_AXES.map((a) => `${AXIS_ZH[a]} ${zh(a, g[a])}`).join(' · '), '')
  lines.push(
    p.sections
      .map((s) => `${SECTION_ZH[s.choice.kind]}（${zh('entrance', s.choice.entrance)}${s.choice.accent !== 'none' ? '，' + zh('accent', s.choice.accent) : ''}）${s.outgoing ? ` →${zh('transition', s.outgoing)}→ ` : ''}`)
      .join(''),
    '',
  )
}
writeFileSync(join(root, 'README.md'), lines.join('\n'))
console.log(`\n目录 ${join(root, 'README.md')}`)
