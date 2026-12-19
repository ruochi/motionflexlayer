/**
 * 构图：每段里每个角色停在哪。只算“到位后”的位置，动作交给 plan。
 *
 * 舞台 1920×1080，四周留 96px。主体是大圆角矩形（对比里的另一方是圆），
 * 组是一排同样大小的方块或圆点，强调点是一个小红点。
 */
import { hash } from 'motionflexlayer'
import type { Layout } from './axes.js'
import type { Global, Role, SectionChoice } from './score.js'

export const W = 1920
export const H = 1080
export const MARGIN = 96

export type Shape = 'rect' | 'circle'
export type Rect = { cx: number; cy: number; w: number; h: number }
export type Home = Rect & { shape: Shape; role: Role }

export type ActorId = 'hero' | 'hero2' | 'accent' | `g${number}`

export const groupSize = (g: Global): number => (g.density === 'sparse' ? 3 : g.density === 'medium' ? 4 : g.arc === 'list' ? 6 : 5)

const ACCENT_D = 56

function heroAlone(layout: Layout): Rect {
  switch (layout) {
    case 'center':
      return { cx: 960, cy: 540, w: 620, h: 340 }
    case 'left':
      return { cx: 260 + 310, cy: 540, w: 620, h: 340 }
    case 'thirds':
      return { cx: 640, cy: 540, w: 500, h: 440 }
    case 'diagonal':
      return { cx: 1300, cy: 660, w: 600, h: 340 }
    case 'ring':
      return { cx: 960, cy: 540, w: 360, h: 360 }
  }
}

function heroWithGroup(layout: Layout): Rect {
  switch (layout) {
    case 'center':
      return { cx: 960, cy: 410, w: 520, h: 290 }
    case 'left':
      return { cx: 260 + 270, cy: 400, w: 540, h: 290 }
    case 'thirds':
      return { cx: 640, cy: 540, w: 460, h: 400 }
    case 'diagonal':
      return { cx: 1440, cy: 770, w: 460, h: 260 }
    case 'ring':
      return { cx: 960, cy: 540, w: 260, h: 260 }
  }
}

/** 组的格位。withHero 表示主体也在场，组要让开。 */
function groupSlots(layout: Layout, n: number, withHero: boolean): Rect[] {
  const s = n <= 4 ? (withHero ? 112 : 150) : withHero ? 96 : 124
  const row = (cx: number, cy: number, gap: number, alignLeft?: number) => {
    const span = n * s + (n - 1) * gap
    const x0 = alignLeft != null ? alignLeft : cx - span / 2
    return Array.from({ length: n }, (_, i) => ({ cx: x0 + s / 2 + i * (s + gap), cy, w: s, h: s }))
  }
  switch (layout) {
    case 'center':
      return withHero ? row(960, 790, s * 0.55) : row(960, 540, s * 0.6)
    case 'left':
      return withHero ? row(0, 780, s * 0.5, 260) : row(0, 540, s * 0.55, 260)
    case 'thirds': {
      const cols = n <= 4 ? 2 : 3
      const rows = Math.ceil(n / cols)
      const gap = s * 0.45
      const cx = withHero ? 1340 : 1280
      const out: Rect[] = []
      for (let i = 0; i < n; i++) {
        const c = i % cols
        const r = Math.floor(i / cols)
        const inRow = Math.min(cols, n - r * cols)
        const x0 = cx - (inRow * s + (inRow - 1) * gap) / 2
        out.push({ cx: x0 + s / 2 + c * (s + gap), cy: 540 - ((rows - 1) * (s + gap)) / 2 + r * (s + gap), w: s, h: s })
      }
      return out
    }
    case 'diagonal': {
      const [x0, y0, x1, y1] = withHero ? [300, 260, 1020, 640] : [380, 300, 1540, 780]
      return Array.from({ length: n }, (_, i) => {
        const k = n === 1 ? 0.5 : i / (n - 1)
        return { cx: x0 + (x1 - x0) * k, cy: y0 + (y1 - y0) * k, w: s, h: s }
      })
    }
    case 'ring': {
      const R = withHero ? 330 : 300
      return Array.from({ length: n }, (_, i) => {
        const a = -Math.PI / 2 + (i / n) * Math.PI * 2
        return { cx: 960 + Math.cos(a) * R, cy: 540 + Math.sin(a) * R, w: s, h: s }
      })
    }
  }
}

/** 聚：挤成一团，紧贴着排。 */
function cluster(n: number): Rect[] {
  const s = 96
  const gap = 12
  const cols = n <= 4 ? 2 : 3
  const rows = Math.ceil(n / cols)
  return Array.from({ length: n }, (_, i) => {
    const c = i % cols
    const r = Math.floor(i / cols)
    const inRow = Math.min(cols, n - r * cols)
    const x0 = 960 - (inRow * s + (inRow - 1) * gap) / 2
    return { cx: x0 + s / 2 + c * (s + gap), cy: 540 - ((rows - 1) * (s + gap)) / 2 + r * (s + gap), w: s, h: s }
  })
}

/** 散：按格子打散，每格里抖一下，种子决定。 */
function scattered(n: number, seed: number): Rect[] {
  const s = 120
  const cols = n <= 4 ? 2 : 3
  const rows = Math.ceil(n / cols)
  const order = Array.from({ length: cols * rows }, (_, i) => i).sort((a, b) => hash(a, seed) - hash(b, seed))
  const x0 = 240
  const x1 = 1680
  const y0 = 220
  const y1 = 860
  const cw = (x1 - x0) / cols
  const ch = (y1 - y0) / rows
  return Array.from({ length: n }, (_, i) => {
    const cell = order[i]!
    const c = cell % cols
    const r = Math.floor(cell / cols)
    const jx = (hash(i * 3 + 1, seed) - 0.5) * (cw - s - 40)
    const jy = (hash(i * 3 + 2, seed) - 0.5) * (ch - s - 40)
    return { cx: x0 + cw * (c + 0.5) + jx, cy: y0 + ch * (r + 0.5) + jy, w: s, h: s }
  })
}

function accentBeside(hero: Rect): Rect {
  return { cx: hero.cx + hero.w / 2 + 40 + ACCENT_D / 2, cy: hero.cy - hero.h / 2 + ACCENT_D / 2, w: ACCENT_D, h: ACCENT_D }
}

/** 一段里每个角色的落点。 */
export function homes(sec: SectionChoice, g: Global, seed: number): Map<ActorId, Home> {
  const out = new Map<ActorId, Home>()
  const n = groupSize(g)
  const gShape: Shape = g.shape === 'dot' ? 'circle' : 'rect'
  const has = (r: Role) => sec.cast.includes(r)
  const put = (id: ActorId, r: Rect, shape: Shape, role: Role) => out.set(id, { ...r, shape, role })
  const putGroup = (slots: Rect[]) => slots.forEach((r, i) => put(`g${i}`, r, gShape, 'group'))

  switch (sec.kind) {
    case 'a':
    case 'b':
    case 'merge': {
      const diag = g.layout === 'diagonal'
      const A: Rect = sec.kind === 'merge' ? { cx: 700, cy: diag ? 460 : 540, w: 420, h: 260 } : { cx: 620, cy: diag ? 420 : 540, w: 520, h: 320 }
      const B: Rect = sec.kind === 'merge' ? { cx: 1240, cy: diag ? 620 : 540, w: 300, h: 300 } : { cx: 1300, cy: diag ? 660 : 540, w: 400, h: 400 }
      if (has('hero')) put('hero', A, 'rect', 'hero')
      if (has('hero2')) put('hero2', B, 'circle', 'hero2')
      if (has('accent')) put('accent', { cx: (A.cx + A.w / 2 + B.cx - B.w / 2) / 2, cy: (A.cy + B.cy) / 2, w: ACCENT_D, h: ACCENT_D }, 'circle', 'accent')
      return out
    }
    case 'setup':
    case 'trigger': {
      const hero: Rect = { cx: 1240, cy: 540, w: 520, h: 320 }
      put('hero', hero, 'rect', 'hero')
      // 因：强调点远远停在左边；撞：它的落点贴着主体左边。
      const ax = sec.kind === 'setup' ? 320 : hero.cx - hero.w / 2 - ACCENT_D / 2 - 2
      put('accent', { cx: ax, cy: hero.cy, w: ACCENT_D, h: ACCENT_D }, 'circle', 'accent')
      return out
    }
    case 'scatter':
      putGroup(scattered(n, seed))
      return out
    case 'gather':
      putGroup(cluster(n))
      return out
    default:
      break
  }

  const withGroup = has('group')
  if (has('hero')) {
    const hero = withGroup ? heroWithGroup(g.layout) : heroAlone(g.layout)
    put('hero', hero, 'rect', 'hero')
    if (has('accent')) put('accent', accentBeside(hero), 'circle', 'accent')
  }
  if (withGroup) putGroup(groupSlots(g.layout, n, has('hero')))
  return out
}

/** 一组落点的重心，跟随镜头对准它。 */
export function focal(hs: Map<ActorId, Home>): [number, number] {
  let x = 0
  let y = 0
  let wsum = 0
  for (const h of hs.values()) {
    const w = h.w * h.h
    x += h.cx * w
    y += h.cy * w
    wsum += w
  }
  return wsum > 0 ? [x / wsum, y / wsum] : [W / 2, H / 2]
}
