/**
 * 一支样片的“配方”：只记选择，不记数字。
 *
 * 同一份配方永远推出同一支片子（plan.ts 负责推导）。配方可以存成 JSON、手改、再渲染，
 * 也可以只锁几根轴，其余交给 generate() 抽。
 */
import type { Accent, Arc, Bed, Camera, Choreo, Density, Ending, Entrance, Exit, Feel, Layout, Sustain, Tempo, Transition } from './axes.js'

/** 组里每个成员的形状。全片统一，让对比只落在动效上。 */
export type GroupShape = 'square' | 'dot'

export type Global = {
  tempo: Tempo
  density: Density
  feel: Feel
  camera: Camera
  layout: Layout
  arc: Arc
  ending: Ending
  bed: Bed
  shape: GroupShape
}

/**
 * 角色。样片里它们只是矩形和圆，换成真内容时：
 * - hero  主体：标题、产品图、主卡片
 * - hero2 对比里的另一方：B 方案、竞品、“之后”
 * - group 一组同类：要点、图标、数据、功能列表
 * - accent 强调点：光标、徽章、价格、红点、一个词
 */
export type Role = 'hero' | 'hero2' | 'group' | 'accent'

/** 段落在结构弧里的职责。决定谁上场、站在哪、段内有没有特殊动作。 */
export type SectionKind =
  | 'intro'
  | 'add'
  | 'peak'
  | 'list'
  | 'a'
  | 'b'
  | 'merge'
  | 'setup'
  | 'trigger'
  | 'effect'
  | 'scatter'
  | 'gather'
  | 'bloom'
  | 'end'

export type SectionChoice = {
  kind: SectionKind
  /** 谁在这一段上场。 */
  cast: Role[]
  /** 结构弧给的最少小节数。实际小节数由 plan 按动作需要往上补。 */
  bars: number
  /** 这一段的高潮：强调必须不是“无”。 */
  climax: boolean
  entrance: Entrance
  /** 段里没有组时为 null。 */
  choreo: Choreo | null
  sustain: Sustain
  exit: Exit
  accent: Accent
}

export type Score = {
  seed: number
  /** 第几次抽样才通过检查。0 表示第一次就过。 */
  attempt: number
  global: Global
  sections: SectionChoice[]
  /** transitions[i] 是第 i 段和第 i+1 段之间的转场。 */
  transitions: Transition[]
}

export const SECTION_ZH: Record<SectionKind, string> = {
  intro: '起',
  add: '加',
  peak: '顶',
  list: '列',
  a: 'A',
  b: 'B',
  merge: '合',
  setup: '因',
  trigger: '撞',
  effect: '果',
  scatter: '散',
  gather: '聚',
  bloom: '开',
  end: '收',
}

export const ROLE_ZH: Record<Role, string> = {
  hero: '主体',
  hero2: '对方',
  group: '组',
  accent: '强调点',
}

/** 给 CLI、文档用的一行摘要。 */
export function describe(s: Score): string {
  const g = s.global
  return `#${s.seed} ${g.tempo}bpm ${g.feel} ${g.camera} ${g.layout} ${g.arc}→${g.ending} ${g.bed} | ${s.sections
    .map((x, i) => `${x.kind}[${x.entrance}${x.choreo ? '/' + x.choreo : ''}${x.accent !== 'none' ? '!' + x.accent : ''}]${s.transitions[i] ? ' ' + s.transitions[i] + ' ' : ''}`)
    .join('')}`
}
