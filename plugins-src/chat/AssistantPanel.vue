<script setup>
import { computed, ref, watch } from 'vue'
import { ASSISTANT_LIMIT, checkImage } from './chat-core.js'
import { blobToDataUrl, compressImage } from './images.js'

const props = defineProps({ chat: { type: Object, required: true } })

// '' = 列表态；'new' = 新建；其余 = 编辑对应助理
const editingId = ref('')
const nameDraft = ref('')
const promptDraft = ref('')
const avatarPreview = ref('') // 本地 dataUrl 预览，保存时才落 files
const avatarFile = ref(null)
const fileInput = ref(null)
const formError = ref('')

const AVATAR_ISSUE = '这张图做不了头像'
const editingAssistant = computed(() =>
  editingId.value === 'new' ? null : props.chat.assistants.find((a) => a.id === editingId.value) ?? null
)

// 打开面板时回到列表态
watch(
  () => props.chat.assistantPanelOpen,
  (open) => {
    if (open) startList()
  }
)

function startList() {
  editingId.value = ''
  resetDraft()
}

function resetDraft() {
  nameDraft.value = ''
  promptDraft.value = ''
  avatarPreview.value = ''
  avatarFile.value = null
  formError.value = ''
}

function startEdit(a) {
  editingId.value = a.id
  // 编辑态要能看到现有名称与提示词，只清头像草稿
  nameDraft.value = a.name
  promptDraft.value = a.prompt
  avatarPreview.value = ''
  avatarFile.value = null
  formError.value = ''
}

function startCreate() {
  editingId.value = 'new'
  resetDraft()
}

function previewSrc(a) {
  if (editingId.value === a.id && avatarPreview.value) return avatarPreview.value
  return a.avatar ? props.chat.fileUrl(a.avatar) : ''
}

const editPreviewSrc = computed(() => {
  if (avatarPreview.value) return avatarPreview.value
  if (editingAssistant.value?.avatar) return props.chat.fileUrl(editingAssistant.value.avatar)
  return ''
})

const initial = (name) => Array.from(String(name ?? ''))[0] ?? '?'

async function onAvatarChange(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return // 取消选择不算错误
  if (checkImage(file, 0)) {
    formError.value = AVATAR_ISSUE
    return
  }
  try {
    const blob = await compressImage(file, null)
    avatarPreview.value = await blobToDataUrl(blob)
    avatarFile.value = file
    formError.value = ''
  } catch {
    formError.value = AVATAR_ISSUE
  }
}

async function save() {
  if (nameDraft.value.trim() === '') {
    formError.value = '给助理起个名字'
    return
  }
  const ok = await props.chat.saveAssistant(
    {
      id: editingId.value === 'new' ? undefined : editingId.value,
      name: nameDraft.value,
      prompt: promptDraft.value,
    },
    avatarFile.value
  )
  if (!ok) {
    formError.value = props.chat.notice || '保存失败，稍后再试'
    return
  }
  startList()
}
</script>

<template>
  <div v-if="chat.assistantPanelOpen" class="chat-assistant-panel" @click.self="chat.closeAssistantPanel()">
    <div class="chat-assistant-card">
      <div class="chat-assistant-card-head">
        <span>助理管理</span>
        <md-icon-button class="chat-assistant-card-close" aria-label="关闭" title="关闭" @click="chat.closeAssistantPanel()">
          ×
        </md-icon-button>
      </div>

      <template v-if="editingId === ''">
        <div class="chat-assistant-rows">
          <div v-for="a in chat.assistants" :key="a.id" class="chat-assistant-manage-row">
            <span class="chat-assistant-avatar is-lg">
              <img v-if="previewSrc(a)" :src="previewSrc(a)" alt="" />
              <template v-else>{{ initial(a.name) }}</template>
            </span>
            <span class="chat-assistant-name">{{ a.name }}</span>
            <md-text-button type="button" class="chat-assistant-edit" @click="startEdit(a)">编辑</md-text-button>
            <button
              v-if="a.id !== 'default'"
              type="button"
              class="chat-side-item-del is-visible"
              :class="{ 'is-armed': chat.armedId === `assist:${a.id}` }"
              @click="chat.armDelete(`assist:${a.id}`)"
            >
              {{ chat.armedId === `assist:${a.id}` ? '确认删除？' : '删除' }}
            </button>
          </div>
        </div>
        <md-outlined-button
          type="button"
          class="chat-new"
          :disabled="chat.assistants.length >= ASSISTANT_LIMIT"
          :title="chat.assistants.length >= ASSISTANT_LIMIT ? '助理太多了，删掉一些再新建' : '新助理'"
          @click="startCreate()"
        >
          + 新助理
        </md-outlined-button>
      </template>

      <template v-else>
        <div class="chat-assistant-form">
          <div class="chat-assistant-avatar is-xl">
            <img v-if="editPreviewSrc" :src="editPreviewSrc" alt="" />
            <template v-else>{{ initial(nameDraft) }}</template>
          </div>
          <md-text-button type="button" class="chat-assistant-upload" @click="fileInput.click()">上传头像</md-text-button>
          <input ref="fileInput" type="file" accept="image/*" hidden @change="onAvatarChange" />
          <input v-model="nameDraft" class="chat-rename" placeholder="助理名称" />
          <textarea
            v-model="promptDraft"
            class="chat-prompt"
            rows="5"
            placeholder="系统提示词：告诉这个助理它是谁、怎么回答"
          ></textarea>
          <div class="chat-assistant-form-actions">
            <md-filled-button type="button" @click="save()">保存</md-filled-button>
            <md-text-button type="button" @click="startList()">取消</md-text-button>
            <span v-if="formError" class="chat-assistant-form-error">{{ formError }}</span>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>
