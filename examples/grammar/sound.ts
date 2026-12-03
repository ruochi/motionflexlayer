/**
 * 声音：从 plan 的事件推出来，不另外写时间。
 *
 * - 铺底（bed）定底色：律动有鼓、氛围是和弦、极简只有低音；
 * - 手感定乐器家族：弹 → 拨弦/马林巴，干脆 → 叮/嗒，重 → 闷击/下沉，飘 → 钟/铺底，顿 → 木质，砸 → 拍手/冲击；
 * - 入场一个音，同一段里越往后音越高；命中、转场各有固定的声音动作。
 */
import { synthSource, type Synth } from '../synth/index.js'
import type { Feel } from './axes.js'
import type { Plan } from './plan.js'

const SCALE = [57, 60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84]
/** 每段一个和弦：Am F C G，收尾回到 Am。 */
const CHORDS = [
  [57, 60, 64],
  [53, 57, 60],
  [48, 55, 64],
  [55, 59, 62],
]
const ROOTS = [45, 41, 48, 43]

function leadHit(s: Synth, feel: Feel, t: number, pan: number, chord: number[]) {
  switch (feel) {
    case 'crisp':
      s.ping(t, 76, 0.13, pan)
      s.tick(t, 0.06, pan)
      break
    case 'bouncy':
      s.marimba(t, 64, 0.2, pan)
      s.pluck(t + 0.01, 76, 0.1, pan)
      break
    case 'heavy':
      s.thock(t, 0.3, pan)
      s.subDrop(t, 0.22)
      break
    case 'floaty':
      s.bell(t, 76, 0.1, pan, 2.4, 0.7)
      break
    case 'stepped':
      s.thock(t, 0.22, pan)
      s.marimba(t, 69, 0.16, pan)
      break
    case 'snappy':
      s.clap(t, 0.3)
      s.supersaw(t, 0.16, chord.map((m) => m + 12), 0.05, 3600)
      break
  }
}

function groupNote(s: Synth, feel: Feel, t: number, n: number, pan: number) {
  const m = SCALE[Math.min(SCALE.length - 1, 3 + n)]!
  switch (feel) {
    case 'crisp':
      s.ping(t, m + 12, 0.07, pan)
      break
    case 'bouncy':
      s.pluck(t, m, 0.11, pan)
      break
    case 'heavy':
      s.marimba(t, m - 12, 0.14, pan)
      break
    case 'floaty':
      s.bell(t, m + 12, 0.05, pan, 1.6, 0.5)
      break
    case 'stepped':
      s.marimba(t, m, 0.12, pan)
      s.tick(t, 0.04, pan)
      break
    case 'snappy':
      s.pluck(t, m, 0.1, pan)
      s.hat(t, 0.06, false, pan)
      break
  }
}

export function arrange(p: Plan) {
  return (s: Synth) => {
    const g = p.score.global
    const feel = g.feel
    const B = p.beat
    const last = p.sections.length - 1
    const climax = p.sections.findIndex((x) => x.choice.climax)
    // “转折段”：高潮前一段的最后一小节把鼓抽掉，让高潮的正拍有地方落。
    const turn = climax > 0 ? p.sections[climax - 1]! : null

    // ---------- 铺底
    for (const [i, sec] of p.sections.entries()) {
      const chord = i === last ? CHORDS[0]! : CHORDS[i % CHORDS.length]!
      const root = i === last ? ROOTS[0]! : ROOTS[i % ROOTS.length]!
      const len = sec.to - sec.from
      if (g.bed === 'ambient') s.pad(sec.from, len + (i === last ? 0 : 0.3), chord, i === last ? 0.16 : 0.11, 1300, 0.5, i === last ? 1.6 : 0.8)
      if (g.bed === 'minimal' || g.bed === 'groove') {
        for (let b = 0; b < sec.bars; b++) s.bass(sec.from + b * p.bar, Math.min(p.bar, len) * 0.9, root, g.bed === 'groove' ? 0.2 : 0.16)
      }
      if (g.bed === 'groove') {
        const dropFrom = turn && sec === turn ? sec.to - p.bar : Infinity
        const end = i === last ? sec.from + p.bar : sec.to
        for (let t = sec.from; t < end - 1e-6; t += B) {
          if (t >= dropFrom - 1e-6) {
            s.hat(t + B / 2, 0.04, false, 0.2)
            continue
          }
          const k = Math.round((t - sec.from) / B)
          s.kick(t + 0.01, k % 4 === 0 ? 0.75 : 0.55)
          s.hat(t + B / 2, 0.06, false, k % 2 ? 0.25 : -0.2)
          if ((feel === 'bouncy' || feel === 'snappy') && k % 2 === 1) s.clap(t, 0.22)
        }
      }
    }

    // ---------- 事件
    for (const e of p.events) {
      const sec = p.sections.find((x) => e.t >= x.from - 1e-6 && e.t < x.to) ?? p.sections[last]!
      const chord = CHORDS[sec.index % CHORDS.length]!
      switch (e.kind) {
        case 'enter':
          if (e.role === 'hero' || e.role === 'hero2') leadHit(s, feel, e.t, e.pan, chord)
          else if (e.role === 'group') groupNote(s, feel, e.t, e.n, e.pan)
          else s.sparkle(e.t, 88, 0.08, e.pan)
          break
        case 'exit':
          s.tick(e.t, 0.03, e.pan)
          break
        case 'hit':
          if (e.accent === 'impact') {
            s.impact(e.t, 0.85, 1)
            s.subDrop(e.t, 0.3)
          } else if (e.accent === 'overshoot') {
            s.bell(e.t, 84, 0.2, 0, 1.4, 1)
            s.pluck(e.t, 72, 0.14)
          }
          else if (e.accent === 'windup') {
            s.riser(e.t - 0.75 * B, e.t, 0.1, 300, 3000)
            s.ping(e.t, 81, 0.12)
          } else {
            s.bell(e.t, 79, 0.22, 0, 2.2, 1)
            s.ping(e.t, 91, 0.06)
          }
          break
        case 'transition': {
          const T = e.t
          switch (e.transition) {
            case 'cut':
              s.kick(T, 0.5)
              s.hat(T, 0.08, true, 0)
              break
            case 'relay':
              s.whoosh(e.t0, T - e.t0 + B * 0.5, 0.12, -0.2, 0.2, 300, 1600)
              break
            case 'push':
              s.whoosh(e.t0, T - e.t0, 0.32, 0, 0, 260, 4200)
              s.subDrop(T, 0.35)
              break
            case 'collapse':
              s.riser(e.t0, T, 0.12, 500, 4000)
              s.ping(T, 81, 0.14)
              break
            case 'whip':
              s.whoosh(e.t0, T - e.t0 + 0.08, 0.36, 0.7, -0.7, 420, 3000)
              break
            case 'wipe':
              s.whoosh(e.t0, B, 0.34, -0.7, 0.7, 380, 2600)
              break
            case 'flip':
              s.whoosh(e.t0, T - e.t0, 0.2, -0.6, 0.6, 300, 2200)
              s.thock(T, 0.25)
              break
            case 'dissolve':
              s.revCymbal(T - B, T, 0.08)
              break
          }
          break
        }
        case 'end': {
          s.bell(e.t, 81, 0.14, 0, 2.6, 1)
          s.pad(e.t, p.duration - e.t, [45, ...CHORDS[0]!, 72], 0.12, 1500, 0.05, 1.4)
          if (g.bed === 'groove') s.kick(e.t, 0.8)
          break
        }
      }
    }
  }
}

export const scoreAudio = (p: Plan) => synthSource(arrange(p), { seed: p.score.seed, name: `grammar-${p.score.seed}`, mixdown: { delayTime: p.beat * 0.75 } })
