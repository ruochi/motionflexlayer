/**
 * 动效语法的主轴。每根轴是一组互斥的选项，每个选项带中文名和一句“它是什么”。
 *
 * 轴分两层：
 * - 全片层：一支片子只抽一次，管统一（节拍、手感、镜头、构图、结构、收尾、铺底）；
 * - 段落层：每段抽一次（入场、编排、停留、退场、强调），段与段之间抽转场。
 *
 * 兼容表写在这里，抽样时先按表过滤，再按权重抽。表里没有的组合就不会出现。
 */

export type Opt<K extends string> = {
  id: K
  /** 中文名，配方卡和文档用。 */
  zh: string
  /** 一句话：它是什么，什么时候用。 */
  hint: string
  /** 抽样权重，默认 1。 */
  w?: number
}

const opts = <K extends string>(list: Opt<K>[]) => list

// ---------------------------------------------------------------- 全片层

export const TEMPO = [90, 100, 110, 120, 128] as const
export type Tempo = (typeof TEMPO)[number]

export type Density = 'sparse' | 'medium' | 'dense'
export const DENSITY = opts<Density>([
  { id: 'sparse', zh: '稀', hint: '一拍最多一件事，组里 3 个' },
  { id: 'medium', zh: '中', hint: '一拍一件事，组里 4 个' },
  { id: 'dense', zh: '密', hint: '半拍一件事，组里 5–6 个' },
])

export type Feel = 'crisp' | 'bouncy' | 'heavy' | 'floaty' | 'stepped' | 'snappy'
export const FEEL = opts<Feel>([
  { id: 'crisp', zh: '干脆', hint: '快进快停，不过冲。outExpo' },
  { id: 'bouncy', zh: '弹', hint: '弹簧过冲再回来，轻松、活泼' },
  { id: 'heavy', zh: '重', hint: '慢起、稳落，落地压一下，不弹', w: 1.4 },
  { id: 'floaty', zh: '飘', hint: '长缓入缓出，像在水里，安静', w: 1.8 },
  { id: 'stepped', zh: '顿', hint: '一格一格跳，定格动画的手感' },
  { id: 'snappy', zh: '砸', hint: '极短冲上去，落地带冲击' },
])

export type Camera = 'locked' | 'drift' | 'follow' | 'punch' | 'handheld'
export const CAMERA = opts<Camera>([
  { id: 'locked', zh: '锁定', hint: '机位不动，动作全靠物件' },
  { id: 'drift', zh: '慢推', hint: '全片缓慢推近，一直在呼吸' },
  { id: 'follow', zh: '跟随', hint: '镜头追着每段的重心平移' },
  { id: 'punch', zh: '顶', hint: '每次落地、命中，镜头往前顶一下' },
  { id: 'handheld', zh: '手持', hint: '轻微不规则晃动，纪实感' },
])

export type Layout = 'center' | 'left' | 'thirds' | 'diagonal' | 'ring'
export const LAYOUT = opts<Layout>([
  { id: 'center', zh: '中轴', hint: '主体居中，组在下方一排' },
  { id: 'left', zh: '左轴', hint: '一切贴着左边一条竖线，右边故意留空' },
  { id: 'thirds', zh: '三分', hint: '主体在左三分，组在右三分排成格子' },
  { id: 'diagonal', zh: '对角', hint: '组沿对角线排开，主体落在右下' },
  { id: 'ring', zh: '环绕', hint: '组围成一圈，主体在圆心' },
])

export type Arc = 'build' | 'list' | 'contrast' | 'cause' | 'gather'
export const ARC = opts<Arc>([
  { id: 'build', zh: '递进', hint: '一个东西进来，再加，再加，到顶', w: 1.5 },
  { id: 'list', zh: '列举', hint: '一拍一项，把几样东西数出来', w: 0.8 },
  { id: 'contrast', zh: '对比', hint: '先 A，再 B，最后放在一起' },
  { id: 'cause', zh: '因果', hint: '一个小东西撞上去，引起大变化', w: 1.4 },
  { id: 'gather', zh: '聚散', hint: '散着的东西聚成一个，再从它长出结论' },
])

export type Ending = 'settle' | 'pullback' | 'stamp'
export const ENDING = opts<Ending>([
  { id: 'settle', zh: '落定', hint: '收成一组，停稳' },
  { id: 'pullback', zh: '拉远', hint: '镜头从近处拉回全景，所有东西一起出现' },
  { id: 'stamp', zh: '盖章', hint: '正拍上一下砸进来，然后不动' },
])

export type Bed = 'minimal' | 'groove' | 'ambient'
export const BED = opts<Bed>([
  { id: 'minimal', zh: '极简', hint: '没有鼓组，只有音效和低音' },
  { id: 'groove', zh: '律动', hint: '底鼓踩拍、低音走小节' },
  { id: 'ambient', zh: '氛围', hint: '和弦铺底，没有鼓' },
])

// ---------------------------------------------------------------- 段落层

export type Entrance = 'pop' | 'slide' | 'drop' | 'grow' | 'wipe' | 'draw' | 'split' | 'bloom' | 'flip' | 'cut' | 'fade'
export const ENTRANCE = opts<Entrance>([
  { id: 'pop', zh: '弹出', hint: '从 0 放大到位' },
  { id: 'slide', zh: '滑入', hint: '从一侧滑到位' },
  { id: 'drop', zh: '落下', hint: '从上方落下' },
  { id: 'grow', zh: '长出', hint: '从一条边伸展出来' },
  { id: 'wipe', zh: '擦出', hint: '遮罩扫过，露出来' },
  { id: 'draw', zh: '描线', hint: '先描出轮廓，再填满' },
  { id: 'split', zh: '合拢', hint: '两半从两边合上' },
  { id: 'bloom', zh: '绽开', hint: '从一点圆形扩开' },
  { id: 'flip', zh: '翻转', hint: '像卡片一样翻过来' },
  { id: 'cut', zh: '硬切', hint: '在拍上直接出现' },
  { id: 'fade', zh: '淡入', hint: '只改透明度。只在溶解转场后出现', w: 0 },
])

export type Choreo = 'together' | 'sequence' | 'center' | 'random' | 'wave' | 'echo'
export const CHOREO = opts<Choreo>([
  { id: 'together', zh: '同时', hint: '一组一起动' },
  { id: 'sequence', zh: '顺序', hint: '从头到尾一个接一个' },
  { id: 'center', zh: '中心外扩', hint: '从中间往两边' },
  { id: 'random', zh: '随机', hint: '打乱顺序，但间隔仍均匀' },
  { id: 'wave', zh: '波浪', hint: '顺序进入，带一点起伏' },
  { id: 'echo', zh: '残影', hint: '每个后面拖着两层淡影' },
])

export type Sustain = 'still' | 'breathe' | 'pulse' | 'drift' | 'orbit'
export const SUSTAIN = opts<Sustain>([
  { id: 'still', zh: '静止', hint: '到位就停住' },
  { id: 'breathe', zh: '呼吸', hint: '很慢地放大缩小' },
  { id: 'pulse', zh: '踩拍', hint: '每拍跳一下' },
  { id: 'drift', zh: '漂移', hint: '缓慢平移' },
  { id: 'orbit', zh: '公转', hint: '绕自己的位置画小圈' },
])

export type Exit = 'reverse' | 'carry' | 'collapse' | 'wipe' | 'cut'
export const EXIT = opts<Exit>([
  { id: 'reverse', zh: '倒放', hint: '把入场倒着放一遍，更快' },
  { id: 'carry', zh: '带走', hint: '顺着来时的方向继续走，出画前消失' },
  { id: 'collapse', zh: '收起', hint: '缩成一点' },
  { id: 'wipe', zh: '擦掉', hint: '遮罩扫过，藏起来' },
  { id: 'cut', zh: '硬切', hint: '段界上直接消失' },
])

export type Accent = 'none' | 'impact' | 'overshoot' | 'windup' | 'ring'
export const ACCENT = opts<Accent>([
  { id: 'none', zh: '无', hint: '这一段不强调', w: 2 },
  { id: 'impact', zh: '冲击', hint: '命中时震屏、闪一下、镜头顶一下' },
  { id: 'overshoot', zh: '过冲', hint: '命中时主体再胀一下' },
  { id: 'windup', zh: '蓄势', hint: '命中前先往回收，再弹开' },
  { id: 'ring', zh: '波纹', hint: '命中时从主体扩出一圈' },
])

export type Transition = 'cut' | 'relay' | 'push' | 'collapse' | 'whip' | 'wipe' | 'flip' | 'dissolve'
export const TRANSITION = opts<Transition>([
  { id: 'cut', zh: '踩拍硬切', hint: '段界正拍上直接换' },
  { id: 'relay', zh: '接力', hint: '上一段的物件留下来，变成下一段的一部分' },
  { id: 'push', zh: '推穿', hint: '镜头冲进主体，它的颜色铺满画面成为新底色' },
  { id: 'collapse', zh: '收点绽开', hint: '全部收进一点，下一段从这一点长出来', w: 0.35 },
  { id: 'whip', zh: '横甩', hint: '整段甩出画，下一段从另一侧进' },
  { id: 'wipe', zh: '色带扫过', hint: '一条色带扫过，背后换了内容' },
  { id: 'flip', zh: '明暗翻转', hint: '色带扫过后留下来，明暗对调' },
  { id: 'dissolve', zh: '溶解', hint: '交叉淡化。最平庸，全片最多一次', w: 0.4 },
])

// ---------------------------------------------------------------- 兼容表

/** 每种手感允许的入场。 */
export const FEEL_ENTRANCE: Record<Feel, Entrance[]> = {
  crisp: ['pop', 'slide', 'drop', 'grow', 'wipe', 'draw', 'split', 'bloom', 'flip', 'cut'],
  bouncy: ['pop', 'slide', 'drop', 'grow', 'split', 'bloom', 'flip'],
  heavy: ['slide', 'drop', 'grow', 'wipe', 'split', 'bloom', 'cut'],
  floaty: ['slide', 'grow', 'wipe', 'draw', 'bloom'],
  stepped: ['pop', 'slide', 'drop', 'grow', 'draw', 'flip', 'cut', 'wipe'],
  snappy: ['pop', 'slide', 'drop', 'split', 'cut', 'flip', 'wipe'],
}

export const FEEL_CAMERA: Record<Feel, Camera[]> = {
  crisp: ['locked', 'drift', 'follow', 'punch', 'handheld'],
  bouncy: ['locked', 'drift', 'follow', 'punch', 'handheld'],
  heavy: ['locked', 'drift', 'follow', 'punch'],
  floaty: ['locked', 'drift', 'follow'],
  stepped: ['locked', 'follow', 'punch'],
  snappy: ['locked', 'follow', 'punch', 'handheld'],
}

export const FEEL_TEMPO: Record<Feel, Tempo[]> = {
  crisp: [100, 110, 120, 128],
  bouncy: [100, 110, 120, 128],
  heavy: [90, 100, 110],
  floaty: [90, 100, 110],
  stepped: [90, 100, 110, 120],
  snappy: [110, 120, 128],
}

export const FEEL_DENSITY: Record<Feel, Density[]> = {
  crisp: ['sparse', 'medium', 'dense'],
  bouncy: ['sparse', 'medium', 'dense'],
  heavy: ['sparse', 'medium'],
  floaty: ['sparse', 'medium'],
  stepped: ['sparse', 'medium', 'dense'],
  snappy: ['medium', 'dense'],
}

export const FEEL_SUSTAIN: Record<Feel, Sustain[]> = {
  crisp: ['still', 'breathe', 'pulse', 'drift', 'orbit'],
  bouncy: ['still', 'breathe', 'pulse', 'orbit'],
  heavy: ['still', 'breathe', 'pulse'],
  floaty: ['still', 'breathe', 'drift', 'orbit'],
  stepped: ['still', 'pulse'],
  snappy: ['still', 'pulse'],
}

export const FEEL_ACCENT: Record<Feel, Accent[]> = {
  crisp: ['none', 'impact', 'overshoot', 'windup', 'ring'],
  bouncy: ['none', 'overshoot', 'windup', 'ring'],
  heavy: ['none', 'impact', 'windup'],
  floaty: ['none', 'ring'],
  stepped: ['none', 'impact', 'overshoot'],
  snappy: ['none', 'impact', 'overshoot', 'windup'],
}

export const FEEL_TRANSITION: Record<Feel, Transition[]> = {
  crisp: ['cut', 'relay', 'push', 'collapse', 'whip', 'wipe', 'flip', 'dissolve'],
  bouncy: ['cut', 'relay', 'push', 'collapse', 'whip', 'wipe', 'flip'],
  heavy: ['cut', 'relay', 'push', 'collapse', 'wipe', 'flip', 'dissolve'],
  floaty: ['relay', 'collapse', 'wipe', 'flip', 'dissolve'],
  stepped: ['cut', 'relay', 'collapse', 'whip', 'wipe', 'flip'],
  snappy: ['cut', 'relay', 'push', 'collapse', 'whip', 'wipe', 'flip'],
}

export const FEEL_BED: Record<Feel, Bed[]> = {
  crisp: ['minimal', 'groove', 'ambient'],
  bouncy: ['minimal', 'groove'],
  heavy: ['groove', 'ambient'],
  floaty: ['minimal', 'ambient'],
  stepped: ['minimal', 'groove'],
  snappy: ['minimal', 'groove'],
}

/** 镜头锁定时不推穿：一支不动的镜头突然冲进去，立场就乱了。 */
export const CAMERA_TRANSITION_BAN: Partial<Record<Camera, Transition[]>> = {
  locked: ['push'],
}

/** 组的编排受结构弧约束：列举要一拍一项，聚散要从中间或随机。 */
export const ARC_CHOREO: Partial<Record<Arc, Choreo[]>> = {
  list: ['sequence', 'wave', 'center'],
  gather: ['center', 'random', 'together'],
}

export const AXIS_ZH = {
  tempo: '节拍',
  density: '密度',
  feel: '手感',
  camera: '镜头',
  layout: '构图',
  arc: '结构',
  ending: '收尾',
  bed: '铺底',
  entrance: '入场',
  choreo: '编排',
  sustain: '停留',
  exit: '退场',
  accent: '强调',
  transition: '转场',
} as const

export type AxisName = keyof typeof AXIS_ZH

/** 全片层里可以锁定、可以做单轴对照的轴。 */
export const GLOBAL_AXES = ['tempo', 'density', 'feel', 'camera', 'layout', 'arc', 'ending', 'bed'] as const
export type GlobalAxis = (typeof GLOBAL_AXES)[number]

const TABLE = {
  density: DENSITY,
  feel: FEEL,
  camera: CAMERA,
  layout: LAYOUT,
  arc: ARC,
  ending: ENDING,
  bed: BED,
  entrance: ENTRANCE,
  choreo: CHOREO,
  sustain: SUSTAIN,
  exit: EXIT,
  accent: ACCENT,
  transition: TRANSITION,
} as const

/** 选项的中文名。节拍直接写 BPM。 */
export function zh(axis: AxisName, id: string | number | null | undefined): string {
  if (id == null) return '—'
  if (axis === 'tempo') return `${id} BPM`
  const list = TABLE[axis as Exclude<AxisName, 'tempo'>] as readonly Opt<string>[]
  return list.find((o) => o.id === id)?.zh ?? String(id)
}

/** 一根全片轴的全部取值，单轴对照用。 */
export function valuesOf(axis: GlobalAxis): readonly (string | number)[] {
  if (axis === 'tempo') return TEMPO
  return (TABLE[axis] as readonly Opt<string>[]).map((o) => o.id)
}
