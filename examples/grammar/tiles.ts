/**
 * 并排看：一屏放好几支，没有声音。
 *
 * 单轴对照：同一个种子，只换一根轴，别的轴尽量锁住不动。看“这根轴管什么”。
 *   GRAMMAR_AXIS=feel GRAMMAR_SEED=3 npm run mfl -- render examples/grammar/tiles.ts --no-audio
 *   GRAMMAR_AXIS=camera ...   可选：tempo density feel camera layout arc ending bed
 *
 * 拼盘：九个种子一起放，看“同一套语法能长出多少样子”。
 *   GRAMMAR_SEEDS=1,2,3,4,5,6,7,8,9 npm run mfl -- render examples/grammar/tiles.ts --no-audio
 *   不写 GRAMMAR_SEEDS 时从 GRAMMAR_SEED 起连续九个。
 *
 * 短的那几格停在最后一帧，等最长的放完。
 */
import { defineComposition, h, place, text, type Child } from 'motionflexlayer'
import { AXIS_ZH, GLOBAL_AXES, valuesOf, zh, type GlobalAxis } from './axes.js'
import { FRAME_BG } from './hud.js'
import { H, MARGIN, W } from './layout.js'
import { PAPER, plan, type Plan } from './plan.js'
import { viewport } from './render.js'
import { generate, type Lock } from './sample.js'
import { describe, type Global } from './score.js'

const env = process.env
const seed = Number(env.GRAMMAR_SEED ?? 1)
const axis = env.GRAMMAR_AXIS as GlobalAxis | undefined
if (axis && !(GLOBAL_AXES as readonly string[]).includes(axis)) throw new Error(`GRAMMAR_AXIS 只能是 ${GLOBAL_AXES.join(' / ')}`)

type Tile = { plan: Plan; label: string; sub: string }

/** 兼容表不允许时，按这个顺序放开别的轴，直到能抽。被放开的轴写在格子下面。 */
const RELAX: (keyof Global)[] = ['tempo', 'camera', 'density', 'bed', 'ending', 'feel', 'arc']

function contrastTiles(ax: GlobalAxis): Tile[] {
  const base = generate(seed).global
  return valuesOf(ax).map((v) => {
    const lock: Lock = { ...base, [ax]: v } as Lock
    const freed: string[] = []
    for (let k = 0; k <= RELAX.length; k++) {
      try {
        const s = generate(seed, { lock })
        const changed = (Object.keys(base) as (keyof Global)[]).filter((key) => key !== ax && s.global[key] !== base[key])
        return {
          plan: plan(s),
          label: `${AXIS_ZH[ax]}：${zh(ax, v)}`,
          sub: changed.length ? `跟着变：${changed.map((c) => `${c in AXIS_ZH ? AXIS_ZH[c as GlobalAxis] : c} ${zh(c as GlobalAxis, s.global[c])}`).join('、')}` : '其余不变',
        }
      } catch {
        const key = RELAX[k]
        if (!key || key === ax) continue
        delete (lock as Record<string, unknown>)[key]
        freed.push(key)
      }
    }
    throw new Error(`${ax}=${v} 在种子 ${seed} 上抽不出来`)
  })
}

function mosaicTiles(): Tile[] {
  const seeds = env.GRAMMAR_SEEDS ? env.GRAMMAR_SEEDS.split(',').map(Number) : Array.from({ length: 9 }, (_, i) => seed + i)
  return seeds.map((sd) => {
    const s = generate(sd)
    const g = s.global
    return { plan: plan(s), label: `#${sd}`, sub: `${zh('feel', g.feel)} · ${zh('camera', g.camera)} · ${zh('arc', g.arc)}` }
  })
}

const tiles = axis ? contrastTiles(axis) : mosaicTiles()
for (const t of tiles) console.error(describe(t.plan.score))

const n = tiles.length
const cols = n <= 4 ? 2 : 3
const rows = Math.ceil(n / cols)
const GAP = 28
const LABEL = 56
// 整组（含标签）留在安全区内：左右上下各让出 MARGIN
const tw = Math.min((W - 2 * MARGIN - GAP * (cols - 1)) / cols, ((H - 2 * MARGIN - GAP * (rows - 1) - LABEL * rows) / rows) * (16 / 9))
const th = (tw * 9) / 16
const ox = (W - (cols * tw + (cols - 1) * GAP)) / 2
const oy = (H - (rows * (th + LABEL) + (rows - 1) * GAP)) / 2
const duration = Math.max(...tiles.map((t) => t.plan.duration))

export default defineComposition({
  id: env.GRAMMAR_ID ?? (axis ? `grammar-axis-${axis}-${seed}` : `grammar-mosaic-${seed}`),
  width: W,
  height: H,
  fps: 30,
  duration,
  background: FRAME_BG,
  render: (f) => {
    const kids: Child[] = []
    tiles.forEach((tile, i) => {
      const x = ox + (i % cols) * (tw + GAP)
      const y = oy + Math.floor(i / cols) * (th + LABEL + GAP)
      const t = Math.min(f.t, tile.plan.duration - 1 / 60)
      kids.push(viewport(tile.plan, t, x, y, tw, th))
      kids.push(place({ x, y: y + th + 22, anchor: 'left' }, text(tile.label, { fontSize: 28, fontWeight: 800, color: PAPER })))
      kids.push(place({ x: x + tw, y: y + th + 22, anchor: 'right' }, text(tile.sub, { fontSize: 24, color: '#8B8983' })))
    })
    return h('layer', { width: W, height: H }, ...kids)
  },
})
