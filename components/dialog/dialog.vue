<template>
  <DialogModal
    :class="isOpen ? 'block' : 'hidden'"
    @click-outside="onClickOutside"
  >
    <div class="flex flex-col gap-4">
      <slot name="header">
        <div class="flex flex-row justify-between">
          <slot name="title">
            <span
              class="text-base font-semibold cursor-default"
              :class="titleClass"
              :style="titleStyle"
            >
              {{ title ?? '' }}
            </span>
          </slot>
          <slot name="close" :showing="showCloseBtn">
            <div
              v-if="showCloseBtn"
              class="hover:opacity-60 w-6 h-6 cursor-pointer flex justify-center items-center"
              @click="hide"
            >
              <span class="text-xl select-none">&times;</span>
            </div>
          </slot>
        </div>
      </slot>
      <slot />
      <div v-if="!noActions" class="flex flex-row justify-end gap-2">
        <slot name="actions">
          <slot name="prepend-actions" />
          <button
            v-if="!!btnOk"
            :disabled="disableOk"
            @click="onOk"
            class="min-w-16"
          >
            {{ btnOkLabel }}
          </button>
          <button
            v-if="!!btnCancel"
            :disabled="disableCancel"
            @click="onCancel"
            class="min-w-16"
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

const canClickOutside = ref(false);
useTimeoutFn(() => {
  canClickOutside.value = true;
}, props.persistenceTimeout);

const isOpen = defineModel<boolean>({
  default: false,
});

const showCloseBtn = computed((): boolean => {
  return props.closeBtn ?? !props.persistent;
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
    emit('show');
  } else {
    emit('hide');
  }
});

useEventListener(
  'keydown',
  (e: KeyboardEvent) => {
    if (!isOpen.value) return;
    e.stopImmediatePropagation();
    e.stopPropagation();
    switch (e.key) {
      case 'Escape':
        if (!props.persistent) {
          hide();
        }
        break;
      case 'Enter':
        if (!props.disableOk) {
          onOk();
        }
        break;
    }
  },
  { capture: true },
);

useEventListener(
  'keypress',
  (e: KeyboardEvent) => {
    if (!isOpen.value) return;
    e.stopImmediatePropagation();
    e.stopPropagation();
  },
  { capture: true },
);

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
