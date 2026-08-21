<template>
  <div class="relative w-full h-full">
    <canvas ref="canvas" class="absolute w-full h-full">
      Your browser must support the canvas tag.
    </canvas>
    <div class="absolute w-full h-full pointer-events-none select-none">
      <div class="flex flex-col justify-end w-full h-full">
        <div
          class="font-georgia12 text-[12px] text-black m-1"
          v-html="debugMsg"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { FieldGraph } from '@/simulation';
import type { GraphLayer, Point, ProbeInfo } from '@/simulation';
import { useMenuBarListener } from '@/components/menu/bar-app-events';
import { BackgroundGridRenderer } from '@/render/BackgroundGridRenderer';
import {
  FieldRenderer,
  type FieldGraphTileRenderBounds,
} from '@/render/FieldRenderer';
import {
  TILE_SIZE,
  DEFAULT_VIEW_SCALE,
  applyFieldViewTransform,
  canvasPointerPosition,
  clampViewPosition,
  computeResetViewPosition,
  computeTileViewport,
  computeViewBounds,
  mouseToGrid as mouseToGridCoord,
  scaleFromWheelDelta,
  stepViewScale,
  zoomAtPoint,
} from '@/utils/field-view';
import {
  dispatchFieldProbeAction,
  useFieldProbeActionListener,
} from '@/components/circuit/field-events';
import type { InputHTMLAttributes } from 'vue';

const canvas = useTemplateRef('canvas');
const canvasDirty = ref(false);
const canvasLayers = {
  background: document.createElement('canvas'),
  'silicon-tiles': document.createElement('canvas'),
  'silicon-hot': document.createElement('canvas'),
  'metal-tiles': document.createElement('canvas'),
  'metal-hot': document.createElement('canvas'),
  overlay: document.createElement('canvas'),
};

const gridRenderer = new BackgroundGridRenderer(canvasLayers['background']);
const fieldRenderer = new FieldRenderer().applyCanvases({
  metal: canvasLayers['metal-tiles'],
  silicon: canvasLayers['silicon-tiles'],
  metalHot: canvasLayers['metal-hot'],
  siliconHot: canvasLayers['silicon-hot'],
});
const selectionFieldRenderer = new FieldRenderer().setCanvas(
  canvasLayers['overlay'],
);

const dialog = useDialog();

const circuitSimulation = injectCircuitSimulation();
const {
  sim,
  network,
  circuitFactory,
  isRunning,
  stepsPerSecond,
  onStepAnim,
  field: fieldGraph,
} = toShallowRefs(circuitSimulation);
const {
  field,
  dimensions,
  history,
  resetVerificationResult,
  updateDesignScore,
} = toShallowRefs(fieldGraph);
const updateDesignScoreThrottled = useThrottleFn(
  updateDesignScore.value,
  500,
  true,
);

const { mode: toolBoxMode } = useToolbox();
const clipboard = inject<ReturnType<typeof useClipboard>>('clipboard');

const canvasWidth = ref(0);
const canvasHeight = ref(0);
const fieldWidth = computed(() => dimensions.value.columns * TILE_SIZE);
const fieldHeight = computed(() => dimensions.value.rows * TILE_SIZE);

const viewX = ref(0);
const viewY = ref(0);
const viewScale = ref(DEFAULT_VIEW_SCALE);
const viewBounds = computed(() =>
  computeViewBounds(
    fieldWidth.value,
    fieldHeight.value,
    canvasWidth.value,
    canvasHeight.value,
    viewScale.value,
  ),
);

const canvasMouseX = ref(0);
const canvasMouseY = ref(0);
const canvasMouseOutside = ref(true);

const coordMouseX = computed(
  () =>
    mouseToGridCoord(
      canvasMouseX.value,
      canvasMouseY.value,
      viewX.value,
      viewY.value,
      viewScale.value,
    )[0],
);
const coordMouseY = computed(
  () =>
    mouseToGridCoord(
      canvasMouseX.value,
      canvasMouseY.value,
      viewX.value,
      viewY.value,
      viewScale.value,
    )[1],
);
const isDrawing = ref(false);
const isPanning = ref(false);
let prevDrawingCoords: Point = [0, 0];

const showPinLabels = ref(true);

const perfRenderTime = ref(0);
const debugFlags = reactive({
  // TODO: UI to toggle debug flags?
  enabled: true,
  showMouseCanvasPosition: false,
  showMouseGridPosition: true,
  showLayersDataAtMouse: false,
  showGridSize: false,
  showViewPosition: false,
  showViewBounds: false,
  showRenderTime: true,
  showStepsPerSecond: true,
});
const debugMsg = computed(() => {
  if (!debugFlags.enabled) return '';
  const dbg: string[] = [];
  if (!canvasMouseOutside.value) {
    if (debugFlags.showMouseCanvasPosition) {
      const mouseX = canvasMouseX.value.toFixed(0);
      const mouseY = canvasMouseY.value.toFixed(0);
      dbg.push(`Mouse: [${mouseX}, ${mouseY}]`);
    }
    if (debugFlags.showMouseGridPosition) {
      const coordX = coordMouseX.value;
      const coordY = coordMouseY.value;
      dbg.push(`Coord: [${coordX}, ${coordY}]`);
    }
    if (debugFlags.showLayersDataAtMouse) {
      const layers = field.value?.getData()?.getLayers();
      if (layers) {
        const layersInfo = layers.map(
          (layer, idx) =>
            `${idx}:${layer[coordMouseX.value]?.[coordMouseY.value] ?? '?'}`,
        );
        dbg.push(`Layers: ${layersInfo.join(' ')}`);
      }
    }
  }
  if (debugFlags.showGridSize) {
    dbg.push(`Grid: [${dimensions.value.columns}, ${dimensions.value.rows}]`);
  }
  if (debugFlags.showViewPosition) {
    const panX = viewX.value.toFixed(0);
    const panY = viewY.value.toFixed(0);
    dbg.push(`View: [${panX}, ${panY}]`);
  }
  if (debugFlags.showViewBounds) {
    const { minX, minY, maxX, maxY } = viewBounds.value;
    dbg.push(`View Bounds: min=[${minX}, ${minY}] max=[${maxX}, ${maxY}]`);
  }
  if (debugFlags.showRenderTime) {
    dbg.push(`Last render ms: ${perfRenderTime.value.toFixed(2)}`);
  }
  if (debugFlags.showStepsPerSecond) {
    dbg.push(`Steps/s: ${stepsPerSecond.value.toFixed(2)}`);
  }
  return dbg.join('<br/>');
});

const queueAnimFuncs: Set<() => void> = new Set();

const {
  state: selectionState,
  start: selectionStart,
  end: selectionEnd,
  bounds: selectionBounds,
  translate: selectionTranslate,
  fieldGraph: selectionFieldGraph,
  isSnippet: selectionIsSnippet,
} = useSelection({ canvas, viewX, viewY });

function getTileViewport(): {
  left: number;
  top: number;
  right: number;
  bottom: number;
} {
  const { columns, rows } = dimensions.value;
  return computeTileViewport(
    viewX.value,
    viewY.value,
    canvasWidth.value,
    canvasHeight.value,
    viewScale.value,
    columns,
    rows,
  );
}

function renderBackground() {
  const [minCol, maxCol] = field.value.getMinMaxColumns();
  gridRenderer.applyDefinition({
    columns: dimensions.value.columns,
    rows: dimensions.value.rows,
    boundaryLeft: minCol,
    boundaryRight: dimensions.value.columns - maxCol,
  });
  gridRenderer.render({
    viewport: getTileViewport(),
    transform: {
      translateX: viewX.value,
      translateY: viewY.value,
      scale: viewScale.value,
    },
  });
  canvasDirty.value = true;
}

function renderField(bounds?: FieldGraphTileRenderBounds) {
  fieldRenderer.render({
    field: field.value,
    metal: true,
    silicon: true,
    bounds: bounds,
    transform: {
      translateX: viewX.value,
      translateY: viewY.value,
      scale: viewScale.value,
    },
  });
  canvasDirty.value = true;
}

function renderHot() {
  fieldRenderer.render({
    field: field.value,
    network: network.value,
    metalHot: true,
    siliconHot: true,
    transform: {
      translateX: viewX.value,
      translateY: viewY.value,
      scale: viewScale.value,
    },
  });
  canvasDirty.value = true;
}

function drawProbes(ctx: CanvasRenderingContext2D) {
  const probes = sim.value?.getProbes() ?? [];
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#000';
  for (const probe of probes) {
    const [x, y] = probe.layerPosition;
    const tx = x * TILE_SIZE + TILE_SIZE / 2 + 0.5;
    const ty = y * TILE_SIZE + TILE_SIZE / 2;
    ctx.fillStyle = '#88ffffee';
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx - 4, ty - 9);
    ctx.lineTo(tx + 4, ty - 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (probe.breakOnRise || probe.breakOnFall) {
      ctx.fillStyle = '#c00';
      ctx.beginPath();
      if (probe.breakOnRise && probe.breakOnFall) {
        ctx.rect(tx - 2, ty - 2 - 9, 4, 4);
      } else if (probe.breakOnFall) {
        ctx.moveTo(tx, ty - 6);
        ctx.lineTo(tx - 3, ty - 4 - 7);
        ctx.lineTo(tx + 3, ty - 4 - 7);
        ctx.closePath();
      } else if (probe.breakOnRise) {
        ctx.moveTo(tx, ty - 4 - 8);
        ctx.lineTo(tx - 3, ty - 7);
        ctx.lineTo(tx + 3, ty - 7);
        ctx.closePath();
      }
      ctx.fill();
      ctx.stroke();
    }
  }
}

function renderOverlay() {
  const ctx = canvasLayers['overlay'].getContext('2d');
  if (!ctx) throw new Error('Could not get overlay canvas context');
  const net = network.value;
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.save();
  applyFieldViewTransform(ctx, viewX.value, viewY.value, viewScale.value);
  // Draw pin labels
  if (showPinLabels.value) {
    ctx.fillStyle = '#000';
    ctx.font = '10px Georgia10';
    const pinNodes = net.getPinNodes();
    const textPadX = 3;
    for (let pid = 0; pid < pinNodes.length; pid++) {
      const [x, y] = field.value.getPinPoint(pid);
      const { label } = pinNodes[pid];
      const tx = x * TILE_SIZE + textPadX;
      const ty = y * TILE_SIZE + 10;
      const tw = TILE_SIZE * 3 - textPadX;
      ctx.fillText(label, tx, ty, tw);
    }
  }
  drawProbes(ctx);
  if (!isRunning.value) {
    // Draw selection box
    if (selectionStart.value && selectionEnd.value) {
      ctx.save();
      ctx.translate(0.5, 0.5);
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#fff';
      const [left, top, right, bottom] = selectionBounds.value ?? [0, 0, 0, 0];
      const [ox, oy] = selectionTranslate.value ?? [0, 0];
      const width = right - left + 1;
      const height = bottom - top + 1;
      ctx.translate(
        Math.round(left + ox) * TILE_SIZE,
        Math.round(top + oy) * TILE_SIZE,
      );
      ctx.strokeRect(0, 0, width * TILE_SIZE, height * TILE_SIZE);
      ctx.restore();
    }
    // Draw selection field tiles
    if (
      selectionFieldGraph.value &&
      (selectionState.value === 'dragging' ||
        selectionState.value === 'dragging-duplicate')
    ) {
      ctx.save();
      ctx.translate(1, 1);
      const [left, top] = selectionBounds.value ?? [0, 0];
      const [tx, ty] = selectionTranslate.value ?? [0, 0];
      ctx.translate(
        Math.floor((left + tx) * TILE_SIZE),
        Math.floor((top + ty) * TILE_SIZE),
      );
      selectionFieldRenderer.render({
        field: selectionFieldGraph.value,
        metal: true,
        silicon: true,
        noClear: true,
      });
      ctx.restore();
    }
  }
  ctx.restore();
  canvasDirty.value = true;
}

async function renderAll() {
  await fieldRenderer.yieldSpritesheet();
  renderBackground();
  renderField();
  renderHot();
  renderOverlay();
}

function draw(mode: ToolboxMode, coordA: Point, coordB: Point) {
  switch (mode) {
    default:
    case 'none':
      return;
    case 'draw-metal':
      field.value.draw('metal', coordA, coordB);
      break;
    case 'draw-p-silicon':
      field.value.draw('p-silicon', coordA, coordB);
      break;
    case 'draw-n-silicon':
      field.value.draw('n-silicon', coordA, coordB);
      break;
    case 'draw-via':
      field.value.draw('via', coordA, coordB);
      break;
    case 'erase':
      field.value.erase(['metal', 'silicon', 'via'], coordA, coordB);
      break;
    case 'erase-metal':
      field.value.erase('metal', coordA, coordB);
      break;
    case 'erase-silicon':
      field.value.erase('silicon', coordA, coordB);
      break;
    case 'erase-via':
      field.value.erase('via', coordA, coordB);
      break;
    case 'erase-gate':
      field.value.erase('gate', coordA, coordB);
      break;
  }
  updateDesignScoreThrottled();
  resetVerificationResult.value();
  const bounds: FieldGraphTileRenderBounds = [
    Math.min(coordA[0], coordB[0]),
    Math.min(coordA[1], coordB[1]),
    Math.max(coordA[0], coordB[0]),
    Math.max(coordA[1], coordB[1]),
  ];
  queueAnimFuncs.add(() => renderField(bounds));
}

function toggleProbe(coord: Point, layer?: GraphLayer, openOptions?: boolean) {
  if (!sim.value) return;
  if (!field.value.isInBounds(coord)) return;
  const existing = sim.value.getProbesAt(coord, layer);
  if (existing.length) {
    for (const probe of existing) {
      sim.value.removeProbe(probe);
    }
    dispatchFieldProbeAction('removed', existing);
  } else {
    const probe = sim.value.addProbeAt(coord, layer);
    dispatchFieldProbeAction('added', [probe]);
    if (openOptions) {
      dialog.create({
        title: 'Label Probe',
        prompt: [
          {
            type: 'text',
            model: probe.label,
            required: true,
            label: 'Name',
            inputProps: {
              maxlength: 30,
              autofocus: true,
            } as InputHTMLAttributes,
          },
          {
            type: 'checkbox',
            model: probe.breakOnRise,
            labelInline: 'Pause on Rise',
          },
          {
            type: 'checkbox',
            model: probe.breakOnFall,
            labelInline: 'Pause on Fall',
          },
        ],
        onOk([label, breakOnRise, breakOnFall]) {
          probe.label = String(label);
          probe.breakOnRise = Boolean(breakOnRise);
          probe.breakOnFall = Boolean(breakOnFall);
          dispatchFieldProbeAction('updated', [probe]);
        },
      });
    }
  }
  queueAnimFuncs.add(renderOverlay);
}

function clearProbes(silent: boolean = false) {
  if (!sim.value) return;
  const probes = sim.value.getProbes() as ProbeInfo[];
  sim.value.clearProbes();
  if (!silent) {
    dispatchFieldProbeAction('removed', probes);
  }
}

function clear() {
  if (isRunning.value) return;
  field.value.clearRect(
    [0, 0],
    [dimensions.value.columns, dimensions.value.rows],
    {
      enforceBounds: true,
    },
  );
  clearProbes();
  updateDesignScore.value();
  resetVerificationResult.value();
  queueAnimFuncs.add(renderAll);
  history.value.push();
}

function panView(dx: number, dy: number) {
  const [x, y] = clampViewPosition(
    viewX.value + dx,
    viewY.value + dy,
    viewBounds.value,
  );
  viewX.value = x;
  viewY.value = y;
  queueAnimFuncs.add(renderAll);
}

function resetView() {
  const [x, y] = computeResetViewPosition(
    fieldWidth.value,
    fieldHeight.value,
    canvasWidth.value,
    canvasHeight.value,
    viewScale.value,
    viewBounds.value,
  );
  viewX.value = x;
  viewY.value = y;
}

function resetViewZoom() {
  viewScale.value = DEFAULT_VIEW_SCALE;
  resetView();
}

function zoomView(newScale: number, anchorX: number, anchorY: number) {
  const zoomed = zoomAtPoint(
    viewX.value,
    viewY.value,
    viewScale.value,
    anchorX,
    anchorY,
    newScale,
  );
  if (
    zoomed.viewScale === viewScale.value &&
    zoomed.viewX === viewX.value &&
    zoomed.viewY === viewY.value
  ) {
    return;
  }
  viewScale.value = zoomed.viewScale;
  const [x, y] = clampViewPosition(
    zoomed.viewX,
    zoomed.viewY,
    viewBounds.value,
  );
  viewX.value = x;
  viewY.value = y;
  queueAnimFuncs.add(renderAll);
}

function updateCanvasSizes() {
  if (!canvas.value) return;
  const { clientWidth, clientHeight } = canvas.value;
  canvasWidth.value = Math.trunc(clientWidth);
  canvasHeight.value = Math.trunc(clientHeight);
  canvas.value.width = canvasWidth.value;
  canvas.value.height = canvasHeight.value;
  for (const canvas of Object.values(canvasLayers)) {
    if (!canvas) continue;
    canvas.width = canvasWidth.value;
    canvas.height = canvasHeight.value;
  }
}

function mouseToGrid(mx: number, my: number): Point {
  if (!canvas.value) return [0, 0];
  return mouseToGridCoord(mx, my, viewX.value, viewY.value, viewScale.value);
}

function clampCoords(coord: Point): Point {
  const { rows } = dimensions.value;
  const [min, max] = field.value.getMinMaxColumns();
  const [x, y] = coord;
  return [Math.max(min, Math.min(max, x)), Math.max(0, Math.min(rows - 1, y))];
}

function pointerCoords(e: { clientX: number; clientY: number }): Point {
  if (!canvas.value) return [0, 0];
  return canvasPointerPosition(canvas.value, e.clientX, e.clientY);
}

function startDraw(e: MouseEvent) {
  const [px, py] = pointerCoords(e);
  const mouseCoords = mouseToGrid(px, py);
  isDrawing.value = true;
  prevDrawingCoords = mouseCoords;
  draw(toolBoxMode.value, prevDrawingCoords, prevDrawingCoords);
}

function endDraw(e: MouseEvent) {
  if (!isDrawing.value) return;
  isDrawing.value = false;
  history.value.push();
}

function startPan(e: MouseEvent) {
  isPanning.value = true;
}

function endPan(e: MouseEvent) {
  isPanning.value = false;
}

function startSelection(e: MouseEvent) {
  if (
    selectionState.value === 'dragging' ||
    selectionState.value === 'dragging-duplicate'
  )
    return;
  const mouseCoords = mouseToGrid(...pointerCoords(e));
  if (coordInSelection(mouseCoords)) {
    const [left, top, right, bottom] = selectionBounds.value!;
    const start: Point = [left, top];
    const end: Point = [right, bottom];
    if (!e.shiftKey) {
      field.value.clearRect(start, end, { enforceBounds: true });
      selectionState.value = 'dragging';
    } else {
      selectionState.value = 'dragging-duplicate';
    }
    queueAnimFuncs.add(renderField);
    queueAnimFuncs.add(renderOverlay);
  } else {
    selectionStart.value = clampCoords(mouseCoords);
    selectionEnd.value = clampCoords(mouseCoords);
    selectionTranslate.value = [0, 0];
    selectionState.value = 'selecting';
  }
}

function clearSelection() {
  selectionStart.value = undefined;
  selectionEnd.value = undefined;
  selectionTranslate.value = undefined;
  selectionFieldGraph.value = undefined;
  selectionIsSnippet.value = false;
  selectionState.value = undefined;
  updateDesignScoreThrottled();
  resetVerificationResult.value();
}

function endSelection() {
  switch (selectionState.value) {
    case 'selecting': {
      const [left, top, right, bottom] = selectionBounds.value!;
      const start: Point = [left, top];
      const end: Point = [right, bottom];
      selectionFieldGraph.value = field.value.copy(start, end, {
        enforceBounds: true,
      });
      selectionState.value = 'selected';
      break;
    }
    case 'selected': {
      clearSelection();
      break;
    }
    case 'dragging':
    case 'dragging-duplicate': {
      const lastState = selectionState.value;
      selectionState.value = undefined;
      if (
        selectionFieldGraph.value &&
        selectionBounds.value &&
        !isRunning.value
      ) {
        const [left, top, right, bottom] = selectionBounds.value;
        const [ox, oy] = selectionTranslate.value ?? [0, 0];
        const pasteStart: Point = [Math.round(left + ox), Math.round(top + oy)];
        const pasteEnd: Point = [
          Math.round(right + ox),
          Math.round(bottom + oy),
        ];
        const success = field.value.paste(
          pasteStart,
          selectionFieldGraph.value,
        );
        if (success) {
          selectionState.value = 'selected';
          selectionStart.value = clampCoords(pasteStart);
          selectionEnd.value = clampCoords(pasteEnd);
          selectionIsSnippet.value = false;
          selectionTranslate.value = [0, 0];
          selectionFieldGraph.value = field.value.copy(pasteStart, pasteEnd, {
            enforceBounds: true,
          });
        } else {
          if (selectionIsSnippet.value) {
            // Continue dragging the snippet
            selectionState.value = lastState;
          } else {
            // Force the selection back to its original position
            if (lastState === 'dragging') {
              field.value.paste([left, top], selectionFieldGraph.value, {
                overwrite: true,
              });
            }
            selectionTranslate.value = [0, 0];
          }
        }
        updateDesignScoreThrottled();
        resetVerificationResult.value();
        history.value.push();
        queueAnimFuncs.add(renderField);
      } else {
        clearSelection();
      }
      break;
    }
  }
}

function deleteSelection() {
  if (isRunning.value) return;
  if (!selectionBounds.value) return;
  const [left, top, right, bottom] = selectionBounds.value!;
  const start: Point = [left, top];
  const end: Point = [right, bottom];
  if (
    selectionState.value === 'selecting' ||
    selectionState.value === 'selected'
  ) {
    field.value.clearRect(start, end, { enforceBounds: true });
  }
  selectionFieldGraph.value = undefined;
  endSelection();
  queueAnimFuncs.add(renderField);
  queueAnimFuncs.add(renderOverlay);
  history.value.push();
}

function undo() {
  if (isRunning.value) return;
  history.value.undo();
  updateDesignScore.value();
  resetVerificationResult.value();
  queueAnimFuncs.add(renderAll);
}

function redo() {
  if (isRunning.value) return;
  history.value.redo();
  updateDesignScore.value();
  resetVerificationResult.value();
  queueAnimFuncs.add(renderAll);
}

function coordInSelection(coord: Point) {
  const [x, y] = coord;
  if (!selectionBounds.value) return false;
  const [left, top, right, bottom] = selectionBounds.value;
  return x >= left && x <= right && y >= top && y <= bottom;
}

function cutSelectionToClipboard() {
  if (isRunning.value) return;
  if (!selectionFieldGraph.value) return;
  if (!clipboard) return;
  const data = selectionFieldGraph.value.toSaveString();
  clipboard.copy(data);
  const [left, top, right, bottom] = selectionBounds.value!;
  const start: Point = [left, top];
  const end: Point = [right, bottom];
  field.value.clearRect(start, end, { enforceBounds: true });
  endSelection();
  queueAnimFuncs.add(renderField);
  queueAnimFuncs.add(renderOverlay);
  history.value.push();
}

function copySelectionToClipboard() {
  if (!selectionFieldGraph.value) return;
  if (!clipboard) return;
  const data = selectionFieldGraph.value.toSaveString();
  clipboard.copy(data).then(() => console.log('copied', clipboard.text.value));
}

function pasteClipboard() {
  if (isRunning.value) return;
  if (!clipboard) return;
  try {
    if (!clipboard.text.value) return;
    const text = clipboard.text.value;
    const graph = FieldGraph.from(text, 'snippet');
    const { columns, rows } = graph.getDimensions();
    if (columns > 0 && rows > 0) {
      selectionFieldGraph.value = graph;
      selectionTranslate.value = [
        coordMouseX.value - columns / 2,
        coordMouseY.value - rows / 2,
      ];
      selectionStart.value = [0, 0];
      selectionEnd.value = [columns - 1, rows - 1];
      selectionIsSnippet.value = true;
      selectionState.value = 'dragging';
      toolBoxMode.value = 'select';
      queueAnimFuncs.add(renderOverlay);
    }
  } catch (err) {
    console.error('Failed to parse clipboard data as field graph', err);
  }
}

function updateCanvasPointer(clientX: number, clientY: number) {
  if (!canvas.value) return;
  const [x, y] = canvasPointerPosition(canvas.value, clientX, clientY);
  canvasMouseX.value = x;
  canvasMouseY.value = y;
  canvasMouseOutside.value = false;
}

const onStepAnimHandler = ref<OnStepAnimHandler>();
watchImmediate(onStepAnim, (onStepAnim) => {
  onStepAnimHandler.value?.();
  onStepAnimHandler.value = onStepAnim(() => queueAnimFuncs.add(renderHot));
});

onUnmounted(() => {
  onStepAnimHandler.value?.();
});

useRafFn(({ delta, timestamp }) => {
  const start = performance.now();
  queueAnimFuncs.forEach((fn) => fn());
  queueAnimFuncs.clear();
  if (!canvasDirty.value) return;
  canvasDirty.value = false;
  const ctx = canvas.value?.getContext('2d');
  if (!ctx) throw new Error('Could not get primary canvas context');
  const { width, height } = ctx.canvas;
  ctx.drawImage(canvasLayers['background'], 0, 0, width, height);
  ctx.drawImage(canvasLayers['silicon-tiles'], 0, 0, width, height);
  ctx.drawImage(canvasLayers['silicon-hot'], 0, 0, width, height);
  ctx.drawImage(canvasLayers['metal-tiles'], 0, 0, width, height);
  ctx.drawImage(canvasLayers['metal-hot'], 0, 0, width, height);
  ctx.drawImage(canvasLayers['overlay'], 0, 0, width, height);
  perfRenderTime.value = performance.now() - start;
});

useResizeObserver(canvas, (entries, obs) => {
  updateCanvasSizes();
  queueAnimFuncs.add(renderAll);
});

useEventListener(canvas, 'mousemove', (e) =>
  updateCanvasPointer(e.clientX, e.clientY),
);

useEventListener(canvas, 'mouseenter', (e) =>
  updateCanvasPointer(e.clientX, e.clientY),
);

useEventListener(canvas, 'mouseleave', (e) => {
  canvasMouseOutside.value = true;
});

useEventListener(canvas, 'wheel', (e) => {
  e.preventDefault();
  const [mx, my] = canvasPointerPosition(canvas.value!, e.clientX, e.clientY);
  updateCanvasPointer(e.clientX, e.clientY);
  zoomView(scaleFromWheelDelta(viewScale.value, e.deltaY, e.deltaMode), mx, my);
});

useEventListener(canvas, 'mousedown', (e) => {
  e.preventDefault();
  switch (e.button) {
    case 0:
      if (!isRunning.value) {
        switch (toolBoxMode.value) {
          case 'select':
            startSelection(e);
            break;
          case 'toggle-probe':
            toggleProbe(mouseToGrid(...pointerCoords(e)));
            break;
          case 'toggle-probe-options':
            toggleProbe(mouseToGrid(...pointerCoords(e)), undefined, true);
            break;
          default:
            startDraw(e);
            break;
        }
      }
      break;
    case 2:
      startPan(e);
      break;
  }
});

useEventListener(canvas, 'contextmenu', (e) => {
  e.preventDefault();
});

useEventListener('mouseup', (e) => {
  switch (e.button) {
    case 0:
      endDraw(e);
      break;
    case 2:
      endPan(e);
      break;
  }
});

useEventListener(canvas, 'mouseup', (e) => {
  switch (e.button) {
    case 0:
      endSelection();
      break;
  }
});

useEventListener('keydown', (e) => {
  // Selection controls (flip, rotate, delete, etc)
  if (!selectionFieldGraph.value) return;
  let modified = true;
  switch (e.key.toLowerCase()) {
    case 'f':
      if (e.shiftKey) {
        selectionFieldGraph.value.flipVertical();
      } else {
        selectionFieldGraph.value.flipHorizontal();
      }
      queueAnimFuncs.add(renderOverlay);
      break;
    case 'r':
      if (
        selectionState.value === 'dragging' ||
        selectionState.value === 'dragging-duplicate'
      ) {
        if (e.shiftKey) {
          selectionFieldGraph.value.rotateCCW();
        } else {
          selectionFieldGraph.value.rotateCW();
        }
        const { columns, rows } = selectionFieldGraph.value.getDimensions();
        selectionEnd.value = [
          selectionStart.value![0] + columns - 1,
          selectionStart.value![1] + rows - 1,
        ];
        queueAnimFuncs.add(renderOverlay);
      } else {
        modified = false;
        console.log('Rotate only works when dragging a selection');
      }
      break;
    case 'delete':
    case 'backspace':
      deleteSelection();
      modified = false;
      break;
    default:
      modified = false;
      break;
  }
  if (modified && selectionState.value === 'selected') {
    const [left, top, right, bottom] = selectionBounds.value!;
    const start: Point = [left, top];
    const end: Point = [right, bottom];
    field.value.clearRect(start, end, { enforceBounds: true });
    field.value.paste(start, selectionFieldGraph.value);
    queueAnimFuncs.add(renderField);
    history.value.push();
  }
});

useEventListener('keydown', (e) => {
  // Undo/redo shortcuts
  if (e.key.toLowerCase() === 'z' && e.ctrlKey) {
    if (e.shiftKey) {
      redo();
    } else {
      undo();
    }
  }
});

useEventListener('keydown', (e) => {
  // Zooming shortcuts
  if (e.ctrlKey && !e.altKey && !e.metaKey) {
    switch (e.key) {
      case '=':
      case '+':
        e.preventDefault();
        zoomView(
          stepViewScale(viewScale.value, 'in'),
          canvasWidth.value / 2,
          canvasHeight.value / 2,
        );
        break;
      case '-':
        e.preventDefault();
        zoomView(
          stepViewScale(viewScale.value, 'out'),
          canvasWidth.value / 2,
          canvasHeight.value / 2,
        );
        break;
      case '0':
        if (!e.shiftKey) {
          e.preventDefault();
          resetViewZoom();
          queueAnimFuncs.add(renderAll);
        }
        break;
    }
  }
});

useEventListener('keydown', (e) => {
  // Cut, copy, paste shortcuts
  const k = e.key.toLowerCase();
  if (e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey) {
    switch (k) {
      case 'c':
        copySelectionToClipboard();
        break;
      case 'x':
        cutSelectionToClipboard();
        break;
      case 'v': {
        pasteClipboard();
        break;
      }
    }
  }
});

useMenuBarListener((event) => {
  switch (event.id) {
    case 'view/reset':
      resetView();
      queueAnimFuncs.add(renderAll);
      break;
    case 'view/toggle-debug':
      debugFlags.enabled = !debugFlags.enabled;
      break;
    case 'view/zoom-in':
      zoomView(
        stepViewScale(viewScale.value, 'in'),
        canvasWidth.value / 2,
        canvasHeight.value / 2,
      );
      break;
    case 'view/zoom-out':
      zoomView(
        stepViewScale(viewScale.value, 'out'),
        canvasWidth.value / 2,
        canvasHeight.value / 2,
      );
      break;
    case 'view/zoom-reset':
      resetViewZoom();
      queueAnimFuncs.add(renderAll);
      break;
    case 'edit/clear-probes':
      clearProbes();
      queueAnimFuncs.add(renderOverlay);
      break;
    case 'edit/clear':
      clear();
      break;
    case 'edit/undo':
      undo();
      break;
    case 'edit/redo':
      redo();
      break;
    case 'edit/cut':
      cutSelectionToClipboard();
      break;
    case 'edit/copy':
      copySelectionToClipboard();
      break;
    case 'edit/paste':
      pasteClipboard();
      break;
    case 'edit/delete':
      deleteSelection();
      break;
  }
});

useFieldProbeActionListener((e) => {
  if (e.action === 'updated') {
    queueAnimFuncs.add(renderOverlay);
  }
});

watch([canvasMouseX, canvasMouseY], ([x, y], [oldX, oldY]) => {
  const dx = x - oldX;
  const dy = y - oldY;
  const coords = mouseToGrid(x, y);
  if (isDrawing.value) {
    if (!isRunning.value) {
      draw(toolBoxMode.value, prevDrawingCoords, coords);
      prevDrawingCoords = coords;
    }
  } else if (isPanning.value) {
    panView(-dx / viewScale.value, -dy / viewScale.value);
  } else if (selectionState.value) {
    switch (selectionState.value) {
      case 'dragging':
      case 'dragging-duplicate':
        if (selectionTranslate.value) {
          selectionTranslate.value[0] += dx / (TILE_SIZE * viewScale.value);
          selectionTranslate.value[1] += dy / (TILE_SIZE * viewScale.value);
        }
        break;
      case 'selecting':
        selectionEnd.value = clampCoords(coords);
        break;
    }
  }
});

watch(
  [selectionFieldGraph, selectionStart, selectionEnd, selectionTranslate],
  () => {
    queueAnimFuncs.add(renderOverlay);
  },
  { deep: true },
);

watch(toolBoxMode, (mode, was) => {
  if (was === 'select') {
    selectionFieldGraph.value = undefined;
    selectionStart.value = undefined;
    selectionEnd.value = undefined;
    selectionTranslate.value = undefined;
  }
});

watch(isRunning, (isRunning) => {
  if (isRunning) {
    updateDesignScore.value();
    resetVerificationResult.value();
  }
  queueAnimFuncs.add(renderHot);
});

watch([sim, circuitFactory], async ([sim, factory], [oldSim, oldFactory]) => {
  await nextTick(); // Wait for resize observer to update canvas size
  if (factory !== oldFactory) {
    updateCanvasSizes();
    resetViewZoom();
  }
  queueAnimFuncs.add(renderAll);
});

watch(canvas, (canvas) => {
  const ctx = canvas?.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  updateCanvasSizes();
  resetViewZoom();
  queueAnimFuncs.add(renderAll);
});
</script>
