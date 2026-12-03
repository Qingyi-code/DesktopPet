# 宠物动画实施计划（M2）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 宠物从一张静态 `idle.svg` 变成一个由 `pet-state.json` 驱动的状态机：点击、拖拽、空闲轮换各有动作，素材缺失时用占位动画顶上，绝不白屏。

**Architecture:** 状态机与播放器都是纯逻辑（`src/pet/*.ts`，只吃参数、不碰 DOM），DOM 只在 `PetWindow.vue` 里改一个常驻 `<img>` 的 `src`。素材用 `import.meta.glob` 在构建期静态收集，因此不需要任何 Rust 侧目录扫描；缺素材由 `createPlaceholderClip` 补位。

**Tech Stack:** Vue 3、TypeScript、Vitest（`vi.useFakeTimers`）、Vite `import.meta.glob`、GIF。

**Spec:** `docs/superpowers/specs/2026-12-03-desktop-pet-design.md` §8.2（宠物状态机）

**取代关系：** `2026-12-03-pet-shell.md` 的 Task 4/5 已给出同样的接口，但 `PetApp.vue` 与 `readDir` 素材发现已与现状不符（现在是 `src/windows/PetWindow.vue`，且不需要读目录），以本计划为准。

## Global Constraints

- 状态定义放 `src/assets/pet/pet-state.json`，随本体打包，不开放用户替换；主题只管颜色，与动画无关。
- 状态必须显式给 `priority`（0–3）与 `interruptible`（缺省 `true`）；`loop: false` 必须给 `durationMs`。
- 迁移规则：新优先级 > 当前 → 立即切；相等 → 仅当前 `interruptible` 时切；更低 → 丢弃，不排队。
- 未知状态 / 缺失 clip → 回落 `idle` 并记 warning，不抛异常、不崩溃。
- GIF 无法通知播放结束，**只有** `durationMs` 计时器能结束一个非循环状态。
- 素材缺失时宠物位置必须仍有循环动画（呼吸占位块），控制台一条 info。
- 中文文案与注释；测试先行。

## Review Focus

1. `loop: false` 但漏写 `durationMs` → 按循环处理并 warning，不能永远卡在最后一帧。
2. 拖拽中（`drag` 优先级 3、不可打断）来了 `click` → 丢弃，不打断拖拽、不叠加播放。
3. `clips/` 目录一个文件都没有 → 占位呼吸块持续循环，应用照常可用。
4. 连点十多下 → 每次点击不叠加定时器，`click` 播完只回一次 `idle`。
5. 空闲轮换与拖拽同时发生 → 只保留一个 `idleRotate` 定时器，拖拽结束后重新计时而不是叠加。

---

### Task 1: 状态机配置与解析

**Files:**
- Create: `src/pet/state-machine.ts`、`src/pet/state-machine.test.ts`
- Create: `src/assets/pet/pet-state.json`

**Interfaces:**
- Produces:
  - `interface PetStateDef { clip: string; loop: boolean; priority: number; interruptible: boolean; next?: string; durationMs?: number }`
  - `interface PetStateConfig { initial: string; states: Record<string, PetStateDef>; rules: Array<{ from: string; trigger: string; to: string }>; idleRotate?: { everyMs: [number, number]; sequence: string[] } }`
  - `const FALLBACK_CONFIG: PetStateConfig` —— 单个 `idle`（`priority: 0`、`loop: true`）
  - `parseStateConfig(raw: unknown): { config: PetStateConfig; warnings: string[] }`
  - `canTransition(current: PetStateDef, next: PetStateDef): boolean`
  - `resolveTrigger(config: PetStateConfig, currentId: string, trigger: string): string | null`

- [ ] **Step 1: 写失败的测试**

```ts
it('loop:false 缺 durationMs 时按循环处理并 warning', () => {
  const { config, warnings } = parseStateConfig({
    initial: 'idle',
    states: { idle: { clip: 'idle', loop: true, priority: 0, interruptible: true }, click: { clip: 'click', loop: false, priority: 2, interruptible: false } },
    rules: [],
  })
  expect(config.states.click.loop).toBe(true)
  expect(warnings.some((w) => w.includes('click'))).toBe(true)
})

it('优先级相等时只有当前可打断才切', () => {
  const busy = { clip: 'a', loop: true, priority: 2, interruptible: false }
  const same = { clip: 'b', loop: true, priority: 2, interruptible: true }
  expect(canTransition(busy, same)).toBe(false)
  expect(canTransition({ ...busy, interruptible: true }, same)).toBe(true)
  expect(canTransition(same, busy)).toBe(false)   // 同优先级但当前可打断
  expect(canTransition(busy, { ...same, priority: 3 })).toBe(true)
  expect(canTransition({ ...busy, priority: 3 }, same)).toBe(false) // 更低一律丢弃
})

it('initial 指向不存在的状态时用第一个状态', () => {
  const { config, warnings } = parseStateConfig({ ...good, initial: 'nope' })
  expect(config.initial).toBe('idle')
  expect(warnings.length).toBe(1)
})

it('结构损坏整体回落 FALLBACK_CONFIG', () => {
  expect(parseStateConfig('{{{').config).toEqual(FALLBACK_CONFIG)
  expect(parseStateConfig({ initial: 'idle', states: {} }).config).toEqual(FALLBACK_CONFIG)
})

it('resolveTrigger 找不到规则返回 null', () => {
  expect(resolveTrigger(good, 'idle', 'click')).toBe('click')
  expect(resolveTrigger(good, 'idle', 'nope')).toBeNull()
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm vitest run src/pet/state-machine.test.ts`
Expected: FAIL，模块不存在

- [ ] **Step 3: 实现**

`canTransition` 严格按规格三条；`parseStateConfig` 接受字符串（尝试 `JSON.parse`，失败即整体回落）或对象；逐状态纠正 `priority` 夹到 0–3、`loop:false && !durationMs` → `loop: true` + warning、`next` 指向不存在的状态 → 删除并 warning；`idleRotate` 的 `sequence` 过滤掉不存在的状态。

`pet-state.json` 照规格 §8.2 的五状态示例落盘（`idle` / `idle_b` / `happy` / `drag` / `click`），`rules` 至少含 `click`、`drag_start`、`drag_end`、`panel_open`。

- [ ] **Step 4: 跑测试确认通过**

Run: `pnpm vitest run src/pet/state-machine.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/pet/state-machine.ts src/pet/state-machine.test.ts src/assets/pet/pet-state.json
git commit -m "feat: add pet state machine config parser"
```

---

### Task 2: clip 与播放器

**Files:**
- Create: `src/pet/clip.ts`、`src/pet/clip.test.ts`
- Create: `src/pet/animator.ts`、`src/pet/animator.test.ts`

**Interfaces:**
- Consumes: `PetStateConfig` / `canTransition` / `resolveTrigger`（Task 1）
- Produces:
  - `interface AnimationClip { play(): void; stop(): void; onEnd(cb: () => void): () => void; preload(): Promise<boolean>; readonly durationMs: number | null }`
  - `createGifClip(src: string, durationMs?: number, img?: HTMLImageElement): AnimationClip`
  - `createPlaceholderClip(label: string, host?: HTMLElement): AnimationClip`
  - `resolveClipSource(clipName: string, available: ReadonlyMap<string, string>): { kind: 'gif'; src: string } | { kind: 'placeholder' }`
  - `class PetAnimator { constructor(config: PetStateConfig, clips: Map<string, AnimationClip>, onStateChange: (id: string) => void); start(): void; send(trigger: string): void; request(stateId: string): void; play(stateId: string): void; stop(): void; readonly warnings: number }`
  - `send` 走 `rules` 解析 trigger；`request` 供 `services.pet.play()` 那种"直接点名状态"的入口，先过 `canTransition` 再 `play`；`play` 是无条件的底层动作

- [ ] **Step 1: 写失败的测试**

```ts
it('durationMs 到点只触发一次 onEnd，stop 后不再触发', () => {
  vi.useFakeTimers()
  const clip = createGifClip('/a.gif', 900)
  const onEnd = vi.fn()
  clip.onEnd(onEnd)
  clip.play()
  vi.advanceTimersByTime(900)
  vi.advanceTimersByTime(900)
  expect(onEnd).toHaveBeenCalledTimes(1)

  const b = createGifClip('/b.gif', 900)
  const onEndB = vi.fn()
  b.onEnd(onEndB)
  b.play()
  b.stop()
  vi.advanceTimersByTime(2000)
  expect(onEndB).not.toHaveBeenCalled()
  vi.useRealTimers()
})

it('连点不叠加定时器：一次 play 只留一个计时器', () => {
  vi.useFakeTimers()
  const clip = createGifClip('/a.gif', 900)
  const onEnd = vi.fn()
  clip.onEnd(onEnd)
  clip.play(); clip.play(); clip.play()
  vi.advanceTimersByTime(900)
  expect(onEnd).toHaveBeenCalledTimes(1)
  vi.useRealTimers()
})

it('resolveClipSource 命中返回 gif，未命中返回占位', () => {
  const available = new Map([['idle', 'blob:idle']])
  expect(resolveClipSource('idle', available)).toEqual({ kind: 'gif', src: 'blob:idle' })
  expect(resolveClipSource('drag', available)).toEqual({ kind: 'placeholder' })
})
```

```ts
// 共用夹具：一个 loop 的 idle + 一个不可打断的 drag
const clip = () => createGifClip('/x.gif')
const config = parseStateConfig({
  initial: 'idle',
  states: {
    idle: { clip: 'idle', loop: true, priority: 0, interruptible: true },
    drag: { clip: 'drag', loop: true, priority: 3, interruptible: false },
    happy: { clip: 'happy', loop: false, priority: 2, interruptible: true, durationMs: 500, next: 'idle' },
  },
  rules: [{ from: 'idle', trigger: 'drag_start', to: 'drag' }],
}).config

const clips = () => new Map([
  ['idle', clip()], ['drag', clip()], ['happy', clip()],
])

it('不可打断状态期间的 click 被丢弃', () => {
  const onState = vi.fn()
  const a = new PetAnimator(config, clips(), onState)
  a.start()
  a.send('drag_start')
  a.request('happy')            // 优先级 2 < 3，且 drag 不可打断
  expect(onState).toHaveBeenLastCalledWith('drag')
  expect(onState).not.toHaveBeenCalledWith('happy')
})

it('重复 request 同一状态不重播（drag 不可打断）', () => {
  const onState = vi.fn()
  const a = new PetAnimator(config, clips(), onState)
  a.start()
  a.send('drag_start')
  a.request('drag')             // 同状态同优先级，drag 不可打断 → 丢弃
  expect(onState.mock.calls.filter(([id]) => id === 'drag').length).toBe(1)
})

it('缺失 clip 的状态回落 idle 并计 warning', () => {
  const a = new PetAnimator(config, new Map([['idle', clip()]]), () => {})
  a.start()
  a.play('happy')
  expect(a.warnings).toBe(1)
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm vitest run src/pet/clip.test.ts src/pet/animator.test.ts`
Expected: FAIL，模块不存在

- [ ] **Step 3: 实现**

`createGifClip` 只操作调用方传入的 `img`（换 `src`、`load`/`error` 判定 `preload`，超时 5 秒算失败），不自己建 DOM；`play()` 先清旧计时器再设新计时器，`durationMs` 为 `null` 时不设。`createPlaceholderClip` 画一个 CSS 呼吸块（`--dp-color-primary` 描边 + 标签文字），`play` 挂到 `host`、`stop` 摘掉，`durationMs` 恒为 `null`。

`PetAnimator.play(id)`：不存在 → `warnings++` 后切 `idle`；存在 → `stop()` 旧的、`play()` 新的、`onStateChange(id)`；`loop: false` 时 `onEnd` 里 `play(next ?? config.initial)`，且**只订阅一次**（每次 `play` 先解绑上一次的 `onEnd`）。`request(id)`：状态不存在 → warning 并忽略；`canTransition(当前, 目标)` 为真才 `play(id)`。`send(trigger)`：`resolveTrigger` 拿到目标后交给 `request`。`start()` = `play(config.initial)`。`stop()` 停当前 clip 并解绑。

- [ ] **Step 4: 跑测试确认通过**

Run: `pnpm vitest run src/pet/clip.test.ts src/pet/animator.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/pet/clip.ts src/pet/clip.test.ts src/pet/animator.ts src/pet/animator.test.ts
git commit -m "feat: add gif clip and pet animator"
```

---

### Task 3: 接进宠物窗口

**Files:**
- Modify: `src/windows/PetWindow.vue`
- Create: `src/pet/idle-rotate.ts`、`src/pet/idle-rotate.test.ts`
- Test: `src/pet/idle-rotate.test.ts`

**Interfaces:**
- Consumes: `parseStateConfig` / `PetAnimator` / `createGifClip` / `createPlaceholderClip` / `resolveClipSource`（Task 1、2）、`dp://pet-play` 与 `dp://pet-say`（M5 服务计划 Task 4）
- Produces:
  - `createIdleRotate(opts: { sequence: string[]; everyMs: [number, number]; random?: () => number; setTimeoutFn?; clearTimeoutFn?; onNext: (stateId: string) => void }): { start(): void; stop(): void; reset(): void }`
  - 素材发现：`import.meta.glob('../assets/pet/clips/*.{gif,webp}', { eager: true, query: '?url', import: 'default' })`
  - 触发：`pointerup` 位移 < 4px → `send('click')`；拖拽开始/结束 → `send('drag_start')` / `send('drag_end')`

- [ ] **Step 1: 写失败的测试**

```ts
it('每次只排一个定时器，reset 后重新计时', () => {
  vi.useFakeTimers()
  const nexts: string[] = []
  const rotate = createIdleRotate({ sequence: ['idle', 'idle_b'], everyMs: [8000, 8000], random: () => 0.5, onNext: (s) => nexts.push(s) })
  rotate.start()
  rotate.reset()
  vi.advanceTimersByTime(8000)
  expect(nexts).toEqual(['idle_b'])
  vi.useRealTimers()
})

it('stop 之后不再触发', () => {
  vi.useFakeTimers()
  const nexts: string[] = []
  const rotate = createIdleRotate({ sequence: ['idle', 'idle_b'], everyMs: [1000, 1000], random: () => 0, onNext: (s) => nexts.push(s) })
  rotate.start()
  rotate.stop()
  vi.advanceTimersByTime(5000)
  expect(nexts).toEqual([])
  vi.useRealTimers()
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm vitest run src/pet/idle-rotate.test.ts`
Expected: FAIL，模块不存在

- [ ] **Step 3: 实现轮换器**

按 `everyMs` 区间取随机延迟（`random()` 决定落在区间哪一点），到点 `onNext(sequence[i])` 并 `i = (i + 1) % length`，随后再排下一次；`start` 幂等（重复调用不叠加），`reset` 清掉当前定时器后重新计时，`stop` 清掉并置空。

- [ ] **Step 4: 接线 `PetWindow.vue`**

模板保留现有 `<img class="pet-image" ref="gifEl">`，另加一个 `<div ref="hostEl" class="pet-placeholder-host">`（绝对定位、`pointer-events: none`）。启动时：`available = new Map(Object.entries(glob).map(([path, url]) => [basename(path), url]))`，对 `pet-state.json` 每个状态 `resolveClipSource(state.clip, available)` 造 clip 装入 `Map`，`new PetAnimator(...).start()`。素材缺失时 `card.log` 不可用（插件上下文之外），用 `console.info('[pet] 素材缺失，使用占位')` 只打一次。

`onStateChange` 里：状态为 `drag` 时 `rotate.stop()`，回到其他状态时 `rotate.reset()`（拖拽结束重新计时，不叠加）。`pointerdown/move/up` 用现有拖拽逻辑判断位移。监听 `dp://pet-say` 显示气泡（M5 计划已做），监听 `dp://pet-play` 收到 `{ state }` 调 `animator.request(state)`——插件给的是状态名不是 trigger，`request` 会用 `canTransition` 挡掉不该切的。

`onUnmounted`：`animator.stop()` + `rotate.stop()` + 解绑 `pointer` 与 `listen`。

- [ ] **Step 5: 跑测试确认通过**

Run: `pnpm test && npx vue-tsc --noEmit`
Expected: 全绿

- [ ] **Step 6: 手动确认**

Run: `pnpm tauri dev`
Expected: 无 `clips/` 素材时出现循环呼吸的占位块，点一下标签变化；放一个 `clips/idle.gif` 后重启，宠物播该 GIF 并在 8–15 秒间轮换；拖拽时切到 `drag`（缺素材则占位），松手回 `idle`，控制台只有一条"素材缺失"的 info

- [ ] **Step 7: Commit**

```bash
git add src/windows/PetWindow.vue src/pet/idle-rotate.ts src/pet/idle-rotate.test.ts
git commit -m "feat: drive pet window from state machine with placeholder clips"
```
