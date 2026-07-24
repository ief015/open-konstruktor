<template>
  <DialogModal
    :class="isOpen ? 'block' : 'hidden'"
    @click-outside="onClickOutside"
  >
    <div class="flex flex-col gap-4">
      <slot name="header">
        <div class="flex flex-row justify-between items-center">
          <slot name="title">
            <span
              class="text-base font-bold"
              :class="titleClass"
              :style="titleStyle"
            >
              {{ title ?? '' }}
            </span>
          </slot>
          <slot name="close">
            <button
              v-if="
                props.closeBtn ||
                (!props.persistent && props.closeBtn !== false)
              "
              @click="hide"
              class="text-lg font-bold"
            >
              ×
            </button>
          </slot>
        </div>
      </slot>
      <slot />
      <div v-if="!noActions" class="flex flex-row justify-end gap-2">
        <slot name="actions">
          <slot name="prepend-actions" />
          <button v-if="!!btnOk" :disabled="disableOk" @click="onOk">
            {{ btnOkLabel }}
          </button>
          <button
            v-if="!!btnCancel"
            :disabled="disableCancel"
            @click="onCancel"
          >
            {{ btnCancelLabel }}
          </button>
          <slot name="append-actions" />
        </slot>
      </div>
    </div>
  </DialogModal>
</template>

<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    startOpen?: boolean;
    title?: string;
    titleClass?: string;
    titleStyle?: string;
    btnOk?: boolean | string;
    btnCancel?: boolean | string;
    disableOk?: boolean;
    disableCancel?: boolean;
    closeBtn?: boolean | undefined;
    persistent?: boolean;
    persistenceTimeout?: number;
    noActions?: boolean;
  }>(),
  {
    btnOk: true,
    btnCancel: true,
    closeBtn: undefined,
    persistenceTimeout: 500,
  },
);

const toolbox = useToolbox();

const canClickOutside = ref(false);
useTimeoutFn(() => {
  canClickOutside.value = true;
}, props.persistenceTimeout);

const isOpen = defineModel<boolean>({
  default: false,
});

const emit = defineEmits<{
  show: [void];
  hide: [void];
  cancel: [void];
  ok: [void];
}>();

const btnOkLabel = computed(() => {
  if (typeof props.btnOk === 'string') {
    return props.btnOk;
  }
  return 'OK';
});

const btnCancelLabel = computed(() => {
  if (typeof props.btnCancel === 'string') {
    return props.btnCancel;
  }
  return 'Cancel';
});

function show() {
  isOpen.value = true;
}

function hide() {
  isOpen.value = false;
}

function toggle() {
  isOpen.value = !isOpen.value;
}

function onOk() {
  emit('ok');
  hide();
}

function onCancel() {
  emit('cancel');
  hide();
}

function onClickOutside() {
  if (!props.persistent && canClickOutside.value) {
    hide();
  }
}

watch(isOpen, (opened) => {
  if (opened) {
    toolbox.ignoreKeyShortcuts.value = true;
    emit('show');
  } else {
    // FIXME: nested dialogs will cause this to re-enable shortcuts too early
    toolbox.ignoreKeyShortcuts.value = false;
    emit('hide');
  }
});

onMounted(() => {
  if (props.startOpen) {
    show();
  }
});

defineExpose({
  show,
  hide,
  toggle,
});
</script>
