<template>
  <div class="theme-pane">
    <p v-if="notice" class="notice">{{ notice }}</p>

    <section class="section">
      <div class="section-head">
        <h3 class="section-title">主题库</h3>
        <span v-if="settings.general.themeDirty" class="dirty">有未保存的修改</span>
      </div>

      <div class="wall">
        <button
          v-for="card in cards"
          :key="card.theme.id"
          type="button"
          class="card"
          :class="{ 'is-active': isActive(card.theme) }"
          :title="card.theme.id"
          @click="pick(card.theme)"
          @contextmenu.prevent="openMenu($event, card.theme)"
        >
          <span class="card-name">
            <span class="card-label">
              {{ card.theme.name }}
              <span v-if="isDirty(card.theme)" class="dot" />
            </span>
            <span v-if="isActive(card.theme)" class="check">✓</span>
          </span>
          <span class="swatches">
            <span
              v-for="(color, index) in card.swatches.light"
              :key="`light-${index}`"
              class="swatch"
              :style="{ background: color || 'transparent' }"
            />
          </span>
          <span class="swatches">
            <span
              v-for="(color, index) in card.swatches.dark"
              :key="`dark-${index}`"
              class="swatch"
              :style="{ background: color || 'transparent' }"
            />
          </span>
        </button>

        <button type="button" class="card card-import" @click="importFile">＋ 导入</button>
      </div>
    </section>

    <section class="section">
      <div class="mode-row">
        <span class="mode-label">明暗</span>
        <label v-for="mode in MODES" :key="mode.id" class="choice">
          <input
            type="radio"
            class="dp-radio"
            name="color-mode"
            :value="mode.id"
            :checked="settings.general.colorMode === mode.id"
            @change="setMode(mode.id)"
          />
          {{ mode.label }}
        </label>
      </div>
    </section>

    <section class="section">
      <div class="section-head">
        <h3 class="section-title">配色</h3>
        <div class="head-actions">
          <button
            type="button"
            class="btn primary"
            :disabled="!settings.general.themeDirty"
            @click="startSave"
          >
            保存
          </button>
          <button type="button" class="btn" @click="resetEverything">整套恢复默认</button>
        </div>
      </div>

      <form v-if="saveOpen" class="save-row" @submit.prevent="confirmSave">
        <input v-model="saveName" class="text-input name-input" placeholder="主题名称" />
        <button type="submit" class="btn primary">确定</button>
        <button type="button" class="btn" @click="saveOpen = false">取消</button>
        <span v-if="saveError" class="error">{{ saveError }}</span>
      </form>

      <div class="scheme-tabs">
        <button
          v-for="scheme in SCHEMES"
          :key="scheme.id"
          type="button"
          class="chip"
          :class="{ 'is-active': editScheme === scheme.id }"
          @click="editScheme = scheme.id"
        >
          {{ scheme.label }}
        </button>
      </div>

      <div class="token-list">
        <div v-for="token in COLOR_TOKENS" :key="token" class="token-row">
          <span class="token-name" :title="token">{{ labelOf(token) }}</span>
          <input
            type="color"
            class="color-input"
            :value="hexOf(colorOf(token))"
            :disabled="!isHex(colorOf(token))"
            @change="commitColor(token, $event)"
          />
          <input
            class="text-input hex-input"
            :value="colorOf(token)"
            spellcheck="false"
            @change="commitColor(token, $event)"
            @keydown.enter.prevent="commitColor(token, $event)"
          />
          <span v-if="!isHex(colorOf(token))" class="hint">用 hex 覆盖或 ↩ 恢复默认</span>
          <span v-if="invalid[`${editScheme}:${token}`]" class="error">无效颜色</span>
          <button type="button" class="icon-btn" title="恢复默认" @click="resetOne(token)">↩</button>
        </div>

        <div v-for="token in SHAPE_TOKENS" :key="token" class="token-row">
          <span class="token-name" :title="token">{{ labelOf(token) }}</span>
          <input
            class="text-input hex-input"
            :value="shapeOf(token)"
            spellcheck="false"
            @change="commitShape(token, $event)"
            @keydown.enter.prevent="commitShape(token, $event)"
          />
          <span v-if="invalid[`${editScheme}:${token}`]" class="error">格式应为 8px</span>
          <button type="button" class="icon-btn" title="恢复默认" @click="resetOne(token)">↩</button>
        </div>
      </div>
    </section>

    <ul v-if="menu" class="menu" :style="{ left: `${menu.x}px`, top: `${menu.y}px` }">
      <li>
        <button
          type="button"
          class="menu-item"
          :disabled="menu.theme.id === 'default'"
          @click="removeTheme(menu.theme)"
        >
          删除
        </button>
      </li>
      <li>
        <button type="button" class="menu-item" @click="exportTheme(menu.theme)">导出</button>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, reactive, ref } from 'vue'
import defaultThemeJson from '../../theme/default.json'
import {
  applyTheme,
  currentOf,
  deleteTheme,
  effectiveOf,
  exportOf,
  findEntry,
  importTheme,
  resetAll,
  resetToken,
  saveCurrent,
  serializeTheme,
  swatchesOf,
  themeSlug,
  updateToken,
} from '../../theme/library'
import type { General } from '../../theme/library'
import { parseThemeFile } from '../../theme/compile'
import { COLOR_TOKENS, SHAPE_TOKENS } from '../../theme/tokens'
import type { SchemeName, ThemeFile } from '../../theme/types'
import { exportThemeFile, importThemeFile } from '../../services/theme-admin'
import type { ColorMode, Settings, SettingsPatch } from '../../services/settings'

const props = defineProps<{
  settings: Settings
  /** 与 `useSettings().update` 同一个函数：只有 await 成功才敢提示"已保存" */
  apply: (patch: SettingsPatch) => Promise<void>
}>()

const builtin = defaultThemeJson as unknown as ThemeFile

const SCHEMES: Array<{ id: SchemeName; label: string }> = [
  { id: 'light', label: '浅色' },
  { id: 'dark', label: '深色' },
]

const MODES: Array<{ id: ColorMode; label: string }> = [
  { id: 'system', label: '跟随系统' },
  { id: 'light', label: '浅色' },
  { id: 'dark', label: '深色' },
]

const LABELS: Record<string, string> = {
  primary: '主色',
  'on-primary': '主色上的文字',
  surface: '背景',
  'on-surface': '正文',
  'on-surface-variant': '次要文字',
  'surface-container-lowest': '容器最浅',
  'surface-container-low': '容器较浅',
  'surface-container': '容器',
  'surface-container-high': '容器较深',
  'surface-container-highest': '容器最深',
  outline: '描边',
  'outline-variant': '弱描边',
  error: '错误',
  success: '成功',
  'radius-sm': '小圆角',
  'radius-md': '中圆角',
  'radius-lg': '大圆角',
}

const REASONS = {
  'not-object': '文件内容不是 JSON 对象',
  'no-schemes': '缺少 schemes（明暗配色）',
  'bad-id': '主题 id 只能用字母、数字、点、下划线、连字符，且不能为 default',
} as const

const HEX = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i
const LENGTH = /^\d+(\.\d+)?(px)?$/

const editScheme = ref<SchemeName>('light')
const notice = ref('')
const saveOpen = ref(false)
const saveName = ref('')
const saveError = ref('')
const menu = ref<{ x: number; y: number; theme: ThemeFile } | null>(null)
const invalid = reactive<Record<string, boolean>>({})

const general = computed<General>(() => props.settings.general)
const current = computed(() => currentOf(general.value, builtin))

const cards = computed(() => [
  {
    theme: builtin,
    swatches: swatchesOf(effectiveOf(builtin, builtin)),
  },
  ...general.value.themes.map((theme) => ({
    theme,
    swatches: swatchesOf(effectiveOf(theme, builtin)),
  })),
])

function isActive(theme: ThemeFile): boolean {
  return general.value.themeId === theme.id
}

function isDirty(theme: ThemeFile): boolean {
  return general.value.themeDirty && isActive(theme)
}

function labelOf(token: string): string {
  return LABELS[token] ?? token
}

function colorOf(token: string): string {
  return current.value.schemes[editScheme.value].colors[token] ?? ''
}

function shapeOf(token: string): string {
  return current.value.shape?.[token] ?? ''
}

function hexOf(value: string): string {
  if (/^#[0-9a-f]{6}$/i.test(value)) return value
  // type=color 只认 7 位：三位缩写先展开，否则浏览器会把它当成黑色
  if (/^#[0-9a-f]{3}$/i.test(value)) {
    const [, r, g, b] = value
    return `#${r}${r}${g}${g}${b}${b}`
  }
  return '#000000'
}

function isHex(value: string): boolean {
  return HEX.test(value)
}

function keyOf(token: string): string {
  return `${editScheme.value}:${token}`
}

/** 写设置是异步落盘的：成功才提示，失败把原因留在页内（useSettings 已回滚界面）。 */
async function commit(patch: SettingsPatch, success?: string): Promise<boolean> {
  try {
    await props.apply(patch)
    if (success) notice.value = success
    return true
  } catch (err) {
    notice.value = `保存失败：${err instanceof Error ? err.message : String(err)}`
    return false
  }
}

async function pick(theme: ThemeFile): Promise<void> {
  if (theme.id === general.value.themeId) return
  if (general.value.themeDirty && !window.confirm('当前修改未保存，继续会覆盖')) return
  const ok = await commit(
    { general: applyTheme(general.value, theme.id, builtin) },
    `已切换到「${theme.name}」`
  )
  if (ok) saveOpen.value = false
}

function setMode(mode: ColorMode): void {
  if (mode === general.value.colorMode) return
  void commit({ general: { colorMode: mode } })
}

function commitColor(token: string, event: Event): void {
  const value = (event.target as HTMLInputElement).value.trim()
  if (!isHex(value)) {
    invalid[keyOf(token)] = true
    return
  }
  delete invalid[keyOf(token)]
  if (value === colorOf(token)) return
  void commit({
    general: updateToken(general.value, editScheme.value, token, value, builtin),
  })
}

function commitShape(token: string, event: Event): void {
  const raw = (event.target as HTMLInputElement).value.trim()
  const value = /^\d+(\.\d+)?$/.test(raw) ? `${raw}px` : raw
  if (!LENGTH.test(value) || !value.endsWith('px')) {
    invalid[keyOf(token)] = true
    return
  }
  delete invalid[keyOf(token)]
  if (value === shapeOf(token)) return
  void commit({
    general: updateToken(general.value, editScheme.value, token, value, builtin),
  })
}

function resetOne(token: string): void {
  delete invalid[keyOf(token)]
  void commit({
    general: resetToken(general.value, editScheme.value, token, builtin),
  })
}

async function resetEverything(): Promise<void> {
  for (const key of Object.keys(invalid)) delete invalid[key]
  const ok = await commit({ general: resetAll(general.value) }, '已恢复默认配色')
  if (ok) saveOpen.value = false
}

function startSave(): void {
  const entry = findEntry(general.value, general.value.themeId)
  saveName.value = entry?.name ?? '我的主题'
  saveError.value = ''
  saveOpen.value = true
}

async function confirmSave(): Promise<void> {
  const saved = saveCurrent(general.value, saveName.value, builtin)
  if (saved.error) {
    saveError.value = saved.error
    return
  }
  const ok = await commit({ general: saved.general }, '已保存到主题库')
  if (ok) saveOpen.value = false
}

async function importFile(): Promise<void> {
  if (general.value.themeDirty && !window.confirm('当前修改未保存，继续会覆盖')) return
  try {
    const picked = await importThemeFile()
    if (!picked) return

    let raw: unknown
    try {
      raw = JSON.parse(picked.contents)
    } catch {
      notice.value = '导入失败：不是有效的 JSON 文件'
      return
    }

    const parsed = parseThemeFile(raw, { fallbackId: themeSlug(picked.name) })
    if (!parsed.ok) {
      notice.value = `导入失败：${REASONS[parsed.reason]}`
      return
    }

    if (findEntry(general.value, parsed.theme.id)) {
      if (!window.confirm(`主题库已有 id 为 ${parsed.theme.id} 的主题，覆盖它？`)) {
        notice.value = '已取消导入'
        return
      }
    }

    const ok = await commit(
      { general: importTheme(general.value, parsed.theme, builtin) },
      `已导入「${parsed.theme.name}」`
    )
    if (ok) saveOpen.value = false
  } catch (err) {
    notice.value = err instanceof Error ? err.message : String(err)
  }
}

function openMenu(event: MouseEvent, theme: ThemeFile): void {
  // 贴着窗口边缘右键时把菜单拉回可视区，否则会被裁掉一半
  const width = 112
  const height = 76
  menu.value = {
    x: Math.max(4, Math.min(event.clientX, window.innerWidth - width)),
    y: Math.max(4, Math.min(event.clientY, window.innerHeight - height)),
    theme,
  }
  // 下一次点击（包括点菜单项）先由元素自己处理，再关闭菜单
  window.addEventListener('click', closeMenu, { once: true })
}

function closeMenu(): void {
  menu.value = null
}

async function exportTheme(theme: ThemeFile): Promise<void> {
  closeMenu()
  const exported = exportOf(general.value, theme.id, builtin)
  try {
    const path = await exportThemeFile(exported.name, serializeTheme(exported))
    notice.value = path ? `已导出到 ${path}` : '已取消导出'
  } catch (err) {
    notice.value = err instanceof Error ? err.message : String(err)
  }
}

async function removeTheme(theme: ThemeFile): Promise<void> {
  closeMenu()
  if (theme.id === 'default') return
  if (!window.confirm(`删除主题「${theme.name}」？当前配色会保留。`)) return
  const ok = await commit(
    { general: deleteTheme(general.value, theme.id) },
    `已删除「${theme.name}」，配色已保留`
  )
  if (ok) saveOpen.value = false
}

onUnmounted(() => {
  window.removeEventListener('click', closeMenu)
})
</script>

<style scoped>
.theme-pane {
  display: flex;
  flex-direction: column;
  gap: 16px;
  font-size: 12px;
}

.notice {
  margin: 0;
  padding: 6px 8px;
  border-radius: var(--dp-shape-radius-sm, 8px);
  background: var(--dp-color-surface-container, #f1f4f9);
  color: var(--dp-color-on-surface-variant, #5f6b7a);
}

.section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.mode-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.mode-label {
  opacity: 0.7;
}

.choice {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
}

.section-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.section-title {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
}

.head-actions {
  margin-left: auto;
  display: flex;
  gap: 6px;
}

.dirty {
  font-size: 11px;
  color: var(--dp-color-primary, #0b57d0);
}

.wall {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.card {
  width: 104px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 6px;
  border: 2px solid transparent;
  border-radius: var(--dp-shape-radius-md, 14px);
  background: var(--dp-color-surface-container-lowest, #fff);
  color: inherit;
  cursor: pointer;
  text-align: left;
}

.card:hover {
  background: var(--dp-color-surface-container-low, #f7f9fc);
}

.card.is-active {
  border-color: var(--dp-color-primary, #0b57d0);
}

.card-name {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
}

.card-label {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.check {
  color: var(--dp-color-primary, #0b57d0);
  font-weight: 700;
}

.dot {
  display: inline-block;
  width: 6px;
  height: 6px;
  margin-left: 4px;
  border-radius: 50%;
  background: var(--dp-color-error, #b3261e);
  vertical-align: middle;
}

.swatches {
  display: flex;
  gap: 2px;
}

.swatch {
  flex: 1;
  height: 14px;
  border-radius: 3px;
  border: 1px solid var(--dp-color-outline-variant, #c9d2de);
}

.card-import {
  align-items: center;
  justify-content: center;
  min-height: 66px;
  border: 2px dashed var(--dp-color-outline-variant, #c9d2de);
  background: transparent;
  color: var(--dp-color-on-surface-variant, #5f6b7a);
}

.save-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.name-input {
  width: 140px;
}

.scheme-tabs {
  display: flex;
  gap: 6px;
}

.chip {
  border: 1px solid var(--dp-color-outline-variant, #c9d2de);
  border-radius: 999px;
  padding: 3px 12px;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.chip.is-active {
  background: var(--dp-color-primary, #0b57d0);
  border-color: var(--dp-color-primary, #0b57d0);
  color: var(--dp-color-on-primary, #fff);
}

.token-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.token-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.token-name {
  flex: 0 0 96px;
  opacity: 0.7;
}

.color-input {
  width: 28px;
  height: 24px;
  padding: 0;
  border: 1px solid var(--dp-color-outline-variant, #c9d2de);
  border-radius: var(--dp-shape-radius-sm, 8px);
  background: transparent;
}

.text-input {
  border: 1px solid var(--dp-color-outline-variant, #c9d2de);
  border-radius: var(--dp-shape-radius-sm, 8px);
  padding: 3px 6px;
  font-size: 12px;
  background: var(--dp-color-surface-container-lowest, #fff);
  color: inherit;
}

.hex-input {
  width: 92px;
  font-variant-numeric: tabular-nums;
}

.hint {
  font-size: 11px;
  opacity: 0.55;
}

.error {
  font-size: 11px;
  color: var(--dp-color-error, #b3261e);
}

.icon-btn {
  border: 0;
  border-radius: var(--dp-shape-radius-sm, 8px);
  width: 24px;
  height: 24px;
  cursor: pointer;
  background: var(--dp-color-surface-container-high, #e9eef6);
  color: inherit;
}

.btn {
  border: 1px solid var(--dp-color-outline-variant, #c9d2de);
  border-radius: var(--dp-shape-radius-sm, 8px);
  padding: 4px 10px;
  font-size: 12px;
  background: var(--dp-color-surface-container-high, #e9eef6);
  color: inherit;
  cursor: pointer;
}

.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn.primary {
  background: var(--dp-color-primary, #0b57d0);
  border-color: var(--dp-color-primary, #0b57d0);
  color: var(--dp-color-on-primary, #fff);
}

.menu {
  position: fixed;
  z-index: 20;
  margin: 0;
  padding: 4px;
  list-style: none;
  border-radius: var(--dp-shape-radius-sm, 8px);
  border: 1px solid var(--dp-color-outline-variant, #c9d2de);
  background: var(--dp-color-surface-container-lowest, #fff);
  box-shadow: 0 6px 18px rgb(0 0 0 / 18%);
}

.menu-item {
  border: 0;
  border-radius: 6px;
  padding: 5px 10px;
  min-width: 96px;
  text-align: left;
  font-size: 12px;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.menu-item:hover:not(:disabled) {
  background: var(--dp-color-surface-container-high, #e9eef6);
}

.menu-item:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>
