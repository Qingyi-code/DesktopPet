<script setup>
import { ref } from 'vue'
import { CONVERSATION_LIMIT } from './chat-core.js'

defineProps({ chat: { type: Object, required: true } })

// 重命名草稿：同一时刻只有一个会话在改名
const renameDraft = ref('')

// 无头像时用名字首字做占位
const initial = (name) => Array.from(String(name ?? ''))[0] ?? '?'
</script>

<template>
  <aside class="chat-side" :class="{ 'is-open': chat.sideOpen }">
    <div class="chat-side-head">
      <div class="chat-assistant-row">
        <button type="button" class="chat-assistant-btn" @click="chat.toggleAssistantMenu()">
          <span class="chat-assistant-avatar">
            <img v-if="chat.currentAssistant().avatar" :src="chat.fileUrl(chat.currentAssistant().avatar)" alt="" />
            <template v-else>{{ initial(chat.currentAssistant().name) }}</template>
          </span>
          <span class="chat-assistant-name">{{ chat.currentAssistant().name }}</span>
          <span>▾</span>
        </button>
        <md-icon-button class="chat-side-close" aria-label="收起" title="收起" @click="chat.sideOpen = false; chat.closeAssistantMenu()">×</md-icon-button>
        <div v-if="chat.assistantMenuOpen" class="chat-assistant-menu">
          <div
            v-for="a in chat.assistants"
            :key="a.id"
            class="chat-assistant-item"
            :class="{ 'is-active': a.id === chat.currentAssistantId }"
            @click="chat.switchAssistant(a.id)"
          >
            <span class="chat-assistant-avatar">
              <img v-if="a.avatar" :src="chat.fileUrl(a.avatar)" alt="" />
              <template v-else>{{ initial(a.name) }}</template>
            </span>
            <span class="chat-assistant-name">{{ a.name }}</span>
            <span class="chat-assistant-count">
              {{ chat.index.filter((c) => c.assistantId === a.id).length }} 条
            </span>
          </div>
          <md-text-button type="button" class="chat-assistant-new" @click="chat.closeAssistantMenu(); chat.openAssistantPanel()">
            + 新助理
          </md-text-button>
        </div>
      </div>
      <div class="chat-side-head-row">
        <md-outlined-button
          type="button"
          class="chat-new"
          :disabled="chat.locked() || chat.index.length >= CONVERSATION_LIMIT"
          :title="chat.index.length >= CONVERSATION_LIMIT ? '会话太多了，删掉一些再新建' : '新对话'"
          @click="chat.createConversation()"
        >
          + 新对话
        </md-outlined-button>
      </div>
    </div>
    <div class="chat-side-list">
      <div
        v-for="item in chat.index.filter((c) => c.assistantId === chat.currentAssistantId)"
        :key="item.id"
        class="chat-side-item"
        :class="{ 'is-active': item.id === chat.currentId }"
        @click="chat.switchConversation(item.id)"
      >
        <input
          v-if="chat.renamingId === item.id"
          class="chat-rename"
          :value="item.title"
          :ref="(el) => el && (el.focus(), el.select())"
          @input="renameDraft = $event.target.value"
          @keydown.enter.prevent="chat.commitRename(item.id, renameDraft)"
          @keydown.escape.prevent="chat.cancelRename()"
          @blur="chat.renamingId === item.id && chat.commitRename(item.id, renameDraft)"
          @click.stop
        />
        <span v-else class="chat-side-item-title" :title="item.title" @dblclick.stop="renameDraft = item.title; chat.beginRename(item.id)">
          {{ item.title }}
        </span>
        <button
          type="button"
          class="chat-side-item-del"
          :class="{ 'is-armed': chat.armedId === item.id }"
          :title="'删除对话'"
          @click.stop="chat.armDelete(item.id)"
        >
          {{ chat.armedId === item.id ? '确认删除？' : '×' }}
        </button>
      </div>
    </div>
  </aside>
</template>
