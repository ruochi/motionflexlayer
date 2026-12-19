/**
 * 抽样：种子 → 配方。
 *
 * 先抽全片层，再按结构弧铺段落、逐段抽段落层，最后抽段与段之间的转场。
 * 每根轴有自己独立的随机流，所以锁住一根轴，别的轴不会跟着变（除非兼容表逼它变）。
 * 抽完交给 plan 推导、lint 检查，不过就换一次（attempt + 1）重抽。
 */
import { hash, rng } from 'motionflexlayer'
import {
  ACCENT,
  ARC,
  ARC_CHOREO,
  BED,
  CAMERA,
  CAMERA_TRANSITION_BAN,
  CHOREO,
  DENSITY,
  ENDING,
  ENTRANCE,
  EXIT,
  FEEL,
  FEEL_ACCENT,
  FEEL_BED,
  FEEL_CAMERA,
  FEEL_DENSITY,
  FEEL_ENTRANCE,
  FEEL_SUSTAIN,
  FEEL_TEMPO,
  FEEL_TRANSITION,
  LAYOUT,
  SUSTAIN,
  TEMPO,
  TRANSITION,
  type Accent,
  type Arc,
  type Ending,
  type Entrance,
  type Opt,
  type Transition,
} from './axes.js'
import { lint, plan } from './plan.js'
import type { Global, Role, Score, SectionChoice, SectionKind } from './score.js'

export type Lock = Partial<Global>

type Slot = { kind: SectionKind; cast: Role[]; bars: number; climax?: boolean }

/** 结构弧 → 段落、上场角色、最少小节数。收尾段另外接在最后。 */
export const ARC_TEMPLATE: Record<Arc, Slot[]> = {
  build: [
    { kind: 'intro', cast: ['hero'], bars: 1 },
    { kind: 'add', cast: ['hero', 'group'], bars: 1 },
    { kind: 'peak', cast: ['hero', 'group', 'accent'], bars: 2, climax: true },
  ],
  list: [
    { kind: 'intro', cast: ['hero'], bars: 1 },
    { kind: 'list', cast: ['group'], bars: 2, climax: true },
  ],
  contrast: [
    { kind: 'a', cast: ['hero'], bars: 1 },
    { kind: 'b', cast: ['hero2'], bars: 1 },
    { kind: 'merge', cast: ['hero', 'hero2', 'accent'], bars: 2, climax: true },
  ],
  cause: [
    { kind: 'setup', cast: ['hero', 'accent'], bars: 1 },
    { kind: 'trigger', cast: ['hero', 'accent'], bars: 1, climax: true },
    { kind: 'effect', cast: ['hero', 'group'], bars: 2 },
  ],
  gather: [
    { kind: 'scatter', cast: ['group'], bars: 1 },
    { kind: 'gather', cast: ['group'], bars: 1 },
    { kind: 'bloom', cast: ['hero', 'group'], bars: 2, climax: true },
  ],
}

export const ENDING_CAST: Record<Ending, Role[]> = {
  settle: ['hero', 'accent'],
  pullback: ['hero', 'group'],
  stamp: ['hero'],
}

/** 结构弧自己要求的转场：聚散必须接力聚拢、收点绽开。 */
const FORCED_TRANSITION: Partial<Record<`${SectionKind}>${SectionKind}`, Transition>> = {
  'scatter>gather': 'relay',
  'gather>bloom': 'collapse',
}

/** 会改写下一段入场的转场。盖章要自己硬切进来，不能接在它们后面。 */
const OVERRIDES_ENTRANCE: Transition[] = ['collapse', 'dissolve', 'whip']

// ---------------------------------------------------------------- 随机流

function keyOf(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

/** 每根轴、每一段一条独立的随机流。 */
function stream(seed: number, attempt: number, axis: string, idx = 0): () => number {
  const a = hash(keyOf(axis) ^ (idx * 7919), seed * 31 + attempt * 104729)
  return rng(Math.floor(a * 4294967296))
}

function pickWeighted<K extends string>(list: readonly Opt<K>[], allowed: readonly K[], u: number): K | undefined {
  const pool = list.filter((o) => allowed.includes(o.id) && (o.w ?? 1) > 0)
  const total = pool.reduce((s, o) => s + (o.w ?? 1), 0)
  if (!pool.length || total <= 0) return undefined
  let x = u * total
  for (const o of pool) {
    x -= o.w ?? 1
    if (x < 0) return o.id
  }
  return pool[pool.length - 1]!.id
}

// ---------------------------------------------------------------- 全片层

/** 全片层两两之间的兼容。只有手感和别的轴有约束，再加盖章不配飘。 */
function compatible(g: Partial<Global>): boolean {
  const f = g.feel
  if (!f) return true
  if (g.tempo != null && !FEEL_TEMPO[f].includes(g.tempo)) return false
  if (g.density && !FEEL_DENSITY[f].includes(g.density)) return false
  if (g.camera && !FEEL_CAMERA[f].includes(g.camera)) return false
  if (g.bed && !FEEL_BED[f].includes(g.bed)) return false
  if (g.ending === 'stamp' && f === 'floaty') return false
  return true
}

const GLOBAL_ORDER = ['feel', 'tempo', 'density', 'camera', 'bed', 'layout', 'arc', 'ending', 'shape'] as const

function candidates(axis: (typeof GLOBAL_ORDER)[number]): { opts: readonly Opt<string>[]; ids: readonly (string | number)[] } {
  switch (axis) {
    case 'feel':
      return { opts: FEEL, ids: FEEL.map((o) => o.id) }
    case 'tempo':
      return { opts: TEMPO.map((t) => ({ id: String(t), zh: '', hint: '' })), ids: TEMPO }
    case 'density':
      return { opts: DENSITY, ids: DENSITY.map((o) => o.id) }
    case 'camera':
      return { opts: CAMERA, ids: CAMERA.map((o) => o.id) }
    case 'bed':
      return { opts: BED, ids: BED.map((o) => o.id) }
    case 'layout':
      return { opts: LAYOUT, ids: LAYOUT.map((o) => o.id) }
    case 'arc':
      return { opts: ARC, ids: ARC.map((o) => o.id) }
    case 'ending':
      return { opts: ENDING, ids: ENDING.map((o) => o.id) }
    case 'shape':
      return { opts: [{ id: 'square', zh: '方', hint: '' }, { id: 'dot', zh: '圆', hint: '' }], ids: ['square', 'dot'] }
  }
}

function sampleGlobal(seed: number, attempt: number, lock: Lock): Global {
  if (!compatible(lock)) throw new Error(`锁定的轴互相冲突：${JSON.stringify(lock)}`)
  const g: Record<string, unknown> = { ...lock }
  for (const axis of GLOBAL_ORDER) {
    if (g[axis] != null) continue
    const { opts, ids } = candidates(axis)
    const ok = ids.filter((v) => compatible({ ...(g as Partial<Global>), [axis]: v }))
    const u = stream(seed, attempt, axis)()
    const id = pickWeighted(opts, ok.map(String), u)
    if (id == null) throw new Error(`${axis} 没有可选项：${JSON.stringify(g)}`)
    g[axis] = axis === 'tempo' ? Number(id) : id
  }
  return g as Global
}

// ---------------------------------------------------------------- 段落层

function sampleSections(seed: number, attempt: number, g: Global): SectionChoice[] {
  const slots: Slot[] = [...ARC_TEMPLATE[g.arc], { kind: 'end', cast: ENDING_CAST[g.ending], bars: 1 }]
  const out: SectionChoice[] = []
  let impacts = 0
  for (const [i, slot] of slots.entries()) {
    const r = (axis: string) => stream(seed, attempt, axis, i + 1)()
    const prev = out[i - 1]
    const isEnd = slot.kind === 'end'
    const stamp = isEnd && g.ending === 'stamp'
    const nextIsStamp = i === slots.length - 2 && g.ending === 'stamp'

    let entrance: Entrance
    if (stamp) entrance = 'cut'
    else {
      const allowed = FEEL_ENTRANCE[g.feel].filter((e) => e !== prev?.entrance && !(nextIsStamp && e === 'cut'))
      entrance = pickWeighted(ENTRANCE, allowed, r('entrance')) ?? 'pop'
    }

    const hasGroup = slot.cast.includes('group')
    const choreoAllowed = ARC_CHOREO[g.arc] ?? CHOREO.map((o) => o.id)
    const choreo = hasGroup ? (pickWeighted(CHOREO, choreoAllowed, r('choreo')) ?? 'sequence') : null

    const sustain = pickWeighted(SUSTAIN, FEEL_SUSTAIN[g.feel], r('sustain')) ?? 'still'
    const exitAllowed = EXIT.map((o) => o.id).filter((e) => !(g.feel === 'floaty' && e === 'cut'))
    const exit = pickWeighted(EXIT, exitAllowed, r('exit')) ?? 'reverse'

    let accent: Accent
    const feelAccents = FEEL_ACCENT[g.feel]
    if (stamp) accent = feelAccents.includes('impact') ? 'impact' : 'overshoot'
    else if (isEnd) accent = 'none'
    else {
      let allowed = feelAccents.filter((a) => !(slot.climax && a === 'none'))
      // 冲击全片最多两次，盖章要留一次。
      const reserve = g.ending === 'stamp' && feelAccents.includes('impact') ? 1 : 0
      if (impacts + reserve >= 2) allowed = allowed.filter((a) => a !== 'impact')
      accent = pickWeighted(ACCENT, allowed, r('accent')) ?? 'none'
    }
    if (accent === 'impact') impacts++

    out.push({ kind: slot.kind, cast: slot.cast, bars: slot.bars, climax: !!slot.climax, entrance, choreo, sustain, exit, accent })
  }
  return out
}

// ---------------------------------------------------------------- 转场

const CONTINUITY: Transition[] = ['relay', 'push', 'collapse']

function feasible(t: Transition, a: SectionChoice, b: SectionChoice, g: Global): boolean {
  if (CAMERA_TRANSITION_BAN[g.camera]?.includes(t)) return false
  if (!FEEL_TRANSITION[g.feel].includes(t)) return false
  if (t === 'relay' && !a.cast.some((r) => b.cast.includes(r) && r !== 'accent')) return false
  if (t === 'push' && !a.cast.some((r) => r === 'hero' || r === 'hero2')) return false
  if (b.kind === 'end' && g.ending === 'stamp' && OVERRIDES_ENTRANCE.includes(t)) return false
  return true
}

function sampleTransitions(seed: number, attempt: number, g: Global, secs: SectionChoice[]): Transition[] {
  const out: Transition[] = []
  let dissolved = false
  for (let i = 0; i < secs.length - 1; i++) {
    const a = secs[i]!
    const b = secs[i + 1]!
    const forced = FORCED_TRANSITION[`${a.kind}>${b.kind}`]
    if (forced) {
      out.push(forced)
      continue
    }
    const nextForced = i + 2 < secs.length ? FORCED_TRANSITION[`${b.kind}>${secs[i + 2]!.kind}`] : undefined
    const allowed = TRANSITION.map((o) => o.id).filter(
      (t) => feasible(t, a, b, g) && t !== out[i - 1] && t !== nextForced && !(dissolved && t === 'dissolve'),
    )
    const t = pickWeighted(TRANSITION, allowed, stream(seed, attempt, 'transition', i + 1)()) ?? 'cut'
    if (t === 'dissolve') dissolved = true
    out.push(t)
  }
  // 至少一次“东西没断”的转场。没有就挑一个位置换掉。
  if (out.length && !out.some((t) => CONTINUITY.includes(t))) {
    const r = stream(seed, attempt, 'continuity')
    const order = out.map((_, i) => i).sort(() => r() - 0.5)
    for (const i of order) {
      const opts = CONTINUITY.filter((t) => feasible(t, secs[i]!, secs[i + 1]!, g) && t !== out[i - 1] && t !== out[i + 1])
      // collapse 是重手法，只在 relay / push 都不行时才用
      const soft = opts.filter((t) => t !== 'collapse')
      const pool = soft.length ? soft : opts
      if (pool.length) {
        out[i] = pool[Math.floor(r() * pool.length)]!
        break
      }
    }
  }
  return out
}

// ---------------------------------------------------------------- 入口

export function sampleScore(seed: number, attempt: number, lock: Lock = {}): Score {
  const global = sampleGlobal(seed, attempt, lock)
  const sections = sampleSections(seed, attempt, global)
  const transitions = sampleTransitions(seed, attempt, global, sections)
  return { seed, attempt, global, sections, transitions }
}

export type GenerateOptions = { lock?: Lock; maxAttempts?: number }

/** 种子 → 通过检查的配方。同一个种子、同一组锁定，永远给出同一份配方。 */
export function generate(seed: number, opts: GenerateOptions = {}): Score {
  const max = opts.maxAttempts ?? 80
  let last: string[] = []
  for (let attempt = 0; attempt < max; attempt++) {
    const s = sampleScore(seed, attempt, opts.lock)
    last = lint(plan(s))
    if (!last.length) return s
  }
  throw new Error(`种子 ${seed} 抽了 ${max} 次都没通过检查：${last.join('；')}`)
}

/** `feel=heavy,camera=locked,tempo=120` → 锁定表。 */
export function parseLock(text: string | undefined): Lock {
  const lock: Record<string, unknown> = {}
  if (!text) return lock
  for (const part of text.split(',')) {
    const [k, v] = part.split('=').map((s) => s.trim())
    if (!k || !v) continue
    if (!(GLOBAL_ORDER as readonly string[]).includes(k)) throw new Error(`没有这根轴：${k}`)
    const { ids } = candidates(k as (typeof GLOBAL_ORDER)[number])
    const val = k === 'tempo' ? Number(v) : v
    if (!ids.includes(val as never)) throw new Error(`${k} 没有选项 ${v}，可选：${ids.join(' / ')}`)
    lock[k] = val
  }
  return lock as Lock
}
