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
          <M3FilterChip
            v-for="mode in MODES"
            :key="mode.id"
            :model-value="general.colorMode === mode.id"
            @update:model-value="setMode(mode.id)"
          >
            {{ mode.label }}
          </M3FilterChip>
        </div>
      </DpRow>
    </DpSection>

    <DpSection title="生成">
      <DpRow label="种子色">
        <input
          type="color"
          class="color-input"
          :value="hexOf(draft.seed)"
          @change="onSeedColor(($event.target as HTMLInputElement).value)"
        />
        <M3TextField
          class="hex-input"
          :model-value="draft.seed"
          type="text"
          ariaLabel="种子色 hex"
          placeholder="#RRGGBB"
          @change="onSeedText"
        />
        <span v-if="invalid.seed" class="dp-message error">种子色应为 #RRGGBB</span>
        <template #hint>角色表全部由种子色生成</template>
      </DpRow>
      <DpRow label="风格">
        <M3Select
          :model-value="draft.variant"
          :options="VARIANTS"
          ariaLabel="配色风格"
          @update:model-value="draft.variant = $event as ThemeVariant"
        />
      </DpRow>
      <DpRow label="对比度">
        <M3Slider
          :model-value="draft.contrast"
          :min="0"
          :max="1"
          :step="0.5"
          ariaLabel="对比度"
          @change="setContrast"
        />
        <template #hint>{{ draft.contrast }}</template>
      </DpRow>
      <DpRow label="成功色">
        <input
          type="color"
          class="color-input"
          :value="hexOf(draft.successSeed ?? DEFAULT_SUCCESS_SEED)"
          @change="onSuccessColor(($event.target as HTMLInputElement).value)"
        />
        <M3TextField
          class="hex-input"
          :model-value="draft.successSeed ?? ''"
          type="text"
          ariaLabel="成功色 hex"
          placeholder="#RRGGBB"
          @change="onSuccessText"
        />
        <span v-if="invalid.successSeed" class="dp-message error">成功色应为 #RRGGBB</span>
        <template #hint>M3 之外的扩展角色</template>
      </DpRow>
      <div class="generate-row">
        <md-filled-button type="button" :disabled="!canRegenerate" @click="regenerate">
          重新生成
        </md-filled-button>
        <span class="dp-hint">{{ sourceSummary }}</span>
      </div>
    </DpSection>

    <DpSection title="圆角">
      <div class="token-list">
        <div v-for="token in SHAPE_TOKENS" :key="token" class="token-row">
          <span class="token-name" :title="token">{{ labelOf(token) }}</span>
          <M3TextField
            class="hex-input"
            :model-value="shapeOf(token)"
            type="text"
            :ariaLabel="labelOf(token)"
            @change="commitShape(token, $event)"
          />
          <span v-if="invalid[token]" class="dp-message error">格式应为 8px</span>
          <md-outlined-button type="button" class="reset-btn" @click="resetOne(token)">
            恢复默认
          </md-outlined-button>
        </div>
      </div>
    </DpSection>

    <md-filled-button
      type="button"
      class="save-action"
      :disabled="!general.themeDirty"
      @click="startSave"
    >
      将当前配色保存到主题库
    </md-filled-button>

    <form v-if="saveOpen" class="save-row" @submit.prevent="confirmSave">
      <input v-model="saveName" class="name-input" placeholder="主题名称" />
      <md-filled-button type="submit">确定</md-filled-button>
      <md-outlined-button type="button" @click="saveOpen = false">取消</md-outlined-button>
      <span v-if="saveError" class="dp-message error">{{ saveError }}</span>
    </form>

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
import { computed, onUnmounted, reactive, ref, watch } from 'vue'
import DpRow from '../../components/ui/DpRow.vue'
import DpSection from '../../components/ui/DpSection.vue'
import ThemeCard from '../../components/ui/ThemeCard.vue'
import M3FilterChip from '../../components/ui/m3/M3FilterChip.vue'
import M3Select from '../../components/ui/m3/M3Select.vue'
import M3Slider from '../../components/ui/m3/M3Slider.vue'
import M3TextField from '../../components/ui/m3/M3TextField.vue'
import defaultThemeJson from '../../theme/default.json'
import {
  applyTheme,
  currentOf,
  deleteTheme,
  effectiveOf,
  exportOf,
  findEntry,
  importTheme,
  regenerateTheme,
  resetShape,
  saveCurrent,
  serializeTheme,
  swatchesOf,
  themeSlug,
  updateShape,
} from '../../theme/library'
import type { General } from '../../theme/library'
import { parseThemeFile } from '../../theme/compile'
import { DEFAULT_SUCCESS_SEED, SHAPE_TOKENS } from '../../theme/tokens'
import type {
  ContrastLevel,
  ThemeFile,
  ThemeSource,
  ThemeVariant,
} from '../../theme/types'
import { exportThemeFile, importThemeFile } from '../../services/theme-admin'
import type { ColorMode, Settings, SettingsPatch } from '../../services/settings'

const props = defineProps<{
  settings: Settings
  /** 与 `useSettings().update` 同一个函数：只有 await 成功才敢提示"已保存" */
  apply: (patch: SettingsPatch) => Promise<void>
}>()

const builtin = defaultThemeJson as unknown as ThemeFile

const MODES: Array<{ id: ColorMode; label: string }> = [
  { id: 'system', label: '跟随系统' },
  { id: 'light', label: '浅色' },
  { id: 'dark', label: '深色' },
]

const VARIANTS: Array<{ value: ThemeVariant; label: string }> = [
  { value: 'tonalSpot', label: '经典（Tonal Spot）' },
  { value: 'vibrant', label: '鲜艳（Vibrant）' },
  { value: 'expressive', label: '表现（Expressive）' },
  { value: 'neutral', label: '中性（Neutral）' },
  { value: 'monochrome', label: '单色（Monochrome）' },
]

const LABELS: Record<string, string> = {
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

const notice = ref('')
const saveOpen = ref(false)
const saveName = ref('')
const saveError = ref('')
const menu = ref<{ x: number; y: number; theme: ThemeFile } | null>(null)
const invalid = reactive<Record<string, boolean>>({})

const general = computed<General>(() => props.settings.general)
const current = computed(() => currentOf(general.value, builtin))

/** 生成表单的底稿：与"当前主题的 source"分离，改了还没点重新生成就不生效 */
const draft = reactive<ThemeSource>({ ...current.value.source })
watch(
  () => current.value.source,
  (source) => {
    // 逐键赋值而不是 Object.assign：新主题没有 successSeed 时要把旧值清掉，
    // 否则"重新生成"会把上一颗成功色种子写进这个主题
    draft.seed = source.seed
    draft.variant = source.variant
    draft.contrast = source.contrast
    draft.successSeed = source.successSeed
  },
  { deep: true, immediate: true }
)

const canRegenerate = computed(() => {
  const source = current.value.source
  return (
    draft.seed !== source.seed ||
    draft.variant !== source.variant ||
    draft.contrast !== source.contrast ||
    (draft.successSeed ?? '') !== (source.successSeed ?? '')
  )
})

const sourceSummary = computed(() => {
  const source = current.value.source
  const variant = VARIANTS.find((item) => item.value === source.variant)?.label ?? source.variant
  return `当前：种子 ${source.seed} · ${variant} · 对比度 ${source.contrast}`
})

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

function setContrast(value: number): void {
  draft.contrast = (value === 0.5 ? 0.5 : value === 1 ? 1 : 0) as ContrastLevel
}

function onSeedColor(value: string): void {
  // type=color 永远给合法的 #RRGGBB
  delete invalid.seed
  draft.seed = value
}

function onSuccessColor(value: string): void {
  delete invalid.successSeed
  draft.successSeed = value
}

function onSeedText(value: string): void {
  const seed = value.trim()
  if (!isHex(seed)) {
    invalid.seed = true
    return
  }
  delete invalid.seed
  draft.seed = seed
}

function onSuccessText(value: string): void {
  const seed = value.trim()
  if (seed !== '' && !isHex(seed)) {
    invalid.successSeed = true
    return
  }
  delete invalid.successSeed
  draft.successSeed = seed === '' ? undefined : seed
}

async function regenerate(): Promise<void> {
  if (!isHex(draft.seed)) {
    invalid.seed = true
    notice.value = '种子色应为 #RRGGBB，未写入'
    return
  }
  if (draft.successSeed !== undefined && !isHex(draft.successSeed)) {
    invalid.successSeed = true
    notice.value = '成功色应为 #RRGGBB，未写入'
    return
  }
  if (general.value.themeDirty && !window.confirm('当前主题有未保存修改，重新生成会覆盖角色表。继续？')) {
    return
  }
  const source: ThemeSource = { ...draft, seed: draft.seed.trim() }
  if (source.successSeed === '') delete source.successSeed
  const ok = await commit(
    { general: regenerateTheme(general.value, source, builtin) },
    '已按新种子重新生成'
  )
  if (ok) Object.assign(draft, source)
}

function commitShape(token: string, value: string): void {
  const raw = value.trim()
  const next = /^\d+(\.\d+)?$/.test(raw) ? `${raw}px` : raw
  if (!LENGTH.test(next) || !next.endsWith('px')) {
    invalid[token] = true
    return
  }
  delete invalid[token]
  if (next === shapeOf(token)) return
  void commit({ general: updateShape(general.value, token, next, builtin) })
}

function resetOne(token: string): void {
  delete invalid[token]
  void commit({ general: resetShape(general.value, token, builtin) })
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
  gap: var(--dp-space-6, 32px);
  font-size: var(--md-sys-typescale-body-medium-size, 0.875rem);
}

.wall {
  display: flex;
  flex-wrap: wrap;
  gap: var(--dp-space-2, 8px);
}

.card-import {
  width: 104px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--dp-space-1, 4px);
  padding: 6px;
  border: 2px dashed var(--md-sys-color-outline-variant, #c9d2de);
  border-radius: var(--dp-shape-radius-md, 14px);
  min-height: 66px;
  background: transparent;
  color: var(--md-sys-color-on-surface-variant, #5f6b7a);
  cursor: pointer;
}

.generate-row {
  display: flex;
  align-items: center;
  gap: var(--dp-space-3, 12px);
}

.color-input {
  width: 40px;
  height: 32px;
  padding: 0;
  border: 1px solid var(--md-sys-color-outline-variant, #c9d2de);
  border-radius: var(--dp-shape-radius-sm, 8px);
  background: transparent;
}

.hex-input {
  width: 110px;
}

.token-list {
  display: flex;
  flex-direction: column;
  gap: var(--dp-space-2, 8px);
}

.token-row {
  display: flex;
  align-items: center;
  gap: var(--dp-space-2, 8px);
}

.token-name {
  flex: 0 0 96px;
  opacity: 0.7;
}

.reset-btn {
  margin-left: auto;
}

/* 块内容容器会把按钮拉伸到整行宽，收回到内容宽 */
.save-action {
  align-self: flex-start;
}

.save-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--dp-space-2, 8px);
}

.name-input {
  width: 140px;
  height: 40px;
  padding: 0 8px;
  border: 1px solid var(--md-sys-color-outline-variant, #c9d2de);
  border-radius: var(--dp-shape-radius-sm, 8px);
  background: var(--md-sys-color-surface-container-lowest, #fff);
  color: var(--md-sys-color-on-surface, #10161e);
  font-size: var(--md-sys-typescale-body-medium-size, 0.875rem);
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
  font-size: var(--md-sys-typescale-body-medium-size, 0.875rem);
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
