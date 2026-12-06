<template>
  <div class="theme-pane">
    <p v-if="notice" class="dp-message error">{{ notice }}</p>

    <DpSection title="主题库">
      <div class="wall">
        <ThemeCard
          v-for="card in cards"
          :key="card.theme.id"
          :theme-id="card.theme.id"
          :name="card.theme.name"
          :active="isActive(card.theme)"
          :dirty="isDirty(card.theme)"
          :swatches="card.swatches"
          @pick="pick(card.theme)"
          @menu="openMenu($event, card.theme)"
        />

        <button type="button" class="card-import" @click="importFile">＋ 导入</button>
      </div>
    </DpSection>

    <DpSection title="主题设置">
      <DpRow label="明暗">
        <div class="dp-choices">
          <DpRadio
            v-for="mode in MODES"
            :key="mode.id"
            name="color-mode"
            :value="mode.id"
            :checked="settings.general.colorMode === mode.id"
            @change="setMode(mode.id)"
          >
            {{ mode.label }}
          </DpRadio>
        </div>
      </DpRow>
      <DpRow label="背景">
        <div class="dp-choices">
          <DpRadio
            name="panel-bg"
            value="theme"
            :checked="settings.panel.background === 'theme'"
            @change="setBgMode('theme')"
          >
            跟随主题
          </DpRadio>
          <DpRadio
            name="panel-bg"
            value="image"
            :checked="settings.panel.background === 'image'"
            @change="setBgMode('image')"
          >
            自定义图片
          </DpRadio>
        </div>
        <template v-if="settings.panel.background === 'image'">
          <img
            v-if="wallpaperUrl"
            class="wallpaper-preview"
            :src="wallpaperUrl"
            alt="当前壁纸预览"
          />
          <button type="button" class="dp-btn" @click="chooseImage">选择图片…</button>
        </template>
      </DpRow>
      <DpRow label="模糊度">
        <input
          class="dp-range"
          type="range"
          min="0"
          max="40"
          step="1"
          :value="settings.panel.cardBlur"
          @change="onBlur"
        />
        <template #hint>0 – 40 px</template>
      </DpRow>
      <DpRow label="卡片背景透明度">
        <input
          class="dp-range"
          type="range"
          min="0.3"
          max="1"
          step="0.1"
          :value="settings.panel.cardOpacity"
          @change="onOpacity"
        />
        <template #hint>0.3 – 1</template>
      </DpRow>
    </DpSection>

    <DpSection title="配色编辑">

      <div class="scheme-tabs">
        <button
          v-for="scheme in SCHEMES"
          :key="scheme.id"
          type="button"
          class="dp-chip"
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
            class="dp-input hex-input"
            :value="colorOf(token)"
            spellcheck="false"
            @change="commitColor(token, $event)"
            @keydown.enter.prevent="commitColor(token, $event)"
          />
          <span v-if="!isHex(colorOf(token))" class="dp-hint">用 hex 覆盖或 ↩ 恢复默认</span>
          <span v-if="invalid[`${editScheme}:${token}`]" class="dp-message error">无效颜色</span>
          <button type="button" class="dp-icon-btn" title="恢复默认" @click="resetOne(token)">↩</button>
        </div>

        <div v-for="token in SHAPE_TOKENS" :key="token" class="token-row">
          <span class="token-name" :title="token">{{ labelOf(token) }}</span>
          <input
            class="dp-input hex-input"
            :value="shapeOf(token)"
            spellcheck="false"
            @change="commitShape(token, $event)"
            @keydown.enter.prevent="commitShape(token, $event)"
          />
          <span v-if="invalid[`${editScheme}:${token}`]" class="dp-message error">格式应为 8px</span>
          <button type="button" class="dp-icon-btn" title="恢复默认" @click="resetOne(token)">↩</button>
        </div>
      </div>

            <button
        type="button"
        class="dp-btn primary sm save-action"
        :disabled="!settings.general.themeDirty"
        @click="startSave"
      >
        将当前配色保存到主题库
      </button>

      <form v-if="saveOpen" class="save-row" @submit.prevent="confirmSave">
        <input v-model="saveName" class="dp-input name-input" placeholder="主题名称" />
        <button type="submit" class="dp-btn primary">确定</button>
        <button type="button" class="dp-btn" @click="saveOpen = false">取消</button>
        <span v-if="saveError" class="dp-message error">{{ saveError }}</span>
      </form>
    </DpSection>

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
import DpRadio from '../../components/ui/DpRadio.vue'
import DpRow from '../../components/ui/DpRow.vue'
import DpSection from '../../components/ui/DpSection.vue'
import ThemeCard from '../../components/ui/ThemeCard.vue'
import { defaultResolver } from '../../services/app-paths'
import { pickWallpaper } from '../../services/wallpaper'
import defaultThemeJson from '../../theme/default.json'
import {
  applyTheme,
  currentOf,
  deleteTheme,
  effectiveOf,
  exportOf,
  findEntry,
  importTheme,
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

const wallpaperUrl = computed(() =>
  props.settings.panel.background === 'image' && props.settings.panel.wallpaper
    ? defaultResolver().wallpaperUrl(props.settings.panel.wallpaper)
    : ''
)

function setBgMode(mode: 'theme' | 'image'): void {
  if (mode === props.settings.panel.background) return
  void commit({ panel: { background: mode } })
}

/** 取消选图返回 null：设置与现有壁纸都不动；失败原因写 notice */
async function chooseImage(): Promise<void> {
  try {
    const name = await pickWallpaper(props.settings.panel.wallpaper)
    if (!name) return
    await commit({ panel: { background: 'image', wallpaper: name } })
  } catch (err) {
    notice.value = err instanceof Error ? err.message : String(err)
  }
}

function onBlur(event: Event): void {
  const input = event.target as HTMLInputElement
  const value = Number(input.value)
  if (!Number.isFinite(value)) return
  const clamped = Math.min(40, Math.max(0, Math.round(value)))
  input.value = String(clamped)
  void commit({ panel: { cardBlur: clamped } })
}

function onOpacity(event: Event): void {
  const input = event.target as HTMLInputElement
  const value = Number(input.value)
  const clamped = Math.min(1, Math.max(0.3, Number.isFinite(value) ? value : 1))
  input.value = String(clamped)
  void commit({ panel: { cardOpacity: clamped } })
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
  gap: 24px;
  font-size: var(--dp-font-sm, 12px);
}

.dp-range {
  width: 140px;
}

.wallpaper-preview {
  width: 72px;
  height: 44px;
  object-fit: cover;
  border: 1px solid var(--md-sys-color-outline-variant, #c9d2de);
  border-radius: var(--dp-shape-radius-sm, 8px);
}

/* 块内容容器会把按钮拉伸到整行宽，收回到内容宽 */
.save-action {
  align-self: flex-start;
}

.wall {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.card-import {
  width: 104px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 6px;
  border: 2px dashed var(--md-sys-color-outline-variant, #c9d2de);
  border-radius: var(--dp-shape-radius-md, 14px);
  min-height: 66px;
  background: transparent;
  color: var(--md-sys-color-on-surface-variant, #5f6b7a);
  cursor: pointer;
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
  border: 1px solid var(--md-sys-color-outline-variant, #c9d2de);
  border-radius: var(--dp-shape-radius-sm, 8px);
  background: transparent;
}

.hex-input {
  width: 92px;
  font-variant-numeric: tabular-nums;
}

.menu {
  position: fixed;
  z-index: 20;
  margin: 0;
  padding: 4px;
  list-style: none;
  border-radius: var(--dp-shape-radius-sm, 8px);
  border: 1px solid var(--md-sys-color-outline-variant, #c9d2de);
  background: var(--md-sys-color-surface-container-lowest, #fff);
  box-shadow: 0 6px 18px rgb(0 0 0 / 18%);
}

.menu-item {
  border: 0;
  border-radius: 6px;
  padding: 5px 10px;
  min-width: 96px;
  text-align: left;
  font-size: var(--dp-font-sm, 12px);
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.menu-item:hover:not(:disabled) {
  background: var(--md-sys-color-surface-container-high, #e9eef6);
}

.menu-item:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>
