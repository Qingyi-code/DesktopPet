<script setup>
import { onBeforeUnmount, ref, watch } from 'vue'
import { DEBOUNCE_MS, PLACEHOLDER, shouldRestore } from './notes.js'

// storage 绑在卡片实例上：两张随手记卡互不干扰
const props = defineProps({ ctx: { type: Object, required: true } })

const text = ref('')
const failed = ref(false)

// 门闩：旧文本还没读回来时不能落盘，flush 会拿空串把已保存的便签覆盖掉
// （参照 weather 的 disposed：不用 ref，跨渲染周期不参与模板）
let loaded = false
let pending = null

const save = (value) => {
  props.ctx.services.storage
    .set('text', value)
    .then(() => {
      failed.value = false
    })
    .catch((err) => {
      failed.value = true
      props.ctx.log.warn('保存便签失败', err)
    })
}

// 切页面/关面板时把还没到点的输入立刻写掉，否则最后几下会丢
const flush = () => {
  if (pending !== null) {
    window.clearTimeout(pending)
    pending = null
  }
  if (loaded) save(text.value)
}

// 空文本也要写：用户把字删光同样是内容变更
watch(text, () => {
  if (pending !== null) window.clearTimeout(pending)
  pending = window.setTimeout(() => {
    pending = null
    save(text.value)
  }, DEBOUNCE_MS)
})

const start = async () => {
  const saved = await props.ctx.services.storage.get('text').catch((err) => {
    props.ctx.log.warn('读取便签失败', err)
    return undefined
  })
  loaded = true
  if (shouldRestore(saved, text.value)) text.value = saved
}
void start()

onBeforeUnmount(flush)
</script>

<template>
  <div class="nv">
    <h1 class="nv-title">随手记</h1>
    <textarea v-model="text" class="nv-box" :placeholder="PLACEHOLDER" :spellcheck="false" />
    <p v-if="failed" class="nv-status">未保存</p>
  </div>
</template>
