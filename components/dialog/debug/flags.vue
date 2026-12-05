<template>
  <Dialog v-model="model" :title :btn-ok="false" btn-cancel="Close">
    <slot name="before-flags" />
    <div class="flex flex-col gap-2 w-[400px]">
      <slot name="prepend-flags" />
      <label>
        <input type="checkbox" v-model="debug.show.value" />
        Show Debug Mode
      </label>
      <div
        class="bg-neutral-700 border border-solid border-neutral-500 rounded overflow-hidden"
      >
        <div class="flex flex-col gap-2 overflow-y-auto max-h-[250px] p-2">
          <div>Layers</div>
          <label>
            <input
              type="checkbox"
              v-model="debug.flags.value.layers.showDataAtMouse"
            />
            Show Data at Mouse
          </label>
          <div>Mouse</div>
          <label>
            <input
              type="checkbox"
              v-model="debug.flags.value.mouse.showCanvasPosition"
            />
            Show Canvas Position
          </label>
          <label>
            <input
              type="checkbox"
              v-model="debug.flags.value.mouse.showGridPosition"
            />
            Show Grid Position
          </label>
          <div>Profiling</div>
          <label>
            <input
              type="checkbox"
              v-model="debug.flags.value.profiling.showRenderTime"
            />
            Show Render Time
          </label>
          <label>
            <input
              type="checkbox"
              v-model="debug.flags.value.profiling.showStepsPerSecond"
            />
            Show Steps Per Second
          </label>
          <div>View</div>
          <label>
            <input
              type="checkbox"
              v-model="debug.flags.value.view.showBounds"
            />
            Show Bounds
          </label>
          <label>
            <input
              type="checkbox"
              v-model="debug.flags.value.view.showGridSize"
            />
            Show Grid Size
          </label>
          <label>
            <input
              type="checkbox"
              v-model="debug.flags.value.view.showPosition"
            />
            Show View Position
          </label>
        </div>
      </div>
      <slot name="append-flags" />
    </div>
    <slot name="after-flags" />
    <template #prepend-actions>
      <slot name="prepend-actions" />
    </template>
    <template #append-actions>
      <slot name="append-actions" />
    </template>
  </Dialog>
</template>

<script setup lang="ts">
const model = defineModel<boolean>({ default: true });

const props = withDefaults(
  defineProps<{
    title?: string;
  }>(),
  {
    title: 'Debug Flags',
  },
);

const debug = useDebugFlags();
</script>
