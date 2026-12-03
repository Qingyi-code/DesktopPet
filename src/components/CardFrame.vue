<template>
  <div class="dp-card">
    <div class="dp-card-body">
      <slot />
    </div>
  </div>
</template>

<style>
.dp-card {
  height: 100%;
  width: 100%;
  padding: 10px;
  border-radius: var(--dp-shape-radius-md);
  background: var(--dp-color-surface-container);
  overflow: hidden;
  transition: background 140ms ease;
}

.dp-card:hover {
  background: var(--dp-color-surface-container-high);
}

.dp-card-body {
  height: 100%;
  overflow: hidden;
  position: relative;
}
</style>
