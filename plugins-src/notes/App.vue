<script setup>
import { onBeforeUnmount, ref, watch } from 'vue'
import { DEBOUNCE_MS, PLACEHOLDER, shouldRestore, TITLE, titleOrDefault } from './notes.js'

// storage 绑在卡片实例上：两张随手记卡互不干扰
const props = defineProps({ ctx: { type: Object, required: true } })

const title = ref('')
const text = ref('')
const failed = ref(false)

// 门闩：旧内容还没读回来时不能落盘，flush 会拿空值把已保存的覆盖掉
// （参照 weather 的 disposed：不用 ref，跨渲染周期不参与模板）
let loaded = false
let pending = null
let titlePending = null

const save = (key, value) => {
  props.ctx.services.storage
    .set(key, value)
    .then(() => {
      failed.value = false
    })
    .catch((err) => {
      failed.value = true
      props.ctx.log.warn(`保存${key === 'title' ? '标题' : '便签'}失败`, err)
    })
}

// 切页面/关面板时把还没到点的输入立刻写掉，否则最后几下会丢
const flush = () => {
  if (pending !== null) {
    window.clearTimeout(pending)
    pending = null
  }
  if (titlePending !== null) {
    window.clearTimeout(titlePending)
    titlePending = null
  }
  if (loaded) {
    save('text', text.value)
    save('title', title.value.trim())
  }
}

// 空文本也要写：用户把字删光同样是内容变更
watch(text, () => {
  if (pending !== null) window.clearTimeout(pending)
  pending = window.setTimeout(() => {
    pending = null
    save('text', text.value)
  }, DEBOUNCE_MS)
})

// 标题落盘存去空白后的值；清空则回落默认（restore 时由 titleOrDefault 决定）
watch(title, () => {
  if (titlePending !== null) window.clearTimeout(titlePending)
  titlePending = window.setTimeout(() => {
    titlePending = null
    save('title', title.value.trim())
  }, DEBOUNCE_MS)
})

const start = async () => {
  const [savedText, savedTitle] = await Promise.all([
    props.ctx.services.storage.get('text'),
    props.ctx.services.storage.get('title'),
  ]).catch((err) => {
    props.ctx.log.warn('读取随手记失败', err)
    return []
  })
  loaded = true
  if (shouldRestore(savedText, text.value)) text.value = savedText
  title.value = titleOrDefault(savedTitle)
}
void start()

onBeforeUnmount(flush)
</script>

<template>
  <div class="nv">
    <input
      v-model="title"
      class="nv-title"
      type="text"
      :placeholder="TITLE"
      :spellcheck="false"
    />
    <textarea v-model="text" class="nv-box" :placeholder="PLACEHOLDER" :spellcheck="false" />
    <p v-if="failed" class="nv-status">未保存</p>
  </div>
</template>
