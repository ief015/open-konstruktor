<template>
  <Dialog
    v-for="dialog of dialogs"
    :key="dialog.id"
    :title="dialog.title"
    :btn-ok="dialog.ok"
    :btn-cancel="dialog.cancel"
    :persistent="dialog.persistent"
    :disable-ok="checkDisableOk(dialog)"
    @ok="onOk(dialog)"
    @cancel="onCancel(dialog)"
    @hide="onHide(dialog)"
    start-open
  >
    <template v-if="dialog.body">
      <div v-if="typeof dialog.body === 'string'">
        {{ dialog.body }}
      </div>
      <component v-else :is="dialog.body" />
    </template>
    <div
      v-for="(prompt, idx) in dialog.prompt
        ? Array.isArray(dialog.prompt)
          ? dialog.prompt
          : [dialog.prompt]
        : []"
      :key="idx"
    >
      <label v-if="prompt.label" :for="`prompt-${dialog.id}-${idx}`">
        {{ prompt.label }}
        <span v-if="prompt.required" class="text-red-500">*</span>
      </label>
      <br />
      <input
        v-bind="prompt.inputProps"
        v-model="prompt.model"
        :id="`prompt-${dialog.id}-${idx}`"
        :type="prompt.type"
        :required="prompt.required"
      />
    </div>
  </Dialog>
</template>

<script setup lang="ts">
const { dialogs, close } = useDialog();

function checkDisableOk(dialog: DialogInfo): boolean {
  if (!dialog.prompt) return false;
  if (Array.isArray(dialog.prompt)) {
    return dialog.prompt.some((p) => p.required && !p.model);
  }
  return !!(dialog.prompt.required && !dialog.prompt.model);
}

function onOk(dialog: DialogInfo) {
  const data = Array.isArray(dialog.prompt)
    ? dialog.prompt.map((p) => p.model)
    : dialog.prompt?.model;
  dialog.onOk?.(data);
  close(dialog);
}

function onCancel(dialog: DialogInfo) {
  dialog.onCancel?.();
  close(dialog);
}

function onHide(dialog: DialogInfo) {
  close(dialog);
}
</script>
