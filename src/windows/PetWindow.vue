<template>
  <div class="pet-root">
    <img class="pet-image" :src="idleUrl" alt="" draggable="false" />
  </div>
</template>

<script setup lang="ts">
import idleUrl from '../assets/pet/idle.svg'
</script>

<style>
html,
body,
#app {
  margin: 0;
  background: transparent;
  overflow: hidden;
  user-select: none;
  -webkit-user-select: none;
}

.pet-root {
  width: 100vw;
  height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
}

.pet-image {
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
}
</style>
