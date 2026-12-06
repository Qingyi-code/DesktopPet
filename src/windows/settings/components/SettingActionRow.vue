<script setup lang="ts">
import SettingRow from '../layout/SettingRow.vue'

withDefaults(
  defineProps<{
    label: string
    comment?: string
    disabled?: boolean
    size?: 'xs' | 'sm' | 'md' | 'lg'
    actionLabel: string
    tone?: 'text' | 'outlined' | 'filled'
  }>(),
  { disabled: false, size: 'md', tone: 'text' }
)

const emit = defineEmits<{ click: [] }>()
</script>

<template>
  <SettingRow :label="label" :comment="comment" :size="size">
    <slot v-if="$slots.action" name="action" />
    <component
      v-else
      :is="`md-${tone}-button`"
      :disabled="disabled"
      @click="emit('click')"
    >{{ actionLabel }}</component>
  </SettingRow>
</template>
