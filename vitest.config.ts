import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// 示例里写 `from 'motionflexlayer'`（tsconfig 的 paths 指到 src）。测试要导入示例时，vitest 也得这样解析。
export default defineConfig({
  resolve: {
    alias: [{ find: /^motionflexlayer$/, replacement: fileURLToPath(new URL('./src/index.ts', import.meta.url)) }],
  },
})
