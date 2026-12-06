<template>
  <M3Dialog :open="true" @cancel="close">
    <template #headline>生成主题</template>

    <div class="editor-body">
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
    </div>

    <template #actions>
      <md-text-button data-testid="theme-generate-cancel" @click="close">取消</md-text-button>
    </template>
  </M3Dialog>
</template>

<script setup lang="ts">
import { computed, reactive } from 'vue'
import DpRow from '../../components/ui/DpRow.vue'
import M3Dialog from '../../components/ui/m3/M3Dialog.vue'
import M3Select from '../../components/ui/m3/M3Select.vue'
import M3Slider from '../../components/ui/m3/M3Slider.vue'
import M3TextField from '../../components/ui/m3/M3TextField.vue'
import { DEFAULT_SUCCESS_SEED } from '../../theme/tokens'
import type { ContrastLevel, ThemeSource, ThemeVariant } from '../../theme/types'

const props = defineProps<{
  /** 当前主题的 source：底稿从这里初始化，也是 canRegenerate 的比较基准 */
  source: ThemeSource
  themeDirty: boolean
  /** 校验通过后的落盘：ThemePane 的 regenerateTheme 提交，成功返回 true */
  submit: (source: ThemeSource) => Promise<boolean>
  close: () => void
}>()

const VARIANTS: Array<{ value: ThemeVariant; label: string }> = [
  { value: 'tonalSpot', label: '经典（Tonal Spot）' },
  { value: 'vibrant', label: '鲜艳（Vibrant）' },
  { value: 'expressive', label: '表现（Expressive）' },
  { value: 'neutral', label: '中性（Neutral）' },
  { value: 'monochrome', label: '单色（Monochrome）' },
]

const HEX = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i

/** 组件由 v-if 挂载：每次打开都从当前主题的 source 重新起底稿 */
const draft = reactive<ThemeSource>({ ...props.source })
const invalid = reactive<Record<string, boolean>>({})

const canRegenerate = computed(() => {
  const source = props.source
  return (
    draft.seed !== source.seed ||
    draft.variant !== source.variant ||
    draft.contrast !== source.contrast ||
    (draft.successSeed ?? '') !== (source.successSeed ?? '')
  )
})

const sourceSummary = computed(() => {
  const source = props.source
  const variant = VARIANTS.find((item) => item.value === source.variant)?.label ?? source.variant
  return `当前：种子 ${source.seed} · ${variant} · 对比度 ${source.contrast}`
})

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
    return
  }
  if (draft.successSeed !== undefined && !isHex(draft.successSeed)) {
    invalid.successSeed = true
    return
  }
  if (props.themeDirty && !window.confirm('当前主题有未保存修改，重新生成会覆盖角色表。继续？')) {
    return
  }
  const source: ThemeSource = { ...draft, seed: draft.seed.trim() }
  if (source.successSeed === '') delete source.successSeed
  const ok = await props.submit(source)
  if (ok) {
    Object.assign(draft, source)
    props.close()
  }
}
</script>

<style scoped>
.editor-body {
  display: flex;
  flex-direction: column;
  gap: var(--dp-space-3, 12px);
  padding: var(--dp-space-2, 8px) 0;
  font-size: var(--md-sys-typescale-body-medium-size, 0.875rem);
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
</style>
