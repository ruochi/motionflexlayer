import { describe, expect, it } from 'vitest'
import { FEEL_ENTRANCE, FEEL_TRANSITION, GLOBAL_AXES, valuesOf } from '../examples/grammar/axes.js'
import { actorState, lint, plan } from '../examples/grammar/plan.js'
import { generate, parseLock, sampleScore } from '../examples/grammar/sample.js'

const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1)

describe('动效语法：抽样', () => {
  it('同一个种子永远同一份配方', () => {
    for (const s of [1, 7, 42, 199]) expect(JSON.stringify(generate(s))).toBe(JSON.stringify(generate(s)))
  })

  it('200 个种子都能抽出通过检查的配方', () => {
    for (const seed of SEEDS) {
      const s = generate(seed)
      expect(lint(plan(s)), `种子 ${seed}`).toEqual([])
    }
  })

  it('配方遵守兼容表和转场规则', () => {
    for (const seed of SEEDS) {
      const s = generate(seed)
      const g = s.global
      s.sections.forEach((x, i) => {
        if (!(x.kind === 'end' && g.ending === 'stamp')) expect(FEEL_ENTRANCE[g.feel]).toContain(x.entrance)
        if (i > 0) expect(x.entrance, `种子 ${seed} 第 ${i + 1} 段入场和上一段相同`).not.toBe(s.sections[i - 1]!.entrance)
        if (x.climax) expect(x.accent).not.toBe('none')
      })
      expect(s.sections.filter((x) => x.accent === 'impact').length).toBeLessThanOrEqual(2)
      s.transitions.forEach((t, i) => {
        expect(FEEL_TRANSITION[g.feel]).toContain(t)
        if (i > 0) expect(t, `种子 ${seed} 相邻转场相同`).not.toBe(s.transitions[i - 1])
      })
      expect(s.transitions.filter((t) => t === 'dissolve').length).toBeLessThanOrEqual(1)
      expect(s.transitions.some((t) => t === 'relay' || t === 'push' || t === 'collapse'), `种子 ${seed} 没有连续性转场`).toBe(true)
      if (g.camera === 'locked') expect(s.transitions).not.toContain('push')
    }
  })

  it('锁住一根轴，没被兼容表牵连的轴不变', () => {
    let kept = 0
    let total = 0
    for (const seed of SEEDS.slice(0, 60)) {
      const base = sampleScore(seed, 0)
      const locked = sampleScore(seed, 0, { layout: base.global.layout === 'ring' ? 'center' : 'ring' })
      for (const k of ['feel', 'tempo', 'camera', 'arc', 'ending', 'bed', 'shape'] as const) {
        total++
        if (locked.global[k] === base.global[k]) kept++
      }
    }
    expect(kept).toBe(total)
  })

  it('每根全片轴的每个取值都能锁定', () => {
    for (const axis of GLOBAL_AXES) for (const v of valuesOf(axis)) expect(() => generate(3, { lock: { [axis]: v } })).not.toThrow()
  })

  it('解析锁定串，拒绝不存在的轴和取值', () => {
    expect(parseLock('feel=heavy, tempo=100')).toEqual({ feel: 'heavy', tempo: 100 })
    expect(() => parseLock('color=red')).toThrow()
    expect(() => parseLock('feel=wobbly')).toThrow()
    expect(() => generate(1, { lock: { feel: 'floaty', tempo: 128 } })).toThrow()
  })
})

describe('动效语法：推导', () => {
  it('段落在小节线上，时长在 6–15 秒', () => {
    for (const seed of SEEDS) {
      const p = plan(generate(seed))
      expect(p.duration).toBeGreaterThanOrEqual(6)
      expect(p.duration).toBeLessThanOrEqual(15)
      for (const s of p.sections) expect(Math.abs(s.from / p.bar - Math.round(s.from / p.bar))).toBeLessThan(1e-6)
    }
  })

  it('最后一帧所有收尾角色都停在落点上', () => {
    for (const seed of SEEDS.slice(0, 50)) {
      const p = plan(generate(seed))
      const last = p.sections[p.sections.length - 1]!
      const t = p.duration - 1 / 30
      for (const l of p.lives.filter((x) => x.section === last.index)) {
        const v = actorState(p, l, t)
        expect(v, `种子 ${seed} ${l.id}`).not.toBeNull()
        expect(Math.abs(v!.cx - l.home.cx)).toBeLessThan(30)
        expect(Math.abs(v!.cy - l.home.cy)).toBeLessThan(30)
      }
    }
  })

  it('帧函数是纯的：同一个 t 同一个结果', () => {
    const p = plan(generate(11))
    for (const t of [0.3, 2.1, 5.55, p.duration - 0.1]) {
      const a = p.lives.map((l) => actorState(p, l, t))
      const b = p.lives.map((l) => actorState(p, l, t))
      expect(JSON.stringify(a)).toBe(JSON.stringify(b))
    }
  })
})
