/**
 * 不渲染，只看配方：一次列出一串种子抽到了什么，外加整体统计。
 *
 *   npx tsx examples/grammar/list.ts            # 种子 1–20
 *   npx tsx examples/grammar/list.ts 1 500      # 种子 1–500
 *   GRAMMAR_LOCK=feel=heavy npx tsx examples/grammar/list.ts 1 20
 *   npx tsx examples/grammar/list.ts 7 --json   # 单个种子的完整配方
 */
import { plan } from './plan.js'
import { generate, parseLock } from './sample.js'
import { describe } from './score.js'

const args = process.argv.slice(2)
const json = args.includes('--json')
const nums = args.filter((a) => /^\d+$/.test(a)).map(Number)
const from = nums[0] ?? 1
const to = nums[1] ?? (json ? from : from + 19)
const lock = parseLock(process.env.GRAMMAR_LOCK)

const count = new Map<string, number>()
const bump = (k: string) => count.set(k, (count.get(k) ?? 0) + 1)
let attempts = 0
const durs: number[] = []

for (let seed = from; seed <= to; seed++) {
  const s = generate(seed, { lock })
  const p = plan(s)
  attempts += s.attempt
  durs.push(p.duration)
  for (const [k, v] of Object.entries(s.global)) bump(`${k}=${v}`)
  for (const t of s.transitions) bump(`transition=${t}`)
  for (const x of s.sections) bump(`entrance=${x.entrance}`)
  if (json) console.log(JSON.stringify(s, null, 2))
  else if (to - from < 40) console.log(`${describe(s)}  ${p.duration.toFixed(1)}s`)
}

if (!json && to > from) {
  const n = to - from + 1
  console.log(`\n${n} 个种子，平均重抽 ${(attempts / n).toFixed(2)} 次，时长 ${Math.min(...durs).toFixed(1)}–${Math.max(...durs).toFixed(1)} 秒`)
  const byAxis = new Map<string, string[]>()
  for (const [k, v] of [...count.entries()].sort()) {
    const [axis, val] = k.split('=') as [string, string]
    byAxis.set(axis, [...(byAxis.get(axis) ?? []), `${val} ${v}`])
  }
  for (const [axis, vals] of byAxis) console.log(`${axis.padEnd(11)} ${vals.join('  ')}`)
}
