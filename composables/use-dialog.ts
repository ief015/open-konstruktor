import type { InputHTMLAttributes, InputTypeHTMLAttribute } from 'vue';

export type PromptInfo<TValue = any> = {
  type: InputTypeHTMLAttribute;
  model?: TValue;
  label?: string;
  labelInline?: string;
  required?: boolean;
  inputProps?: any;
};

export type DialogInfo<TData = any> = {
  /**
   * Unique dialog identifier.
   */
  id: UUID;
  /**
   * Dialog title.
   */
  title: string;
  /**
   * Dialog body. Can be a string or a Vue component.
   */
  body: string | Component;
  persistent: boolean;
  ok: boolean | string;
  cancel: boolean | string;
  prompt?: PromptInfo<TData> | PromptInfo[];
  onOk?: (data?: TData) => any;
  onCancel?: () => any;
  onHide?: () => any;
};

export type DialogInfoInit = Omit<DialogInfo, 'id'>;

const dialogs = ref<DialogInfo[]>([]);
const anyOpen = computed(() => dialogs.value.length > 0);

const InitDefaults: DialogInfoInit = {
  title: '',
  body: '',
  persistent: false,
  ok: true,
  cancel: true,
};

function toDialogId(dialog: DialogInfo | DialogInfo['id']): DialogInfo['id'] {
  if (typeof dialog === 'string') {
    return dialog;
  }
  return dialog.id;
}

function toDialog(
  dialog: DialogInfo | DialogInfo['id'],
): DialogInfo | undefined {
  if (typeof dialog === 'string') {
    return dialogs.value.find((d) => d.id === dialog);
  }
  return dialog;
}

function findIndex(dialog: DialogInfo | DialogInfo['id']): number {
  dialog = toDialogId(dialog);
  return dialogs.value.findIndex((d) => d.id === dialog);
}

function emitHide(dialog: DialogInfo | DialogInfo['id']) {
  const d = toDialog(dialog);
  d?.onHide?.();
}

export function useDialog() {
  function create(init: Partial<DialogInfoInit>): DialogInfo {
    const id = generateUUID();
    const info: DialogInfo = {
      id,
      ...InitDefaults,
      ...init,
    };
    if (info.prompt) {
      info.prompt = reactive(structuredClone(info.prompt));
    }
    dialogs.value.push(info);
    return info;
  }

  function close(dialog: DialogInfo | DialogInfo['id']) {
    const d = toDialog(dialog);
    const idx = findIndex(dialog);
    if (idx !== -1) {
      dialogs.value.splice(idx, 1);
    }
    if (d) {
      emitHide(d);
    }
  }

  function closeAll() {
    // close in LIFO order in case of dependency between dialogs
    while (dialogs.value.length > 0) {
      const dialog = dialogs.value.pop();
      if (dialog) {
        emitHide(dialog);
      }
    }
  }

  function alert(body: string, title?: string): DialogInfo {
    return create({
      title,
      body,
      ok: true,
      cancel: false,
    });
  }

  function confirm(
    body: string,
    title?: string,
    ok?: string,
    cancel?: string,
  ): Promise<boolean> {
    return new Promise((resolve) => {
      let resolved = false;
      const doResolve = (result: boolean) => {
        if (!resolved) {
          resolved = true;
          resolve(result);
        }
      };
      create({
        title: title || 'Confirm',
        body,
        ok: ok || true,
        cancel: cancel || true,
        persistent: true,
        onOk: () => doResolve(true),
        onCancel: () => doResolve(false),
        onHide: () => doResolve(false),
      });
    });
  }

  return {
    create,
    close,
    closeAll,
    alert,
    confirm,
    dialogs,
    anyOpen,
  };
}
