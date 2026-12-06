import { expect, it } from 'vitest'
// @ts-expect-error type error without @types/node package
import { readdirSync } from 'node:fs'
// @ts-expect-error type error without @types/node package
import { fileURLToPath } from 'node:url'
import mainSource from '../../src/main.ts?raw'

it('main.ts 从各窗口目录导入入口', () => {
  for (const specifier of [
    "import PetWindow from './windows/pet/PetWindow.vue'",
    "import CardWindow from './windows/card/CardWindow.vue'",
    "import PanelWindow from './windows/panel/PanelWindow.vue'",
    "import SettingsWindow from './windows/settings/SettingsWindow.vue'",
  ]) {
    expect(mainSource).toContain(specifier)
  }
})

it('src 下不再保留 colocated 测试', () => {
  const srcDir = fileURLToPath(new URL('../../src', import.meta.url))
  const tests = (readdirSync(srcDir, { recursive: true }) as string[]).filter((path) =>
    path.endsWith('.test.ts')
  )
  expect(tests).toEqual([])
})
