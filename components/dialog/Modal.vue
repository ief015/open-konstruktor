<template>
  <div
    class="fixed inset-0 z-40 bg-black bg-opacity-25 backdrop-blur-sm"
    style="backdrop-filter: blur(4px)"
  >
    <div
      class="fixed inset-0 flex items-center justify-center"
      @mousedown="$emit('click-outside')"
    >
      <div
        class="bg-neutral-600 p-4 rounded max-w-[80vw] max-h-[80vh] overflow-auto modal-border"
        @mousedown.stop
      >
        <slot />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
defineEmits<{
  'click-outside': [];
}>();
</script>

<style scoped>
.modal-border {
  border: 1px solid #262626;
}
</style>
