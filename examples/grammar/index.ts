/**
 * 动效语法样片。一个种子一支：只有矩形和圆，配上镜头和声音。
 * 左上是舞台，右边是这支抽到的配方，下面是段落时间条。
 *
 *   GRAMMAR_SEED=7 npm run mfl -- stills examples/grammar/index.ts --cues
 *   GRAMMAR_SEED=7 npm run mfl -- render examples/grammar/index.ts
 *   GRAMMAR_SEED=7 GRAMMAR_LOCK=feel=heavy,camera=locked npm run mfl -- render examples/grammar/index.ts
 *   GRAMMAR_SCORE=out/grammar/my.json npm run mfl -- render examples/grammar/index.ts   # 手改过的配方
 *   GRAMMAR_HUD=0 ...                                                                  # 不要配方卡，整屏舞台
 *
 * 渲染是多进程的，worker 会重新加载这个文件，所以参数只走环境变量。
 */
import { readFileSync } from 'node:fs'
import { defineComposition, h } from 'motionflexlayer'
import { FRAME_BG, hud } from './hud.js'
import { H, W } from './layout.js'
import { plan, type Plan } from './plan.js'
import { viewport } from './render.js'
import { generate, parseLock } from './sample.js'
import type { Score } from './score.js'
import { scoreAudio } from './sound.js'

const env = process.env
const seed = Number(env.GRAMMAR_SEED ?? 1)
const score: Score = env.GRAMMAR_SCORE ? JSON.parse(readFileSync(env.GRAMMAR_SCORE, 'utf8')) : generate(seed, { lock: parseLock(env.GRAMMAR_LOCK) })
const withHud = env.GRAMMAR_HUD !== '0'
const P: Plan = plan(score)

/** 舞台在成片上的位置和大小。有配方卡时缩到 3/4 放左上。 */
const VIEW = withHud ? { x: 40, y: 40, w: 1440, h: 810 } : { x: 0, y: 0, w: W, h: H }

export const grammarPlan = P

export default defineComposition({
  id: env.GRAMMAR_ID ?? `grammar-${score.seed}${withHud ? '' : '-clean'}`,
  width: W,
  height: H,
  fps: 30,
  duration: P.duration,
  background: FRAME_BG,
  timeline: P.tl,
  render: (f) => [
    withHud ? h('rect', { x: VIEW.x - 3, y: VIEW.y - 3, width: VIEW.w + 6, height: VIEW.h + 6, rx: 4, fill: '#34343A' }) : null,
    viewport(P, f.t, VIEW.x, VIEW.y, VIEW.w, VIEW.h),
    withHud ? h('layer', { width: W, height: H }, ...hud(P, f.t)) : null,
  ],
  audio: {
    clips: [{ src: scoreAudio(P), at: 0, gain: -1, fadeOut: 0.4, bus: 'music' }],
    master: { lufs: -16, ceiling: -1, fadeOut: 0.3 },
  },
})
