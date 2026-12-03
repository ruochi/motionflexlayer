/**
 * 画面：只有矩形和圆。颜色固定四种，镜头用 shot 取景。
 * 这里不做任何决定，plan 说什么就画什么。
 */
import { clamp, h, progress, pulse, reveal, shot, wiggle, type Child } from 'motionflexlayer'
import { H, W } from './layout.js'
import { actorState, backgroundAt, type Dir, type Plan, type VState } from './plan.js'

const radius = (v: VState) => (v.shape === 'circle' ? Math.min(v.w, v.h) / 2 : Math.min(28, Math.min(v.w, v.h) * 0.12))

function solid(v: VState, color = v.color): Child {
  return h('rect', { x: 0, y: 0, width: v.w, height: v.h, rx: radius(v), fill: color })
}

const dirName = (d: Dir): 'right' | 'left' | 'down' | 'up' => (d[0] > 0 ? 'right' : d[0] < 0 ? 'left' : d[1] > 0 ? 'down' : 'up')

/** 圆角矩形（或圆）的周长上按比例取一段，描线入场用。 */
function perimeterPath(w: number, hh: number, r: number, p: number): string {
  const pts: [number, number][] = []
  const seg = 12
  const arc = (cx: number, cy: number, a0: number) => {
    for (let i = 0; i <= seg; i++) {
      const a = a0 + (i / seg) * (Math.PI / 2)
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
    }
  }
  // 从上边中点顺时针
  pts.push([w / 2, 0])
  arc(w - r, r, -Math.PI / 2)
  arc(w - r, hh - r, 0)
  arc(r, hh - r, Math.PI / 2)
  arc(r, r, Math.PI)
  pts.push([w / 2, 0])
  const lens = [0]
  for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]))
  const target = lens[lens.length - 1]! * p
  let d = `M ${pts[0]![0].toFixed(1)} ${pts[0]![1].toFixed(1)}`
  for (let i = 1; i < pts.length; i++) {
    if (lens[i]! <= target) d += ` L ${pts[i]![0].toFixed(1)} ${pts[i]![1].toFixed(1)}`
    else {
      const k = (target - lens[i - 1]!) / (lens[i]! - lens[i - 1]!)
      d += ` L ${(pts[i - 1]![0] + (pts[i]![0] - pts[i - 1]![0]) * k).toFixed(1)} ${(pts[i - 1]![1] + (pts[i]![1] - pts[i - 1]![1]) * k).toFixed(1)}`
      break
    }
  }
  return d
}

/** 一个角色这一刻的样子 → 节点。 */
export function drawActor(v: VState, opacityScale = 1): Child {
  const look = v.look
  let body: Child
  switch (look.kind) {
    case 'solid':
      body = solid(v)
      break
    case 'wipe':
      body = reveal({ progress: look.p, width: v.w, height: v.h, direction: dirName(look.dir), feather: 0.06 }, solid(v))
      break
    case 'bloom': {
      const far = Math.max(
        Math.hypot(look.ox, look.oy),
        Math.hypot(v.w - look.ox, look.oy),
        Math.hypot(look.ox, v.h - look.oy),
        Math.hypot(v.w - look.ox, v.h - look.oy),
      )
      body = h(
        'layer',
        { width: v.w, height: v.h, x: 0, y: 0, anchor: undefined },
        h('mask', {}, h('rect', { x: 0, y: 0, width: v.w, height: v.h, rx: radius(v) })),
        h('circle', { cx: look.ox, cy: look.oy, r: Math.max(0.5, far * look.p), fill: v.color }),
      )
      break
    }
    case 'split': {
      const q = 1 - look.p
      const halves = look.vertical
        ? [
            h('rect', { x: 0, y: -(v.h / 2) * q * 1.4, width: v.w, height: v.h / 2 + 1, fill: v.color }),
            h('rect', { x: 0, y: v.h / 2 + (v.h / 2) * q * 1.4, width: v.w, height: v.h / 2, fill: v.color }),
          ]
        : [
            h('rect', { x: -(v.w / 2) * q * 1.4, y: 0, width: v.w / 2 + 1, height: v.h, fill: v.color }),
            h('rect', { x: v.w / 2 + (v.w / 2) * q * 1.4, y: 0, width: v.w / 2, height: v.h, fill: v.color }),
          ]
      body = h('layer', { width: v.w, height: v.h, x: 0, y: 0 }, h('mask', {}, h('rect', { x: 0, y: 0, width: v.w, height: v.h, rx: radius(v) })), ...halves)
      break
    }
    case 'draw': {
      const line = clamp(look.p / 0.65)
      const fill = clamp((look.p - 0.55) / 0.45)
      const sw = Math.max(4, Math.min(8, Math.min(v.w, v.h) * 0.04))
      body = h(
        'g',
        {},
        fill > 0.002 ? h('rect', { x: 0, y: 0, width: v.w, height: v.h, rx: radius(v), fill: v.color, opacity: fill }) : null,
        h('path', { d: perimeterPath(v.w, v.h, radius(v), line), stroke: v.color, 'stroke-width': sw, fill: 'none', 'stroke-linecap': 'round' }),
      )
      break
    }
  }
  const op = v.opacity * opacityScale
  if (op <= 0.002) return null
  return h(
    'layer',
    {
      id: v.id,
      x: Math.round(v.cx * 100) / 100,
      y: Math.round(v.cy * 100) / 100,
      anchor: 'center',
      width: Math.round(v.w * 100) / 100,
      height: Math.round(v.h * 100) / 100,
      opacity: op < 1 ? Math.round(op * 1000) / 1000 : undefined,
    },
    body,
  )
}

// ---------------------------------------------------------------- 镜头

export type Cam = { x: number; y: number; zoom: number; rotate: number; shakeX: number; shakeY: number }

export function cameraAt(p: Plan, t: number): Cam {
  const g = p.score.global
  const B = p.beat
  let x = W / 2
  let y = H / 2
  let zoom = 1
  let rotate = 0
  let shakeX = 0
  let shakeY = 0

  if (g.camera === 'drift') zoom *= 1 + 0.06 * progress(t, 0, p.duration, 'inOutSine')
  if (g.camera === 'follow') {
    zoom *= 1.08
    const aim = (i: number) => {
      const f = p.sections[i]!.focal
      return [W / 2 + (f[0] - W / 2) * 0.35, H / 2 + (f[1] - H / 2) * 0.35] as const
    }
    let [ax, ay] = aim(0)
    for (let i = 1; i < p.sections.length; i++) {
      const s = p.sections[i]!
      const k = progress(t, s.from - B / 2, s.from + B, 'inOutCubic')
      if (k <= 0) break
      const [bx, by] = aim(i)
      ax += (bx - ax) * k
      ay += (by - ay) * k
    }
    x = ax
    y = ay
  }
  if (g.camera === 'punch') zoom *= 1 + 0.035 * pulse(t, p.lands, 6, 0.04)
  if (g.camera === 'handheld') {
    zoom *= 1.03
    shakeX += wiggle(t, 0.8, 6, 11)
    shakeY += wiggle(t, 0.7, 5, 12)
    rotate += wiggle(t, 0.5, 0.3, 13)
  }

  // 冲击：顶一下、震一下
  const impacts = p.hits.filter((hh) => hh.kind === 'impact').map((hh) => hh.t)
  if (impacts.length) {
    const k = pulse(t, impacts, 8)
    zoom *= 1 + 0.05 * pulse(t, impacts, 6)
    shakeX += wiggle(t, 23, 16 * k, 3)
    shakeY += wiggle(t, 19, 12 * k, 4)
  }

  // 推穿：指数推近，对准主体中心
  for (const ps of p.pushes) {
    if (t < ps.t0 || t >= ps.t1) continue
    const e = progress(t, ps.t0, ps.t1, 'inQuad')
    const aimK = progress(t, ps.t0, ps.t0 + (ps.t1 - ps.t0) * 0.6, 'outCubic')
    x += (ps.target.cx - x) * aimK
    y += (ps.target.cy - y) * aimK
    zoom *= Math.pow(ps.zoom / zoom, e)
  }
  for (const s of p.settles) if (t >= s && t < s + 2 * B) zoom *= 1 + 0.12 * (1 - progress(t, s, s + 1.5 * B, 'outCubic'))

  // 拉远收尾
  const last = p.sections[p.sections.length - 1]!
  if (g.ending === 'pullback' && t >= last.from) zoom *= 1 + 0.3 * (1 - progress(t, last.from, last.from + 3 * B, 'inOutCubic'))

  return { x, y, zoom, rotate, shakeX, shakeY }
}

// ---------------------------------------------------------------- 舞台

function bands(p: Plan, t: number): Child[] {
  const out: Child[] = []
  for (const b of p.bands) {
    if (t < b.t0 || t >= b.t1) continue
    const k = (t - b.t0) / (b.t1 - b.t0)
    if (b.kind === 'flip') {
      const x1 = W * progress(k, 0, 1, 'inOutCubic')
      out.push(h('rect', { x: 0, y: 0, width: Math.max(1, x1), height: H, fill: b.color }))
    } else {
      const a = progress(k, 0, 0.5, 'inCubic')
      const c = progress(k, 0.5, 1, 'outCubic')
      const x0 = W * c
      const x1 = W * a
      if (x1 - x0 > 1) out.push(h('rect', { x: x0, y: 0, width: x1 - x0, height: H, fill: b.color }))
    }
  }
  return out
}

function rings(p: Plan, t: number): Child[] {
  const out: Child[] = []
  for (const hit of p.hits) {
    if (hit.kind !== 'ring') continue
    const dt = t - hit.t
    if (dt < 0 || dt > 1) continue
    const k = progress(dt, 0, 1, 'outCubic')
    for (const id of hit.targets) {
      const life = p.lives.find((l) => l.id === id && l.section === hit.section)
      if (!life) continue
      const r0 = Math.max(life.home.w, life.home.h) / 2 + 12
      out.push(
        h('circle', {
          cx: life.home.cx,
          cy: life.home.cy,
          r: r0 + 240 * k,
          fill: 'none',
          stroke: '#FF4B2B',
          'stroke-width': 2 + 8 * (1 - k),
          opacity: Math.round((1 - k) * 1000) / 1000,
        }),
      )
    }
  }
  return out
}

/** 舞台上的全部内容，舞台坐标 1920×1080。 */
export function stage(p: Plan, t: number): Child[] {
  const kids: Child[] = [h('rect', { x: 0, y: 0, width: W, height: H, fill: backgroundAt(p, t) })]
  for (const l of p.lives) {
    if (l.echo) {
      const now = actorState(p, l, t)
      for (const [lag, o] of [
        [0.12, 0.18],
        [0.06, 0.35],
      ] as const) {
        const gst = actorState(p, l, t - lag)
        if (gst && now && Math.hypot(gst.cx - now.cx, gst.cy - now.cy) + Math.abs(gst.w - now.w) > 2) kids.push(drawActor(gst, o))
      }
    }
    const v = actorState(p, l, t)
    if (v) kids.push(drawActor(v))
  }
  kids.push(...rings(p, t), ...bands(p, t))
  return kids
}

/** 冲击时的闪白，盖在取景窗上。 */
export function flash(p: Plan, t: number): number {
  const impacts = p.hits.filter((hh) => hh.kind === 'impact').map((hh) => hh.t)
  return impacts.length ? 0.32 * pulse(t, impacts, 14) : 0
}

/** 取景窗：size 是窗口在成片上的大小，舞台始终是 1920×1080。 */
export function viewport(p: Plan, t: number, x: number, y: number, width: number, height: number): Child {
  const c = cameraAt(p, t)
  const k = width / W
  const cam = shot({ width, height, stage: [W, H], x: c.x, y: c.y, zoom: c.zoom * k, rotate: c.rotate, shakeX: c.shakeX * k, shakeY: c.shakeY * k })
  const fl = flash(p, t)
  return h(
    'layer',
    { x, y, width, height, view: cam.view, overflow: 'hidden' },
    h('layer', cam.stage, ...stage(p, t)),
    fl > 0.003 ? h('rect', { x: 0, y: 0, width: W, height: H, fill: '#FFFFFF', opacity: Math.round(fl * 1000) / 1000 }) : null,
  )
}
