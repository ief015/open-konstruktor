export default function useDebugFlags() {
  const show = useLocalStorage('debug-show', true);
  const flags = useLocalStorage(
    'debug-flags',
    {
      mouse: {
        showCanvasPosition: false,
        showGridPosition: false,
      },
      layers: {
        showDataAtMouse: false,
      },
      view: {
        showGridSize: false,
        showPosition: false,
        showBounds: false,
      },
      profiling: {
        showRenderTime: true,
        showStepsPerSecond: true,
      },
    },
    { deep: true },
  );
  return {
    show,
    flags,
  };
}
