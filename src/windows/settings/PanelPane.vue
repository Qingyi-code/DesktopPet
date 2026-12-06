<template>
  <div class="pane">
    <p v-if="errorMsg" class="dp-message error">{{ errorMsg }}</p>

    <DpSection title="背景">
      <DpRow label="背景">
        <div class="dp-choices">
          <M3Radio
            id="panel-bg-theme"
            name="panel-bg"
            value="theme"
            :model-value="settings.panel.background"
            ariaLabel="跟随主题"
            @update:model-value="setBgMode('theme')"
          >
            跟随主题
          </M3Radio>
          <M3Radio
            id="panel-bg-image"
            name="panel-bg"
            value="image"
            :model-value="settings.panel.background"
            ariaLabel="自定义图片"
            @update:model-value="setBgMode('image')"
          >
            自定义图片
          </M3Radio>
        </div>
        <template v-if="settings.panel.background === 'image'">
          <img
            v-if="wallpaperUrl"
            class="wallpaper-preview"
            :src="wallpaperUrl"
            alt="当前壁纸预览"
          />
          <md-outlined-button type="button" @click="chooseImage">选择图片…</md-outlined-button>
        </template>
      </DpRow>
    </DpSection>
    <DpSection title="卡片设置">
      <DpRow label="卡片背景透明度">
        <M3Slider
          :model-value="settings.panel.cardOpacity"
          :min="0.3"
          :max="1"
          :step="0.1"
          ariaLabel="卡片背景透明度"
          @change="onOpacity"
        />
      </DpRow>
      <DpRow label="模糊度">
        <M3Slider
          :model-value="settings.panel.cardBlur"
          :min="0"
          :max="40"
          :step="1"
          ariaLabel="模糊度"
          @change="onBlur"
        />
      </DpRow>
      <DpRow label="卡片圆角">
        <M3Slider
          :model-value="settings.panel.cardRadius"
          :min="0"
          :max="24"
          :step="1"
          ariaLabel="卡片圆角"
          @change="onRadius"
        />
      </DpRow>
      <DpRow label="卡片标题">
        <M3Switch
          :model-value="settings.panel.showCardTitle"
          ariaLabel="显示卡片标题"
          @update:model-value="update({ panel: { showCardTitle: $event } })"
        />
      </DpRow>
    </DpSection>
    <DpSection title="布局设置">
      <DpRow label="列数">
        <M3TextField
          class="cols-input"
          :model-value="settings.panel.cols"
          type="number"
          ariaLabel="列数"
          @change="onCols"
        />
        <template #hint>4 – 12</template>
      </DpRow>
      <DpRow label="重置">
        <md-outlined-button type="button" class="danger" @click="resetLayout">重置布局</md-outlined-button>
        <template #hint>卡片位置会全部清空，实例数据保留</template>
      </DpRow>
    </DpSection>
    <p v-if="message" class="dp-message ok">{{ message }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { emit } from '@tauri-apps/api/event'
import DpSection from '../../components/ui/DpSection.vue'
import DpRow from '../../components/ui/DpRow.vue'
import M3Radio from '../../components/ui/m3/M3Radio.vue'
import M3Slider from '../../components/ui/m3/M3Slider.vue'
import M3Switch from '../../components/ui/m3/M3Switch.vue'
import M3TextField from '../../components/ui/m3/M3TextField.vue'
import { normalizeCols } from '../../lib/grid'
import { saveLayout } from '../../services/layout'
import { defaultResolver } from '../../services/app-paths'
import { pickWallpaper } from '../../services/wallpaper'
import type { Settings, SettingsPatch } from '../../services/settings'

const props = defineProps<{
  settings: Settings
  /** 与 `useSettings().update` 同一个函数：只有 await 成功才敢提示"已保存" */
  apply: (patch: SettingsPatch) => Promise<void>
}>()

const message = ref('')
const errorMsg = ref('')

function update(patch: SettingsPatch): void {
  void props.apply(patch).catch((err) => {
    errorMsg.value = `保存失败：${err instanceof Error ? err.message : String(err)}`
  })
}

const wallpaperUrl = computed(() =>
  props.settings.panel.background === 'image' && props.settings.panel.wallpaper
    ? defaultResolver().wallpaperUrl(props.settings.panel.wallpaper)
    : ''
)

function setBgMode(mode: 'theme' | 'image'): void {
  if (mode === props.settings.panel.background) return
  update({ panel: { background: mode } })
}

/** 取消选图返回 null：设置与现有壁纸都不动；失败原因写 errorMsg */
async function chooseImage(): Promise<void> {
  try {
    const name = await pickWallpaper(props.settings.panel.wallpaper)
    if (!name) return
    await props.apply({ panel: { background: 'image', wallpaper: name } })
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : String(err)
  }
}

async function onBlur(value: number): Promise<void> {
  const clamped = Math.min(40, Math.max(0, Math.round(value)))
  try {
    await props.apply({ panel: { cardBlur: clamped } })
  } catch (err) {
    errorMsg.value = `保存失败：${err instanceof Error ? err.message : String(err)}`
  }
}

async function onOpacity(value: number): Promise<void> {
  const clamped = Math.min(1, Math.max(0.3, Number.isFinite(value) ? value : 1))
  try {
    await props.apply({ panel: { cardOpacity: clamped } })
  } catch (err) {
    errorMsg.value = `保存失败：${err instanceof Error ? err.message : String(err)}`
  }
}

async function onRadius(value: number): Promise<void> {
  const clamped = Math.min(24, Math.max(0, Math.round(value)))
  try {
    await props.apply({ panel: { cardRadius: clamped } })
  } catch (err) {
    errorMsg.value = `保存失败：${err instanceof Error ? err.message : String(err)}`
  }
}

/** 空输入不算 0：还原成当前值，不要夹到 4 */
function onCols(value: string): void {
  const raw = value.trim()
  const next = raw === '' ? props.settings.panel.cols : normalizeCols(Number(raw))
  update({ panel: { cols: next } })
}

async function resetLayout(): Promise<void> {
  if (!window.confirm('重置布局？所有卡片位置会清空。')) return
  await saveLayout({ version: 1, items: [], windows: {} })
  // 面板窗口接住后清掉内存中的布局，不用来回切 hash
  await emit('dp://layout-reset')
  message.value = '布局已重置'
}
</script>

<style scoped>
.pane {
  display: flex;
  flex-direction: column;
  gap: var(--dp-space-6, 32px);
  font-size: var(--md-sys-typescale-body-medium-size, 0.875rem);
}

.cols-input {
  width: 72px;
}

.danger {
  --md-outlined-button-label-text-color: var(--md-sys-color-error, #b3261e);
  --md-outlined-button-hover-label-text-color: var(--md-sys-color-error, #b3261e);
  --md-outlined-button-focus-label-text-color: var(--md-sys-color-error, #b3261e);
  --md-outlined-button-outline-color: var(--md-sys-color-error, #b3261e);
}

.wallpaper-preview {
  width: 72px;
  height: 44px;
  object-fit: cover;
  border: 1px solid var(--md-sys-color-outline-variant, #c9d2de);
  border-radius: var(--dp-shape-radius-sm, 8px);
}
</style>
