<template>
  <md-dialog :open="open" @cancel="emit('cancel')" @closed="emit('closed')">
    <div slot="headline"><slot name="headline" /></div>
    <div slot="content"><slot /></div>
    <div slot="actions"><slot name="actions" /></div>
  </md-dialog>
</template>

<script setup lang="ts">
defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  cancel: []
  closed: []
}>()
</script>
