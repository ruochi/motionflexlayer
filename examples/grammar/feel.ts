/**
 * 手感 → 数字。全片只用一种手感，入场、退场、接力、错峰都从这里取，
 * 所以同一支片子里所有东西“动起来是一家人”。
 */
import { progress, spring, springDuration, steps, type SpringConfig } from 'motionflexlayer'
import type { Feel } from './axes.js'

type Curve = { kind: 'ease'; ease: Parameters<typeof progress>[3]; beats: number } | { kind: 'spring'; spring: SpringConfig }

export type FeelSpec = {
  enter: Curve
  exit: { ease: Parameters<typeof progress>[3]; beats: number }
  /** 接力、收点、聚拢这类“从 A 移到 B”的运动。 */
  move: Curve
  /** 组内错峰，秒。stepped 用四分之一拍，卡在网格上。 */
  stagger: (beat: number) => number
  /** 落地压扁的幅度。0 表示不压。 */
  squash: number
  /** 入场位移的距离，像素。 */
  travel: number
}

export const FEELS: Record<Feel, FeelSpec> = {
  crisp: {
    enter: { kind: 'ease', ease: 'outExpo', beats: 0.75 },
    exit: { ease: 'inCubic', beats: 0.5 },
    move: { kind: 'ease', ease: 'inOutCubic', beats: 0.75 },
    stagger: () => 0.06,
    squash: 0,
    travel: 220,
  },
  bouncy: {
    enter: { kind: 'spring', spring: { damping: 9, stiffness: 190 } },
    exit: { ease: 'inBack', beats: 0.5 },
    move: { kind: 'spring', spring: { damping: 11, stiffness: 170 } },
    stagger: () => 0.07,
    squash: 0.05,
    travel: 260,
  },
  heavy: {
    enter: { kind: 'spring', spring: { damping: 22, stiffness: 90 } },
    exit: { ease: 'inQuart', beats: 0.75 },
    move: { kind: 'ease', ease: 'inOutQuart', beats: 1 },
    stagger: () => 0.1,
    squash: 0.06,
    travel: 320,
  },
  floaty: {
    enter: { kind: 'ease', ease: 'inOutSine', beats: 1.5 },
    exit: { ease: 'inOutSine', beats: 1 },
    move: { kind: 'ease', ease: 'inOutSine', beats: 1.5 },
    stagger: () => 0.14,
    squash: 0,
    travel: 140,
  },
  stepped: {
    enter: { kind: 'ease', ease: steps(5), beats: 1 },
    exit: { ease: steps(3), beats: 0.5 },
    move: { kind: 'ease', ease: steps(6), beats: 1 },
    stagger: (beat) => beat / 4,
    squash: 0,
    travel: 200,
  },
  snappy: {
    enter: { kind: 'ease', ease: 'outQuart', beats: 0.3 },
    exit: { ease: 'inExpo', beats: 0.25 },
    move: { kind: 'ease', ease: 'outQuart', beats: 0.5 },
    stagger: () => 0.05,
    squash: 0.08,
    travel: 280,
  },
}

function curveK(c: Curve, dt: number, beat: number): number {
  if (dt <= 0) return 0
  if (c.kind === 'spring') return spring(dt, c.spring)
  return progress(dt, 0, c.beats * beat, c.ease)
}

function curveLen(c: Curve, beat: number): number {
  if (c.kind === 'spring') return springDuration(c.spring, 0.01)
  return c.beats * beat
}

/** 入场进度。弹簧会过冲到 1 以上。 */
export const enterK = (feel: Feel, dt: number, beat: number) => curveK(FEELS[feel].enter, dt, beat)
/** 入场完全停稳需要的秒数。 */
export const enterLen = (feel: Feel, beat: number) => curveLen(FEELS[feel].enter, beat)
export const moveK = (feel: Feel, dt: number, beat: number) => curveK(FEELS[feel].move, dt, beat)
export const moveLen = (feel: Feel, beat: number) => curveLen(FEELS[feel].move, beat)
export const exitLen = (feel: Feel, beat: number) => FEELS[feel].exit.beats * beat
/** 退场进度 0..1，p 是线性时间比例。 */
export const exitK = (feel: Feel, p: number) => progress(p, 0, 1, FEELS[feel].exit.ease)

/** “看起来到位了”的时刻：进度第一次到 0.95。声音、镜头顶、强调都对这一刻。 */
export function landAfter(feel: Feel, beat: number, curve: 'enter' | 'move' = 'enter'): number {
  const c = FEELS[feel][curve]
  const len = curveLen(c, beat)
  for (let t = 0; t <= len; t += 0.005) if (curveK(c, t, beat) >= 0.95) return t
  return len
}

/** 落地压扁：落地后很快弹回。返回 0..squash。 */
export function squashAt(feel: Feel, sinceLand: number): number {
  const s = FEELS[feel].squash
  if (s <= 0 || sinceLand < 0 || sinceLand > 0.5) return 0
  return s * Math.exp(-sinceLand * 14) * Math.cos(sinceLand * 30)
}
