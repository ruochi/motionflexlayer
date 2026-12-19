/**
 * 配方卡：右边是这支片子抽到的轴，下面是段落时间条。
 * 都在取景窗外面，用成片像素，不受镜头影响。
 */
import { h, mixColor, place, pulse, text, type Child } from 'motionflexlayer'
import { AXIS_ZH, GLOBAL_AXES, zh } from './axes.js'
import type { Plan } from './plan.js'
import { ACCENT_COLOR, PAPER } from './plan.js'
import { SECTION_ZH } from './score.js'

export const FRAME_BG = '#1B1B1E'
const DIM = '#8B8983'
const BLOCK = '#2C2C30'
const BLOCK_ON = '#3A3A40'

const ENTER_ZH: Record<string, string> = { emit: '迸出', placed: '已在', relay: '接力', travel: '飞来' }
const enterZh = (k: string) => ENTER_ZH[k] ?? zh('entrance', k)

function row(x: number, y: number, label: string, value: string, color = PAPER): Child[] {
  return [
    place({ x, y, anchor: 'left' }, text(label, { fontSize: 24, color: DIM })),
    place({ x: x + 84, y, anchor: 'left' }, text(value, { fontSize: 26, fontWeight: 700, color })),
  ]
}

export function hud(p: Plan, t: number): Child[] {
  const s = p.score
  const g = s.global
  const x0 = 1520
  const kids: Child[] = []

  kids.push(place({ x: x0, y: 72, anchor: 'left' }, text(`种子 ${s.seed}`, { fontSize: 40, fontWeight: 800, color: PAPER })))
  if (s.attempt > 0) kids.push(place({ x: 1720, y: 76, anchor: 'left' }, text(`重抽 ${s.attempt}`, { fontSize: 24, color: DIM })))

  let y = 132
  for (const axis of GLOBAL_AXES) {
    kids.push(...row(x0, y, AXIS_ZH[axis], zh(axis, g[axis])))
    y += 40
  }
  kids.push(h('line', { x1: x0, y1: y - 6, x2: 1880, y2: y - 6, stroke: '#3A3A40', 'stroke-width': 2 }))

  const cur = [...p.sections].reverse().find((x) => t >= x.from - 1e-6) ?? p.sections[0]!
  const c = cur.choice
  y += 32
  kids.push(
    place(
      { x: x0, y, anchor: 'left' },
      text(`第 ${cur.index + 1}/${p.sections.length} 段 · ${SECTION_ZH[c.kind]}`, { fontSize: 30, fontWeight: 800, color: PAPER }),
    ),
  )
  y += 48
  const hitTimes = p.hits.filter((x) => x.section === cur.index).map((x) => x.t)
  const hot = pulse(t, hitTimes, 4)
  kids.push(...row(x0, y, '入场', enterZh(cur.entrance)))
  y += 40
  kids.push(...row(x0, y, '编排', c.choreo ? zh('choreo', c.choreo) : '—'))
  y += 40
  kids.push(...row(x0, y, '停留', zh('sustain', c.sustain)))
  y += 40
  kids.push(...row(x0, y, '强调', zh('accent', c.accent), hot > 0.02 ? mixColor(PAPER, ACCENT_COLOR, Math.min(1, hot * 1.5)) : PAPER))
  y += 40
  kids.push(...row(x0, y, '转场', cur.outgoing ? zh('transition', cur.outgoing) : '—', cur.outgoing ? ACCENT_COLOR : PAPER))

  kids.push(...strip(p, t))
  return kids
}

/** 底部时间条：段落块、转场名、落地刻度、播放头。 */
function strip(p: Plan, t: number): Child[] {
  const X0 = 40
  const X1 = 1880
  const xOf = (v: number) => X0 + ((X1 - X0) * v) / p.duration
  const kids: Child[] = []
  for (const s of p.sections) {
    const a = xOf(s.from) + 3
    const b = xOf(s.to) - 3
    const on = t >= s.from && t < s.to
    kids.push(h('rect', { x: a, y: 884, width: b - a, height: 56, rx: 8, fill: on ? BLOCK_ON : BLOCK }))
    kids.push(
      place(
        { x: a + 16, y: 912, anchor: 'left' },
        text(`${SECTION_ZH[s.choice.kind]} · ${enterZh(s.entrance)}`, { fontSize: 24, fontWeight: 700, color: on ? PAPER : DIM }),
      ),
    )
    if (s.outgoing) {
      const bx = xOf(s.to)
      kids.push(h('line', { x1: bx, y1: 878, x2: bx, y2: 1000, stroke: ACCENT_COLOR, 'stroke-width': 2 }))
      kids.push(place({ x: bx, y: 972, anchor: 'center' }, text(zh('transition', s.outgoing), { fontSize: 24, fontWeight: 700, color: ACCENT_COLOR })))
    }
  }
  // 小节刻度
  for (let b = 0; b * p.bar < p.duration - 1e-6; b++) {
    const x = xOf(b * p.bar)
    kids.push(h('line', { x1: x, y1: 1014, x2: x, y2: 1034, stroke: '#4A4A50', 'stroke-width': 2 }))
  }
  for (const l of p.lands) kids.push(h('line', { x1: xOf(l), y1: 1018, x2: xOf(l), y2: 1030, stroke: DIM, 'stroke-width': 2 }))
  for (const hh of p.hits) kids.push(h('circle', { cx: xOf(hh.t), cy: 1024, r: 7, fill: ACCENT_COLOR }))
  const px = xOf(Math.min(t, p.duration))
  kids.push(h('line', { x1: px, y1: 874, x2: px, y2: 1040, stroke: PAPER, 'stroke-width': 3 }))
  return kids
}
