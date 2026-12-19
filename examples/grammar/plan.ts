/**
 * 推导：配方 → 每个角色每一刻在哪、什么样子，外加镜头、色带、命中、声音事件。
 *
 * 规则：
 * - 段界都在小节线上；小节数按段内动作需要往上补，保证每段至少停住半秒。
 * - 主体在段首正拍开始动；组从第 1 拍开始，按编排错峰；强调点落在拍上。
 * - 转场改写上一段的退场和下一段的入场（见 transitionPlan）。
 * - 全部是纯函数：同一份配方、同一个 t，永远同一个结果。
 */
import { clamp, hash, lerp, progress, pulse, spring, timeline, type Timeline } from 'motionflexlayer'
import type { Accent, Choreo, Entrance, Exit, Sustain, Transition } from './axes.js'
import { enterK, enterLen, exitK, exitLen, FEELS, landAfter, moveK, squashAt } from './feel.js'
import { focal, H, homes, MARGIN, W, type ActorId, type Home, type Rect, type Shape } from './layout.js'
import type { Role, Score, SectionChoice } from './score.js'

// ---------------------------------------------------------------- 颜色

export const PAPER = '#EDEAE4'
export const INK = '#17171A'
export const ACCENT_COLOR = '#FF4B2B'
export const GRAY = '#9A978F'

export const bgOf = (pol: number) => (pol ? INK : PAPER)
export const fgOf = (pol: number) => (pol ? PAPER : INK)

// ---------------------------------------------------------------- 类型

export type Dir = readonly [number, number]
export type EnterKind = Entrance | 'emit' | 'placed' | 'relay' | 'travel'
export type ExitKind = Exit | 'fade' | 'collapseTo' | 'whip' | 'none' | 'relay'

export type Life = {
  id: ActorId
  role: Role
  shape: Shape
  section: number
  home: Home
  color: string
  lead: boolean
  enter: { kind: EnterKind; t0: number; land: number; dir: Dir; from?: Rect; origin?: readonly [number, number]; moveStart?: number }
  exit: { kind: ExitKind; t0: number; t1: number; dir: Dir; to?: readonly [number, number] }
  sustain: Sustain
  wave: boolean
  echo: boolean
  phase: number
}

export type Hit = { t: number; kind: Exclude<Accent, 'none'>; section: number; targets: ActorId[] }
export type Band = { t0: number; t1: number; kind: 'wipe' | 'flip'; color: string; dir: Dir }
export type Push = { t0: number; t1: number; target: Rect; zoom: number }

export type SoundEvent =
  | { t: number; kind: 'enter'; role: Role; n: number; pan: number; section: number }
  | { t: number; kind: 'exit'; pan: number }
  | { t: number; kind: 'hit'; accent: Exclude<Accent, 'none'> }
  | { t: number; kind: 'transition'; transition: Transition; t0: number }
  | { t: number; kind: 'end' }

export type PlannedSection = {
  index: number
  choice: SectionChoice
  from: number
  to: number
  bars: number
  polarity: number
  bg: string
  homes: Map<ActorId, Home>
  focal: readonly [number, number]
  /** 主体实际用的入场（转场可能改写它）。 */
  entrance: EnterKind
  /** 进这一段用的转场。第一段为 null。 */
  incoming: Transition | null
  outgoing: Transition | null
}

export type Plan = {
  score: Score
  tl: Timeline
  beat: number
  bar: number
  duration: number
  sections: PlannedSection[]
  lives: Life[]
  hits: Hit[]
  bands: Band[]
  pushes: Push[]
  /** 推近落点：每次推穿之后，新段的镜头从 1.12 落回 1。 */
  settles: number[]
  /** 落地时刻：镜头“顶”的时机。 */
  lands: number[]
  events: SoundEvent[]
}

// ---------------------------------------------------------------- 小工具

const LEADS: Role[] = ['hero', 'hero2']
const isLead = (r: Role) => LEADS.includes(r)
const EPS = 1e-6

function ceilTo(t: number, step: number, origin = 0): number {
  return origin + Math.ceil((t - origin) / step - EPS) * step
}

function orderOf(choreo: Choreo | null, n: number, seed: number): number[] {
  const idx = Array.from({ length: n }, (_, i) => i)
  switch (choreo) {
    case 'together':
      return idx.map(() => 0)
    case 'center': {
      const mid = (n - 1) / 2
      const ranks = [...new Set(idx.map((i) => Math.abs(i - mid)))].sort((a, b) => a - b)
      return idx.map((i) => ranks.indexOf(Math.abs(i - mid)))
    }
    case 'random': {
      const perm = [...idx].sort((a, b) => hash(a, seed) - hash(b, seed))
      return idx.map((i) => perm.indexOf(i))
    }
    default:
      return idx
  }
}

function dirFor(layout: string, i: number, seed: number): Dir {
  if (layout === 'left') return [1, 0]
  const dirs: Dir[] = [
    [1, 0],
    [-1, 0],
    [0, -1],
    [0, 1],
  ]
  return dirs[Math.floor(hash(i + 17, seed) * dirs.length)]!
}

const sortRole: Record<Role, number> = { group: 0, hero2: 1, hero: 2, accent: 3 }

function coverZoom(r: Rect, shape: Shape): number {
  const w = shape === 'circle' ? r.w * 0.68 : r.w
  const h = shape === 'circle' ? r.h * 0.68 : r.h
  return Math.max(W / w, H / h) * 1.2
}

// ---------------------------------------------------------------- 推导

type Draft = Omit<Life, 'exit'> & { exit?: Life['exit'] }

/** 段内计划，时间相对段首。 */
type LocalPlan = {
  drafts: Draft[]
  hit: Hit | null
  need: number
  entrance: EnterKind
}

export function plan(score: Score): Plan {
  const g = score.global
  const beat = 60 / g.tempo
  const bar = beat * 4
  const secs = score.sections
  const trs = score.transitions
  const feel = g.feel
  const F = FEELS[feel]
  const seed = score.seed

  const homeList = secs.map((s) => homes(s, g, seed))
  const pol: number[] = [0]
  for (let i = 0; i < trs.length; i++) pol.push(pol[i]! ^ (trs[i] === 'push' || trs[i] === 'flip' ? 1 : 0))

  const colorOf = (role: Role, p: number) => (role === 'accent' ? ACCENT_COLOR : role === 'group' ? GRAY : fgOf(p))

  // ---------- 段内（相对段首）
  const locals: LocalPlan[] = secs.map((sec, i) => {
    const H0 = homeList[i]!
    const incoming = i > 0 ? trs[i - 1]! : null
    const outgoing = trs[i] ?? null
    const prevHomes = i > 0 ? homeList[i - 1]! : null
    const carried = new Set<ActorId>()
    if (incoming === 'relay' && prevHomes) for (const id of H0.keys()) if (prevHomes.has(id)) carried.add(id)
    const P: readonly [number, number] | undefined =
      incoming === 'collapse' && prevHomes ? (prevHomes.get('hero') ? [prevHomes.get('hero')!.cx, prevHomes.get('hero')!.cy] : focal(prevHomes)) : undefined
    const dir: Dir = incoming === 'whip' ? [-1, 0] : dirFor(g.layout, i, seed)

    let base: EnterKind = sec.entrance
    if (incoming === 'dissolve') base = 'fade'
    else if (incoming === 'whip') base = 'slide'
    else if (incoming === 'collapse') base = 'bloom'
    const leadKind: EnterKind = incoming === 'wipe' ? 'placed' : base
    const groupKind: EnterKind = incoming === 'collapse' || sec.kind === 'effect' ? 'emit' : base === 'bloom' ? 'pop' : base
    const accentKind: EnterKind = ['draw', 'wipe', 'split', 'flip', 'grow', 'bloom'].includes(base) ? 'pop' : base

    const startOffset = incoming === 'dissolve' ? -beat / 2 : 0
    const moveStart = -beat / 2
    const drafts: Draft[] = []
    const n = [...H0.keys()].filter((k) => k.startsWith('g')).length
    const ranks = orderOf(sec.choreo, n, seed + i)
    const hasLead = sec.cast.some(isLead)

    const mk = (id: ActorId, home: Home, kind: EnterKind, t0: number, extra: Partial<Draft['enter']> = {}): Draft => {
      const isMove = kind === 'relay' || kind === 'emit'
      const land =
        kind === 'cut' || kind === 'placed'
          ? t0
          : kind === 'fade'
            ? t0 + beat
            : t0 + (kind === 'relay' ? landAfter(feel, beat, 'move') : landAfter(feel, beat, isMove ? 'move' : 'enter'))
      return {
        id,
        role: home.role,
        shape: home.shape,
        section: i,
        home,
        color: colorOf(home.role, pol[i]!),
        lead: isLead(home.role),
        enter: { kind, t0, land, dir, ...extra },
        sustain: sec.sustain,
        wave: sec.choreo === 'wave' && home.role === 'group',
        echo: sec.choreo === 'echo',
        phase: hash(id.length * 31 + (id.charCodeAt(1) || 0), seed + i),
      }
    }

    // 主体
    let leadAt = startOffset
    for (const id of ['hero', 'hero2'] as const) {
      const home = H0.get(id)
      if (!home) continue
      if (carried.has(id)) {
        drafts.push(mk(id, home, 'relay', moveStart, { from: prevHomes!.get(id)! }))
        continue
      }
      const origin = P && leadKind === 'bloom' ? P : undefined
      drafts.push(mk(id, home, leadKind, leadAt, { origin }))
      leadAt += beat / 2
    }

    // 组
    const groupIds = [...H0.keys()].filter((k) => k.startsWith('g'))
    const list = sec.kind === 'list'
    const step = list ? (g.density === 'dense' ? beat / 2 : beat) : sec.choreo === 'together' ? 0 : F.stagger(beat)
    const gStart = hasLead ? beat : incoming === 'dissolve' ? startOffset : 0
    const heroHome = H0.get('hero')
    for (const [k, id] of groupIds.entries()) {
      const home = H0.get(id)!
      if (carried.has(id)) {
        drafts.push(mk(id, home, 'relay', moveStart + ranks[k]! * Math.min(step, 0.04), { from: prevHomes!.get(id)! }))
        continue
      }
      const from: Rect | undefined =
        groupKind === 'emit'
          ? P
            ? { cx: P[0], cy: P[1], w: 0, h: 0 }
            : heroHome
              ? { cx: heroHome.cx, cy: heroHome.cy, w: 0, h: 0 }
              : { cx: W / 2, cy: H / 2, w: 0, h: 0 }
          : undefined
      drafts.push(mk(id, home, groupKind, gStart + ranks[k]! * step, { from }))
    }

    // 强调点与命中
    const lastLand = Math.max(0, ...drafts.map((d) => d.enter.land))
    let hitT: number
    if (sec.kind === 'end' && g.ending === 'stamp') hitT = 0
    else if (sec.kind === 'trigger') hitT = ceilTo(Math.max(lastLand, beat) + beat, beat)
    else if (list) hitT = ceilTo(lastLand, beat)
    else hitT = ceilTo(lastLand + beat / 4, beat)

    const accentHome = H0.get('accent')
    if (accentHome) {
      if (sec.kind === 'trigger') {
        const from = prevHomes?.get('accent') ?? { cx: 320, cy: accentHome.cy, w: accentHome.w, h: accentHome.h }
        const t0 = carried.has('accent') ? moveStart : startOffset
        const d = mk('accent', accentHome, 'travel', t0, { from, moveStart: hitT - 1.25 * beat })
        d.enter.land = hitT
        drafts.push(d)
      } else if (carried.has('accent')) {
        drafts.push(mk('accent', accentHome, 'relay', moveStart, { from: prevHomes!.get('accent')! }))
      } else {
        const la = accentKind === 'cut' ? 0 : landAfter(feel, beat)
        const t0 = Math.max(startOffset, hitT - la)
        const d = mk('accent', accentHome, accentKind, t0)
        drafts.push(d)
        hitT = Math.max(hitT, d.enter.land)
        hitT = ceilTo(hitT, beat / 2)
      }
    }

    const targets: ActorId[] = hasLead
      ? drafts.filter((d) => d.lead).map((d) => d.id)
      : list
        ? [groupIds[groupIds.length - 1]!].filter(Boolean)
        : groupIds
    const hit: Hit | null = sec.accent !== 'none' ? { t: hitT, kind: sec.accent, section: i, targets } : null

    // 需要多长
    const busy = Math.max(...drafts.map((d) => d.enter.land), hit ? hit.t + 0.5 : 0)
    const R = Math.max(0, ...ranks)
    const exitSpan = exitLen(feel, beat) + R * F.stagger(beat) * 0.5
    let out = 0
    if (outgoing === 'cut' || outgoing === 'wipe' || outgoing === 'flip') out = Math.max(outgoing === 'cut' ? 0 : beat / 2, drafts.some((d) => !d.lead) ? exitSpan : 0)
    else if (outgoing === 'relay') out = Math.max(beat / 2, exitSpan)
    else if (outgoing === 'push' || outgoing === 'collapse') out = 0.75 * beat
    else if (outgoing === 'whip' || outgoing === 'dissolve') out = beat / 2
    const need = outgoing == null ? busy + 1.5 : busy + 0.5 + out

    return { drafts, hit, need, entrance: hasLead ? leadKind : groupKind }
  })

  // ---------- 小节数与绝对时间
  const barsOf = secs.map((s, i) => {
    let b = Math.max(s.bars, Math.ceil(locals[i]!.need / bar - EPS))
    if (s.kind === 'end' && bar < 1.99) b = Math.max(b, 2)
    return b
  })
  const starts: number[] = []
  let acc = 0
  for (const b of barsOf) {
    starts.push(acc * bar)
    acc += b
  }
  const duration = acc * bar

  const tl = timeline({ bpm: g.tempo, duration })
  const sections: PlannedSection[] = secs.map((choice, i) => ({
    index: i,
    choice,
    from: starts[i]!,
    to: starts[i]! + barsOf[i]! * bar,
    bars: barsOf[i]!,
    polarity: pol[i]!,
    bg: bgOf(pol[i]!),
    homes: homeList[i]!,
    focal: focal(homeList[i]!),
    entrance: locals[i]!.entrance,
    incoming: i > 0 ? trs[i - 1]! : null,
    outgoing: trs[i] ?? null,
  }))
  for (const s of sections) tl.section(`${s.index}:${s.choice.kind}`, s.from, { kind: s.choice.kind })

  // ---------- 退场（转场改写）
  const lives: Life[] = []
  const hits: Hit[] = []
  const bands: Band[] = []
  const pushes: Push[] = []
  const settles: number[] = []
  const events: SoundEvent[] = []
  const xl = exitLen(feel, beat)

  for (const [i, s] of sections.entries()) {
    const L = locals[i]!
    const T = s.to
    const out = s.outgoing
    const nextHomes = i + 1 < sections.length ? sections[i + 1]!.homes : null
    const groupDrafts = L.drafts.filter((d) => d.role === 'group')
    const ranks = orderOf(s.choice.choreo, groupDrafts.length, seed + i)
    const maxRank = Math.max(0, ...ranks)
    const P = s.homes.get('hero') ? ([s.homes.get('hero')!.cx, s.homes.get('hero')!.cy] as const) : s.focal

    for (const d of L.drafts) {
      const abs: Draft = {
        ...d,
        enter: {
          ...d.enter,
          t0: d.enter.t0 + s.from,
          land: d.enter.land + s.from,
          moveStart: d.enter.moveStart != null ? d.enter.moveStart + s.from : undefined,
        },
      }
      const dir = d.enter.dir
      const rank = d.role === 'group' ? ranks[groupDrafts.indexOf(d)]! : 0
      const ownExit = (): Life['exit'] => {
        const kind = s.choice.exit
        if (kind === 'cut') return { kind, t0: T, t1: T, dir }
        const lag = (maxRank - rank) * F.stagger(beat) * 0.5
        return { kind, t0: T - xl - lag, t1: T - lag, dir }
      }
      let exit: Life['exit']
      if (out == null) exit = { kind: 'none', t0: s.to, t1: s.to + 1, dir }
      else if (out === 'relay') {
        const keep = nextHomes?.has(d.id)
        exit = keep ? { kind: 'relay', t0: T - beat / 2, t1: T - beat / 2, dir } : ownExit()
      } else if (out === 'cut' || out === 'wipe' || out === 'flip') exit = d.lead ? { kind: 'cut', t0: T, t1: T, dir } : ownExit()
      else if (out === 'push') exit = { kind: 'none', t0: T, t1: T, dir }
      else if (out === 'collapse') exit = { kind: 'collapseTo', t0: T - 0.75 * beat, t1: T, dir, to: P }
      else if (out === 'whip') exit = { kind: 'whip', t0: T - beat / 2, t1: T, dir: [-1, 0] }
      else exit = { kind: 'fade', t0: T - beat / 2, t1: T + beat / 2, dir }
      lives.push({ ...abs, exit } as Life)
    }

    if (L.hit) hits.push({ ...L.hit, t: L.hit.t + s.from })

    // 转场的额外画面
    if (out === 'wipe') bands.push({ t0: T - beat / 2, t1: T + beat / 2, kind: 'wipe', color: ACCENT_COLOR, dir: [1, 0] })
    if (out === 'flip') bands.push({ t0: T - beat / 2, t1: T, kind: 'flip', color: bgOf(pol[i + 1]!), dir: [1, 0] })
    if (out === 'push') {
      const id = s.homes.has('hero') ? 'hero' : 'hero2'
      const h = s.homes.get(id)!
      pushes.push({ t0: T - 0.75 * beat, t1: T, target: h, zoom: coverZoom(h, h.shape) })
      settles.push(T)
    }
    if (out) events.push({ t: T, kind: 'transition', transition: out, t0: out === 'push' || out === 'collapse' ? T - 0.75 * beat : T - beat / 2 })
  }

  lives.sort((a, b) => sortRole[a.role] - sortRole[b.role] || a.section - b.section)

  // ---------- 声音事件、落地
  const lands: number[] = []
  const countBy = new Map<number, number>()
  for (const l of [...lives].sort((a, b) => a.enter.t0 - b.enter.t0)) {
    if (l.enter.kind === 'relay' || l.enter.kind === 'placed') continue
    const t = feel === 'heavy' || l.enter.kind === 'travel' ? l.enter.land : l.enter.t0
    const n = countBy.get(l.section) ?? 0
    countBy.set(l.section, n + 1)
    events.push({ t: Math.max(0, t), kind: 'enter', role: l.role, n, pan: (l.home.cx / W - 0.5) * 1.2, section: l.section })
    if (l.lead || l.section === sections.findIndex((s) => s.choice.kind === 'list')) lands.push(l.enter.land)
    if (l.exit.kind !== 'none' && l.exit.kind !== 'relay' && l.exit.kind !== 'cut' && l.exit.kind !== 'collapseTo' && l.exit.kind !== 'whip' && l.exit.kind !== 'fade')
      events.push({ t: l.exit.t0, kind: 'exit', pan: (l.home.cx / W - 0.5) * 1.2 })
  }
  for (const h of hits) {
    events.push({ t: h.t, kind: 'hit', accent: h.kind })
    lands.push(h.t)
  }
  events.push({ t: sections[sections.length - 1]!.from, kind: 'end' })
  events.sort((a, b) => a.t - b.t)
  lands.sort((a, b) => a - b)

  tl.cue('land', lands)
  tl.cue('hit', hits.map((h) => h.t))
  tl.cue('boundary', sections.slice(1).map((s) => s.from))

  return { score, tl, beat, bar, duration, sections, lives, hits, bands, pushes, settles, lands, events }
}

// ---------------------------------------------------------------- 每一刻

export type Look =
  | { kind: 'solid' }
  | { kind: 'bloom'; p: number; ox: number; oy: number }
  | { kind: 'wipe'; p: number; dir: Dir }
  | { kind: 'draw'; p: number }
  | { kind: 'split'; p: number; vertical: boolean }

export type VState = {
  id: ActorId
  role: Role
  shape: Shape
  cx: number
  cy: number
  w: number
  h: number
  color: string
  opacity: number
  look: Look
}

function sustainOffset(kind: Sustain, t: number, phase: number, plan: Plan, amp: number) {
  if (amp <= 0) return { dx: 0, dy: 0, s: 1 }
  const B = plan.beat
  switch (kind) {
    case 'breathe':
      return { dx: 0, dy: 0, s: 1 + 0.035 * amp * Math.sin(((t / (8 * B)) + phase) * Math.PI * 2) }
    case 'pulse': {
      const k = t / B
      const since = (k - Math.floor(k)) * B
      return { dx: 0, dy: 0, s: 1 + 0.04 * amp * Math.exp(-since * 9) }
    }
    case 'drift': {
      const a = phase * Math.PI * 2
      const d = 18 * amp * Math.sin((t / (16 * B)) * Math.PI * 2)
      return { dx: Math.cos(a) * d, dy: Math.sin(a) * d * 0.6, s: 1 }
    }
    case 'orbit': {
      const a = (t / (4 * B) + phase) * Math.PI * 2
      return { dx: Math.cos(a) * 10 * amp, dy: Math.sin(a) * 10 * amp, s: 1 }
    }
    default:
      return { dx: 0, dy: 0, s: 1 }
  }
}

/** 命中对目标的作用：缩放。冲击和过冲胀一下，蓄势先收再弹。 */
function hitScale(plan: Plan, l: Life, t: number): number {
  let s = 1
  for (const h of plan.hits) {
    if (!h.targets.includes(l.id) || h.section !== l.section) continue
    const dt = t - h.t
    if (h.kind === 'overshoot' && dt > -0.05) s *= 1 + 0.14 * pulse(t, [h.t], 7, 0.06)
    if (h.kind === 'impact' && dt > 0) s *= 1 + 0.06 * Math.exp(-dt * 10) * Math.cos(dt * 40)
    if (h.kind === 'windup') {
      const pre = progress(t, h.t - plan.beat * 0.75, h.t, 'inOutQuad')
      if (dt < 0) s *= 1 - 0.12 * pre
      else s *= 0.88 + 0.12 * spring(dt, { damping: 8, stiffness: 220 })
    }
  }
  return s
}

const lerpRect = (a: Rect, b: Rect, k: number): Rect => ({ cx: lerp(a.cx, b.cx, k), cy: lerp(a.cy, b.cy, k), w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k) })

/** 入场对落点的作用。k 可以过冲。返回 null 表示这一刻还看不见。 */
function applyEnter(kind: EnterKind, l: Life, r: Rect, k: number, dt: number, plan: Plan): { r: Rect; opacity: number; look: Look } | null {
  const travel = FEELS[plan.score.global.feel].travel
  const [dx, dy] = l.enter.dir
  const kc = clamp(k)
  const solid: Look = { kind: 'solid' }
  switch (kind) {
    case 'pop': {
      if (k <= 0.002) return null
      return { r: { ...r, w: r.w * k, h: r.h * k }, opacity: 1, look: solid }
    }
    case 'slide':
      return { r: { ...r, cx: r.cx - dx * travel * (1 - k), cy: r.cy - dy * travel * (1 - k) }, opacity: clamp(k * 3), look: solid }
    case 'drop':
      return { r: { ...r, cy: r.cy - travel * 1.2 * (1 - k) }, opacity: clamp(k * 3), look: solid }
    case 'grow': {
      if (k <= 0.002) return null
      if (dx !== 0) {
        const w = r.w * k
        const edge = dx > 0 ? r.cx - r.w / 2 : r.cx + r.w / 2
        return { r: { ...r, w, cx: edge + (dx > 0 ? w / 2 : -w / 2) }, opacity: 1, look: solid }
      }
      const h = r.h * k
      const edge = dy > 0 ? r.cy - r.h / 2 : r.cy + r.h / 2
      return { r: { ...r, h, cy: edge + (dy > 0 ? h / 2 : -h / 2) }, opacity: 1, look: solid }
    }
    case 'wipe':
      return kc <= 0.002 ? null : { r, opacity: 1, look: kc >= 1 ? solid : { kind: 'wipe', p: kc, dir: l.enter.dir } }
    case 'draw':
      return kc <= 0.002 ? null : { r, opacity: 1, look: kc >= 1 ? solid : { kind: 'draw', p: kc } }
    case 'split':
      return kc <= 0.002 ? null : { r, opacity: 1, look: kc >= 1 ? solid : { kind: 'split', p: kc, vertical: dy !== 0 } }
    case 'bloom': {
      if (kc <= 0.002) return null
      const o = l.enter.origin ?? [r.cx, r.cy]
      return { r, opacity: 1, look: kc >= 1 ? solid : { kind: 'bloom', p: kc, ox: o[0] - (r.cx - r.w / 2), oy: o[1] - (r.cy - r.h / 2) } }
    }
    case 'flip': {
      const a = (1 - k) * (Math.PI / 2)
      const w = r.w * Math.abs(Math.cos(a))
      if (w < 1) return null
      return { r: { ...r, w }, opacity: 1, look: solid }
    }
    case 'cut':
    case 'placed':
      return dt >= 0 ? { r, opacity: 1, look: solid } : null
    case 'fade':
      return { r, opacity: progress(dt, 0, plan.beat, 'inOutSine'), look: solid }
    case 'emit': {
      const from = l.enter.from ?? r
      const s = 0.2 + 0.8 * k
      if (k <= 0.002) return null
      return { r: { cx: lerp(from.cx, r.cx, k), cy: lerp(from.cy, r.cy, k), w: r.w * s, h: r.h * s }, opacity: clamp(k * 4), look: solid }
    }
    case 'relay': {
      const from = l.enter.from ?? r
      return { r: lerpRect(from, r, k), opacity: 1, look: solid }
    }
    case 'travel': {
      const from = l.enter.from ?? r
      const ms = l.enter.moveStart ?? l.enter.land
      const t = l.enter.t0 + dt
      const p = progress(t, ms, l.enter.land, 'inCubic')
      const pop = clamp(dt / (plan.beat / 4))
      return { r: { ...lerpRect(from, r, p), w: r.w * (0.4 + 0.6 * pop), h: r.h * (0.4 + 0.6 * pop) }, opacity: 1, look: solid }
    }
  }
}

/** 某一刻某个角色的样子。看不见返回 null。 */
export function actorState(plan: Plan, l: Life, t: number): VState | null {
  const { enter, exit } = l
  if (t < enter.t0 || t >= exit.t1) return null
  const feel = plan.score.global.feel
  const B = plan.beat

  // 停留
  const ampIn = clamp((t - enter.land) / 0.4)
  const ampOut = exit.kind === 'none' ? 1 : clamp((exit.t0 - t) / 0.3)
  const sus = sustainOffset(l.sustain, t, l.phase, plan, ampIn * ampOut)
  const hs = hitScale(plan, l, t)
  const sq = squashAt(feel, t - enter.land) * (enter.kind === 'drop' || enter.kind === 'pop' || enter.kind === 'emit' ? 1 : 0.5)
  let r: Rect = {
    cx: l.home.cx + sus.dx,
    cy: l.home.cy + sus.dy,
    w: l.home.w * sus.s * hs * (1 + sq),
    h: l.home.h * sus.s * hs * (1 - sq),
  }
  let opacity = 1
  let look: Look = { kind: 'solid' }

  // 入场
  const dt = t - enter.t0
  const settle = enter.kind === 'relay' || enter.kind === 'emit' ? Math.max(enterLen(feel, B), 2 * B) : enterLen(feel, B)
  if (enter.kind === 'travel' ? t < enter.land : dt < settle + 0.02) {
    const k = enter.kind === 'relay' || enter.kind === 'emit' ? moveK(feel, dt, B) : enter.kind === 'travel' ? 1 : enterK(feel, dt, B)
    const res = applyEnter(enter.kind, l, r, k, dt, plan)
    if (!res) return null
    r = res.r
    opacity = res.opacity
    look = res.look
    if (l.wave) r = { ...r, cy: r.cy - 46 * Math.sin(Math.PI * clamp(k)) }
  }

  // 退场
  if (exit.kind !== 'none' && exit.kind !== 'relay' && exit.kind !== 'cut' && t >= exit.t0) {
    const p = clamp((t - exit.t0) / Math.max(EPS, exit.t1 - exit.t0))
    const e = exitK(feel, p)
    const travel = FEELS[feel].travel
    switch (exit.kind) {
      case 'reverse': {
        const kind = (['relay', 'placed', 'emit', 'travel', 'cut', 'fade'] as EnterKind[]).includes(enter.kind) ? 'pop' : enter.kind
        const res = applyEnter(kind, l, r, 1 - e, 1, plan)
        if (!res) return null
        r = res.r
        opacity *= res.opacity
        look = res.look
        break
      }
      case 'carry': {
        const [dx, dy] = enter.dir
        r = { ...r, cx: r.cx + dx * travel * 1.4 * e, cy: r.cy + dy * travel * 1.4 * e }
        opacity *= 1 - clamp((p - 0.35) / 0.65)
        break
      }
      case 'collapse': {
        const s = 1 - e
        if (s <= 0.01) return null
        r = { ...r, w: r.w * s, h: r.h * s }
        break
      }
      case 'collapseTo': {
        const to = exit.to ?? [r.cx, r.cy]
        const s = 1 - 0.92 * e
        r = { cx: lerp(r.cx, to[0], e), cy: lerp(r.cy, to[1], e), w: r.w * s, h: r.h * s }
        if (p > 0.97) return null
        break
      }
      case 'wipe': {
        const q = 1 - e
        if (q <= 0.002) return null
        look = { kind: 'wipe', p: q, dir: [-enter.dir[0], -enter.dir[1]] }
        break
      }
      case 'whip': {
        r = { ...r, cx: r.cx - 760 * e }
        opacity *= 1 - clamp((p - 0.45) / 0.55)
        break
      }
      case 'fade':
        opacity *= 1 - progress(p, 0, 1, 'inOutSine')
        break
    }
  }
  if (opacity <= 0.002 || r.w < 0.5 || r.h < 0.5) return null
  return { id: l.id, role: l.role, shape: l.shape, cx: r.cx, cy: r.cy, w: r.w, h: r.h, color: l.color, opacity, look }
}

/** 某一刻的底色。翻转色带扫完之后、推穿之后，底色对调。 */
export function backgroundAt(plan: Plan, t: number): string {
  let s = plan.sections[0]!
  for (const x of plan.sections) if (t >= x.from - EPS) s = x
  return s.bg
}

// ---------------------------------------------------------------- 检查

const overlap = (a: Rect, b: Rect, gap: number) =>
  Math.abs(a.cx - b.cx) < (a.w + b.w) / 2 + gap && Math.abs(a.cy - b.cy) < (a.h + b.h) / 2 + gap

/** 推导结果的硬规则。返回问题列表，空表示通过。 */
export function lint(p: Plan): string[] {
  const issues: string[] = []
  // 开场 0.25 秒内必须看到东西
  if (!p.lives.some((l) => (actorState(p, l, 0.25)?.opacity ?? 0) > 0.05)) issues.push('开场 0.25 秒还是空的')
  if (p.duration < 6 || p.duration > 15) issues.push(`总长 ${p.duration.toFixed(2)} 秒，不在 6–15 秒`)
  for (const s of p.sections) {
    const L = p.lives.filter((l) => l.section === s.index)
    const busy = Math.max(...L.map((l) => l.enter.land), ...p.hits.filter((h) => h.section === s.index).map((h) => h.t + 0.25))
    if (s.outgoing == null) {
      if (p.duration - busy < 1.5) issues.push(`收尾只停了 ${(p.duration - busy).toFixed(2)} 秒`)
    } else {
      const free = Math.min(...L.map((l) => (l.exit.kind === 'relay' ? l.exit.t0 : l.exit.t0)), s.to - (s.outgoing === 'wipe' || s.outgoing === 'flip' ? p.beat / 2 : 0))
      if (free - busy < 0.5 - EPS) issues.push(`第 ${s.index + 1} 段只停了 ${(free - busy).toFixed(2)} 秒`)
    }
    const hs = [...s.homes.values()]
    for (let a = 0; a < hs.length; a++) {
      const A = hs[a]!
      if (A.cx - A.w / 2 < MARGIN - EPS || A.cx + A.w / 2 > W - MARGIN + EPS || A.cy - A.h / 2 < MARGIN - EPS || A.cy + A.h / 2 > H - MARGIN + EPS)
        issues.push(`第 ${s.index + 1} 段 ${A.role} 出了安全边`)
      for (let b = a + 1; b < hs.length; b++) {
        // 撞：强调点就是要贴着主体停下
        if (s.choice.kind === 'trigger') continue
        if (overlap(A, hs[b]!, 8)) issues.push(`第 ${s.index + 1} 段 ${A.role} 和 ${hs[b]!.role} 挤在一起`)
      }
    }
    if (Math.abs(s.from / p.bar - Math.round(s.from / p.bar)) > 1e-6) issues.push(`第 ${s.index + 1} 段不在小节线上`)
  }
  for (const h of p.hits) if (Math.abs(h.t / (p.beat / 2) - Math.round(h.t / (p.beat / 2))) > 1e-6) issues.push(`命中 ${h.t.toFixed(2)} 不在拍上`)
  return [...new Set(issues)]
}
