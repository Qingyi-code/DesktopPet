<script setup>
import { ref } from 'vue'
import { CONVERSATION_LIMIT } from './chat-core.js'

defineProps({ chat: { type: Object, required: true } })

// 重命名草稿：同一时刻只有一个会话在改名
const renameDraft = ref('')
</script>

<template>
  <aside class="chat-side" :class="{ 'is-open': chat.sideOpen }">
    <div class="chat-side-head">
      <button
        type="button"
        class="chat-new"
        :disabled="chat.locked() || chat.index.length >= CONVERSATION_LIMIT"
        :title="chat.index.length >= CONVERSATION_LIMIT ? '会话太多了，删掉一些再新建' : '新对话'"
        @click="chat.createConversation()"
      >
        + 新对话
      </button>
    </div>
    <div class="chat-side-list">
      <div
        v-for="item in chat.index"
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
