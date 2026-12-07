import type { CircuitSimulationFactories } from '@/circuits';
import type { MenuBarItem } from '@/components/menu/bar.vue';

function mapLoaderToMenuItem(loader: CircuitSimulationFactories): MenuBarItem {
  if ('items' in loader) {
    return {
      label: loader.category,
      items: loader.items.map((item) => ({
        id: `level/${item.key}`,
        label: item.label || item.key,
      })),
    };
  } else if ('children' in loader) {
    return {
      label: loader.category,
      items: loader.children.map(mapLoaderToMenuItem),
    };
  }
  throw new Error('Invalid loader structure');
}

export function useMenuItems() {
  const { loaders } = useCircuitLoaders();
  const clipboard = inject<ReturnType<typeof useClipboard>>('clipboard');
  const selection = useSelection();
  const circuitSimulation = injectCircuitSimulationOptional();
  const isRunning = computed(
    () => circuitSimulation.value?.isRunning.value ?? false,
  );
  const fieldGraph = computed(() => circuitSimulation.value?.field ?? null);
  const history = computed(() => fieldGraph.value?.history ?? null);
  const levelItems = computed((): MenuBarItem[] =>
    loaders.map(mapLoaderToMenuItem),
  );
  const debugFlags = useDebugFlags();
  const items = computed((): MenuBarItem[] => [
    {
      id: 'file',
      label: 'File',
      items: [
        { id: 'file/import', label: 'Import', disabled: !fieldGraph.value },
        { id: 'file/export', label: 'Export', disabled: !fieldGraph.value },
        'divider',
        { id: 'file/copy-url', label: 'Copy URL', disabled: !fieldGraph.value },
        'divider',
        {
          label: 'Saved Designs',
          items: [
            { id: 'file/import-designs', label: 'Import Designs' },
            { id: 'file/export-designs', label: 'Export Designs' },
          ],
        },
        {
          label: 'Snippets',
          items: [
            { id: 'file/import-snippets', label: 'Import Snippets' },
            { id: 'file/export-snippets', label: 'Export Snippets' },
          ],
        },
      ],
    },
    {
      id: 'edit',
      label: 'Edit',
      items: [
        {
          id: 'edit/undo',
          label: 'Undo',
          disabled: isRunning.value || !history.value?.canUndo.value,
        },
        {
          id: 'edit/redo',
          label: 'Redo',
          disabled: isRunning.value || !history.value?.canRedo.value,
        },
        'divider',
        {
          id: 'edit/cut',
          label: 'Cut',
          disabled: isRunning.value || !selection.bounds.value,
        },
        { id: 'edit/copy', label: 'Copy', disabled: !selection.bounds.value },
        {
          id: 'edit/paste',
          label: 'Paste',
          disabled:
            isRunning.value || !clipboard || clipboard.text.value.length === 0,
        },
        {
          id: 'edit/delete',
          label: 'Delete',
          disabled: isRunning.value || !selection.bounds.value,
        },
        'divider',
        {
          id: 'edit/duplicate',
          label: 'Duplicate',
          disabled: !fieldGraph.value,
        },
        'divider',
        {
          id: 'edit/clear-probes',
          label: 'Clear All Probes',
          disabled: isRunning.value || !fieldGraph.value,
        },
        'divider',
        {
          id: 'edit/clear',
          label: 'Clear',
          disabled: isRunning.value || !fieldGraph.value,
        },
      ],
    },
    {
      id: 'view',
      label: 'View',
      items: [
        { id: 'view/reset', label: 'Center', disabled: !fieldGraph.value },
        'divider',
        { id: 'view/zoom-in', label: 'Zoom In', disabled: !fieldGraph.value },
        { id: 'view/zoom-out', label: 'Zoom Out', disabled: !fieldGraph.value },
        {
          id: 'view/zoom-reset',
          label: 'Reset Zoom',
          disabled: !fieldGraph.value,
        },
        'divider',
        {
          id: 'view/debug',
          label: 'Debug',
          items: [
            {
              id: 'view/debug/show',
              label: debugFlags.show.value ? 'Hide Debug' : 'Show Debug',
            },
            {
              id: 'view/debug/flags',
              label: 'Options',
            },
          ],
        },
      ],
    },
    {
      id: 'levels',
      label: 'Levels',
      items: levelItems.value,
    },
  ]);
  return {
    items,
  };
}
