import {
  SpriteRenderer,
  type SpritesheetDefinition,
} from '@/render/SpriteRenderer';
import type { Transform } from '@/render/Transform';
import {
  ConnectionValue,
  GateValue,
  Layer,
  MetalValue,
  SiliconValue,
  ViaValue,
  type DesignDataLayer,
} from '@/serialization';
import { FieldGraph, Network, getNodeState } from '@/simulation';
import { TILE_SIZE, applyFieldViewTransform } from '@/utils/field-view';

/**
 * -1 = prev connection, 0 = prev+next, 1 = next, null = no connection
 */
export type TileRenderDirection = number | null;
export enum FieldGraphTileType {
  Metal,
  PSilicon,
  NSilicon,
  PGateV,
  PGateH,
  NGateV,
  NGateH,
}
export type FieldGraphTileDefinition = {
  hot: number;
  link: number;
  ma3: number;
  mt3: number;
  ma2: number;
  mc1: number;
  mt: number;
  mj: number;
  mt2: number;
  ms: number;
  ma: number;
  mt1: number;
  ma1: number;
  mc3: number;
  mc2: number;
  ms1: number;
  mc: number;
  md: number;
  pa3: number;
  pt3: number;
  pa2: number;
  pc1: number;
  pt: number;
  pj: number;
  pt2: number;
  ps: number;
  pa: number;
  pt1: number;
  pa1: number;
  pc3: number;
  pc2: number;
  ps1: number;
  pc: number;
  pd: number;
  na3: number;
  nt3: number;
  na2: number;
  nc1: number;
  nt: number;
  nj: number;
  nt2: number;
  ns: number;
  na: number;
  nt1: number;
  na1: number;
  nc3: number;
  nc2: number;
  ns1: number;
  nc: number;
  nd: number;
  pg: number;
  pg1: number;
  ng: number;
  ng1: number;
  mb: number;
  pb: number;
  nb: number;
  mb1: number;
  pb1: number;
  nb1: number;
  ix0: number;
  ix1: number;
  iy0: number;
  iy1: number;
};

export type FieldGraphTileIndexMap = {
  [key in
    | FieldGraphTileType.Metal
    | FieldGraphTileType.PSilicon
    | FieldGraphTileType.NSilicon]: {
    [key in number | '']: {
      [key in number | '']: number;
    };
  };
} & {
  gates: {
    [key in number]: number;
  };
  connections: {
    [key in 'v' | 'h']: {
      [key in number]: number;
    };
  };
  pin: {
    left: number;
    right: number;
    top: number;
    bottom: number;
  };
};

const KOHCTPYKTOP_TILE_SPRITESHEET = '/tiles/tile-spritesheet.png';
const KOHCTPYKTOP_TILE_SPRITESHEET_DEF: SpritesheetDefinition = {
  columns: 8,
  rows: 8,
  spriteWidth: TILE_SIZE - 1,
  spriteHeight: TILE_SIZE - 1,
  gutterX: 4,
  gutterY: 4,
};
const KOHCTPYKTOP_TILE_DEFINITION: FieldGraphTileDefinition = {
  hot: 56,
  link: 48,
  ma3: 11,
  mt3: 15,
  ma2: 10,
  mc1: 2,
  mt: 12,
  mj: 7,
  mt2: 14,
  ms: 5,
  ma: 8,
  mt1: 13,
  ma1: 9,
  mc3: 4,
  mc2: 3,
  ms1: 6,
  mc: 1,
  md: 0,
  pa3: 11 + 32,
  pt3: 15 + 32,
  pa2: 10 + 32,
  pc1: 2 + 32,
  pt: 12 + 32,
  pj: 7 + 32,
  pt2: 14 + 32,
  ps: 5 + 32,
  pa: 8 + 32,
  pt1: 13 + 32,
  pa1: 9 + 32,
  pc3: 4 + 32,
  pc2: 3 + 32,
  ps1: 6 + 32,
  pc: 1 + 32,
  pd: 0 + 32,
  na3: 11 + 16,
  nt3: 15 + 16,
  na2: 10 + 16,
  nc1: 2 + 16,
  nt: 12 + 16,
  nj: 7 + 16,
  nt2: 14 + 16,
  ns: 5 + 16,
  na: 8 + 16,
  nt1: 13 + 16,
  na1: 9 + 16,
  nc3: 4 + 16,
  nc2: 3 + 16,
  ns1: 6 + 16,
  nc: 1 + 16,
  nd: 0 + 16,
  pg: 55,
  pg1: 63,
  ng: 53,
  ng1: 51,
  mb: 57,
  pb: 62,
  nb: 60,
  mb1: 49,
  pb1: 54,
  nb1: 52,
  ix0: 50,
  ix1: 51,
  iy0: 58,
  iy1: 59,
};

export type FieldGraphTileRenderBounds = [
  left: number,
  top: number,
  right: number,
  bottom: number,
];

export type FieldRendererCanvasProvider = {
  silicon: HTMLCanvasElement;
  siliconHot?: HTMLCanvasElement;
  metal: HTMLCanvasElement;
  metalHot?: HTMLCanvasElement;
};

function createTileIndexMap(
  def: FieldGraphTileDefinition,
): FieldGraphTileIndexMap {
  return {
    [FieldGraphTileType.Metal]: {
      ['-1']: {
        // left connection
        ['-1']: def.ma3,
        ['0']: def.mt3,
        ['1']: def.ma2,
        ['']: def.mc1,
      },
      ['0']: {
        // left and right connections
        ['-1']: def.mt,
        ['0']: def.mj,
        ['1']: def.mt2,
        ['']: def.ms,
      },
      ['1']: {
        // right connection
        ['-1']: def.ma,
        ['0']: def.mt1,
        ['1']: def.ma1,
        ['']: def.mc3,
      },
      ['']: {
        // no x connection
        ['-1']: def.mc2,
        ['0']: def.ms1,
        ['1']: def.mc,
        ['']: def.md,
      },
    },
    [FieldGraphTileType.PSilicon]: {
      ['-1']: {
        // left connection
        ['-1']: def.pa3,
        ['0']: def.pt3,
        ['1']: def.pa2,
        ['']: def.pc1,
      },
      ['0']: {
        // left and right connections
        ['-1']: def.pt,
        ['0']: def.pj,
        ['1']: def.pt2,
        ['']: def.ps,
      },
      ['1']: {
        // right connection
        ['-1']: def.pa,
        ['0']: def.pt1,
        ['1']: def.pa1,
        ['']: def.pc3,
      },
      ['']: {
        // no x connection
        ['-1']: def.pc2,
        ['0']: def.ps1,
        ['1']: def.pc,
        ['']: def.pd,
      },
    },
    [FieldGraphTileType.NSilicon]: {
      ['-1']: {
        // left connection
        ['-1']: def.na3,
        ['0']: def.nt3,
        ['1']: def.na2,
        ['']: def.nc1,
      },
      ['0']: {
        // left and right connections
        ['-1']: def.nt,
        ['0']: def.nj,
        ['1']: def.nt2,
        ['']: def.ns,
      },
      ['1']: {
        // right connection
        ['-1']: def.na,
        ['0']: def.nt1,
        ['1']: def.na1,
        ['']: def.nc3,
      },
      ['']: {
        // no x connection
        ['-1']: def.nc2,
        ['0']: def.ns1,
        ['1']: def.nc,
        ['']: def.nd,
      },
    },
    gates: {
      [FieldGraphTileType.PGateV]: def.pg,
      [FieldGraphTileType.PGateH]: def.pg1,
      [FieldGraphTileType.NGateV]: def.ng,
      [FieldGraphTileType.NGateH]: def.ng1,
    },
    connections: {
      v: {
        [FieldGraphTileType.Metal]: def.mb,
        [FieldGraphTileType.PSilicon]: def.pb,
        [FieldGraphTileType.NSilicon]: def.nb,
      },
      h: {
        [FieldGraphTileType.Metal]: def.mb1,
        [FieldGraphTileType.PSilicon]: def.pb1,
        [FieldGraphTileType.NSilicon]: def.nb1,
      },
    },
    pin: {
      left: def.ix0,
      right: def.ix1,
      top: def.iy0,
      bottom: def.iy1,
    },
  };
}

function getConnectionDirectionX(
  layerH: DesignDataLayer,
  x: number,
  y: number,
): TileRenderDirection {
  const cx = layerH[x]?.[y] === ConnectionValue.Connected ? 1 : 0;
  const cxp = layerH[x - 1]?.[y] === ConnectionValue.Connected ? 1 : 0;
  return cx === 0 && cxp === 0 ? null : cx - cxp;
}

function getConnectionDirectionY(
  layerV: DesignDataLayer,
  x: number,
  y: number,
): TileRenderDirection {
  const cy = layerV[x]?.[y] === ConnectionValue.Connected ? 1 : 0;
  const cyp = layerV[x]?.[y - 1] === ConnectionValue.Connected ? 1 : 0;
  return cy === 0 && cyp === 0 ? null : cy - cyp;
}

export class FieldRenderer {
  protected field: FieldGraph | null;
  protected network: Network | null;
  protected canvases = {
    silicon: null as HTMLCanvasElement | null,
    siliconHot: null as HTMLCanvasElement | null,
    metal: null as HTMLCanvasElement | null,
    metalHot: null as HTMLCanvasElement | null,
  };
  protected spriteRenderer: SpriteRenderer;
  protected spriteIndexMap: FieldGraphTileIndexMap;

  /**
   * Number of tiles outside the given rendering bounds to include for rendering.
   * @default 2
   */
  public edgeBuffer: number = 2;

  /**
   * @param field Field to render
   * @param network If provided, rendering will include 'hot' layers.
   */
  constructor();
  constructor(field: FieldGraph);
  constructor(field: FieldGraph, canvas: HTMLCanvasElement);
  constructor(field: FieldGraph, canvases: FieldRendererCanvasProvider);
  constructor(field: FieldGraph, network: Network, canvas: HTMLCanvasElement);
  constructor(
    field: FieldGraph,
    network: Network,
    canvases: FieldRendererCanvasProvider,
  );
  constructor(
    field?: FieldGraph,
    networkOrCanvas?: Network | HTMLCanvasElement | FieldRendererCanvasProvider,
    networkOrCanvas2?: HTMLCanvasElement | FieldRendererCanvasProvider,
  ) {
    const network =
      networkOrCanvas instanceof Network ? networkOrCanvas : undefined;
    const canvas =
      networkOrCanvas instanceof HTMLCanvasElement
        ? networkOrCanvas
        : networkOrCanvas2 instanceof HTMLCanvasElement
          ? networkOrCanvas2
          : undefined;
    const canvases =
      networkOrCanvas instanceof Object && 'silicon' in networkOrCanvas
        ? networkOrCanvas
        : networkOrCanvas2 instanceof Object && 'silicon' in networkOrCanvas2
          ? networkOrCanvas2
          : undefined;
    this.field = field ?? null;
    this.network = network ?? null;
    if (canvas) {
      this.canvases.silicon = canvas;
      this.canvases.metal = canvas;
      this.canvases.siliconHot = canvas;
      this.canvases.metalHot = canvas;
    } else if (canvases) {
      this.canvases.silicon = canvases.silicon;
      this.canvases.siliconHot =
        canvases.siliconHot ?? (network ? canvases.silicon : null);
      this.canvases.metal = canvases.metal;
      this.canvases.metalHot =
        canvases.metalHot ?? (network ? canvases.metal : null);
    }
    this.spriteRenderer = new SpriteRenderer(
      KOHCTPYKTOP_TILE_SPRITESHEET,
      KOHCTPYKTOP_TILE_SPRITESHEET_DEF,
    );
    this.spriteIndexMap = createTileIndexMap(KOHCTPYKTOP_TILE_DEFINITION);
  }

  public setField(field: FieldGraph): FieldRenderer {
    this.field = field;
    return this;
  }

  public getField(): FieldGraph | null {
    return this.field;
  }

  public setNetwork(network: Network): FieldRenderer {
    this.network = network;
    return this;
  }

  public getNetwork(): Network | null {
    return this.network;
  }

  public getCanvases() {
    return this.canvases;
  }

  public getContext(
    key: keyof FieldRendererCanvasProvider,
  ): CanvasRenderingContext2D {
    const ctx = this.canvases[key]?.getContext('2d');
    if (!ctx) throw new Error(`Could not get canvas context for key: ${key}`);
    return ctx;
  }

  /**
   * Resolves when the spritesheet image is loaded and ready to be drawn.
   */
  public async yieldSpritesheet(): Promise<HTMLImageElement> {
    return this.spriteRenderer.yieldSpritesheet();
  }

  public setCanvas(canvas: HTMLCanvasElement): FieldRenderer {
    this.canvases.silicon = canvas;
    this.canvases.metal = canvas;
    this.canvases.siliconHot = canvas;
    this.canvases.metalHot = canvas;
    return this;
  }

  public applyCanvases(
    canvases: Partial<FieldRendererCanvasProvider>,
  ): FieldRenderer {
    Object.assign(this.canvases, canvases);
    return this;
  }

  public clear(
    options: {
      metal?: boolean;
      silicon?: boolean;
      metalHot?: boolean;
      siliconHot?: boolean;
      bounds?: FieldGraphTileRenderBounds;
      transform?: Transform;
    } = {},
  ) {
    const {
      metal = false,
      silicon = false,
      metalHot = false,
      siliconHot = false,
      bounds,
    } = options;
    const contexts = [
      ...(metal && this.canvases.metal ? [this.getContext('metal')] : []),
      ...(silicon && this.canvases.silicon ? [this.getContext('silicon')] : []),
      ...(metalHot && this.canvases.metalHot
        ? [this.getContext('metalHot')]
        : []),
      ...(siliconHot && this.canvases.siliconHot
        ? [this.getContext('siliconHot')]
        : []),
    ];
    if (contexts.length === 0) return;
    if (bounds) {
      const [left, top, right, bottom] = bounds;
      const width = (right - left + 1) * TILE_SIZE;
      const height = (bottom - top + 1) * TILE_SIZE;
      for (const ctx of contexts) {
        ctx.clearRect(left * TILE_SIZE + 1, top * TILE_SIZE + 1, width, height);
      }
    } else {
      for (const ctx of contexts) {
        ctx.save();
        ctx.resetTransform();
        const { width, height } = ctx.canvas;
        ctx.clearRect(0, 0, width, height);
        ctx.restore();
      }
    }
  }

  /**
   * Renders a tile depending on its type and connections.
   * If a numerical direction is given, the tile will be rotated accordingly.
   * If a direction is false, the tile will be rendered without connections.
   */
  protected renderTile(
    ctx: CanvasRenderingContext2D,
    tile: FieldGraphTileType,
    xConnectionDir: TileRenderDirection,
    yConnectionDir: TileRenderDirection,
  ) {
    if (!ctx) return;
    const tiles = this.spriteIndexMap;
    const renderer = this.spriteRenderer;
    const tileSize = TILE_SIZE - 1;
    switch (tile) {
      case FieldGraphTileType.Metal:
      case FieldGraphTileType.PSilicon:
      case FieldGraphTileType.NSilicon: {
        const t = tiles[tile][xConnectionDir ?? ''][yConnectionDir ?? ''];
        renderer.drawSprite(ctx, t, 0, 0);
        if ((xConnectionDir ?? -1) >= 0) {
          renderer.drawSprite(ctx, tiles.connections.h[tile], tileSize, 0);
        }
        if ((yConnectionDir ?? -1) >= 0) {
          renderer.drawSprite(ctx, tiles.connections.v[tile], 0, tileSize);
        }
        break;
      }
      case FieldGraphTileType.PGateV: {
        const img = tiles.gates[tile];
        renderer.drawSprite(ctx, img, 0, 0);
        if ((yConnectionDir ?? -1) >= 0) {
          renderer.drawSprite(
            ctx,
            tiles.connections.v[FieldGraphTileType.NSilicon],
            0,
            tileSize,
          );
        }
        renderer.drawSprite(
          ctx,
          tiles.connections.h[FieldGraphTileType.PSilicon],
          tileSize,
          0,
        );
        break;
      }
      case FieldGraphTileType.PGateH: {
        const img = tiles.gates[tile];
        renderer.drawSprite(ctx, img, 0, 0);
        if ((xConnectionDir ?? -1) >= 0) {
          renderer.drawSprite(
            ctx,
            tiles.connections.h[FieldGraphTileType.NSilicon],
            tileSize,
            0,
          );
        }
        renderer.drawSprite(
          ctx,
          tiles.connections.v[FieldGraphTileType.PSilicon],
          0,
          tileSize,
        );
        break;
      }
      case FieldGraphTileType.NGateV: {
        const img = tiles.gates[tile];
        renderer.drawSprite(ctx, img, 0, 0);
        if ((yConnectionDir ?? -1) >= 0) {
          renderer.drawSprite(
            ctx,
            tiles.connections.v[FieldGraphTileType.PSilicon],
            0,
            tileSize,
          );
        }
        renderer.drawSprite(
          ctx,
          tiles.connections.h[FieldGraphTileType.NSilicon],
          tileSize,
          0,
        );
        break;
      }
      case FieldGraphTileType.NGateH: {
        const img = tiles.gates[tile];
        renderer.drawSprite(ctx, img, 0, 0);
        if ((xConnectionDir ?? -1) >= 0) {
          renderer.drawSprite(
            ctx,
            tiles.connections.h[FieldGraphTileType.PSilicon],
            tileSize,
            0,
          );
        }
        renderer.drawSprite(
          ctx,
          tiles.connections.v[FieldGraphTileType.NSilicon],
          0,
          tileSize,
        );
        break;
      }
    }
  }

  protected renderBase(
    options: {
      field?: FieldGraph;
      metal?: boolean;
      silicon?: boolean;
      bounds?: FieldGraphTileRenderBounds;
      transform?: Transform;
      noClear?: boolean;
    } = {},
  ) {
    const ctxMetal = this.getContext('metal');
    const ctxSilicon = this.getContext('silicon');
    const field = options.field ?? this.field;
    if (!field) throw new Error('No field to render');
    const dimensions = field.getDimensions();
    const data = field.getData();
    const {
      metal = false,
      silicon = false,
      bounds,
      transform,
      noClear = false,
    } = options;
    if (transform) {
      const { translateX, translateY, scale } = transform;
      ctxMetal.save();
      ctxSilicon.save();
      applyFieldViewTransform(ctxMetal, translateX, translateY, scale);
      applyFieldViewTransform(ctxSilicon, translateX, translateY, scale);
    }
    let [left, top, right, bottom] = bounds ?? [
      0,
      0,
      dimensions.columns,
      dimensions.rows,
    ];
    left = Math.max(0, left - this.edgeBuffer);
    top = Math.max(0, top - this.edgeBuffer);
    right = Math.min(dimensions.columns - 1, right + this.edgeBuffer);
    bottom = Math.min(dimensions.rows - 1, bottom + this.edgeBuffer);
    if (!noClear) {
      this.clear({
        metal,
        silicon,
        bounds: bounds ? [left, top, right, bottom] : undefined,
      });
    }
    const images = useImageLoader();
    if (silicon) {
      const ctx = ctxSilicon;
      const siliconLayer = data.getLayer(Layer.Silicon);
      const siliconConnHLayer = data.getLayer(Layer.SiliconConnectionsH);
      const siliconConnVLayer = data.getLayer(Layer.SiliconConnectionsV);
      const gatesHLayer = data.getLayer(Layer.GatesH);
      const gatesVLayer = data.getLayer(Layer.GatesV);
      const viaLayer = data.getLayer(Layer.Vias);
      const viaImage = images.findImage('/tiles/link.png');
      ctx.save();
      ctx.translate(left * TILE_SIZE + 1, top * TILE_SIZE + 1);
      // Silicon layer + vias
      for (let col = left; col <= right; col++) {
        ctx.save();
        for (let row = top; row <= bottom; row++) {
          const st = siliconLayer[col][row];
          if (st === SiliconValue.PSilicon) {
            const xdir = getConnectionDirectionX(siliconConnHLayer, col, row);
            const ydir = getConnectionDirectionY(siliconConnVLayer, col, row);
            if (gatesHLayer[col][row] === GateValue.Gate) {
              this.renderTile(ctx, FieldGraphTileType.PGateH, xdir, ydir);
            } else if (gatesVLayer[col][row] === GateValue.Gate) {
              this.renderTile(ctx, FieldGraphTileType.PGateV, xdir, ydir);
            } else {
              this.renderTile(ctx, FieldGraphTileType.PSilicon, xdir, ydir);
            }
          } else if (st === SiliconValue.NSilicon) {
            const xdir = getConnectionDirectionX(siliconConnHLayer, col, row);
            const ydir = getConnectionDirectionY(siliconConnVLayer, col, row);
            if (gatesHLayer[col][row] === GateValue.Gate) {
              this.renderTile(ctx, FieldGraphTileType.NGateH, xdir, ydir);
            } else if (gatesVLayer[col][row] === GateValue.Gate) {
              this.renderTile(ctx, FieldGraphTileType.NGateV, xdir, ydir);
            } else {
              this.renderTile(ctx, FieldGraphTileType.NSilicon, xdir, ydir);
            }
          }
          if (viaLayer[col][row] === ViaValue.Via) {
            ctx.drawImage(viaImage, 0, 0);
          }
          ctx.translate(0, TILE_SIZE);
        }
        ctx.restore();
        ctx.translate(TILE_SIZE, 0);
      }
      ctx.restore();
    }
    if (metal) {
      const ctx = ctxMetal;
      const metalLayer = data.getLayer(Layer.Metal);
      const metalConnHLayer = data.getLayer(Layer.MetalConnectionsH);
      const metalConnVLayer = data.getLayer(Layer.MetalConnectionsV);
      ctx.save();
      ctx.translate(left * TILE_SIZE + 1, top * TILE_SIZE + 1);
      for (let col = left; col <= right; col++) {
        ctx.save();
        for (let row = top; row <= bottom; row++) {
          if (metalLayer[col][row] === MetalValue.Metal) {
            const xdir = getConnectionDirectionX(metalConnHLayer, col, row);
            const ydir = getConnectionDirectionY(metalConnVLayer, col, row);
            this.renderTile(ctx, FieldGraphTileType.Metal, xdir, ydir);
          }
          ctx.translate(0, TILE_SIZE);
        }
        ctx.restore();
        ctx.translate(TILE_SIZE, 0);
      }
      ctx.restore();
    }
    if (transform) {
      ctxMetal.restore();
      ctxSilicon.restore();
    }
  }

  protected renderHot(
    options: {
      field?: FieldGraph;
      network?: Network;
      metal?: boolean;
      silicon?: boolean;
      bounds?: FieldGraphTileRenderBounds;
      transform?: Transform;
      noClear?: boolean;
    } = {},
  ) {
    const net = options.network ?? this.network;
    if (!net) {
      console.warn('renderHot called with no network provided');
      return;
    }
    const ctxMetalHot = this.getContext('metalHot');
    const ctxSiliconHot = this.getContext('siliconHot');
    const field = options.field ?? this.field;
    const dimensions = field?.getDimensions();
    const {
      metal = false,
      silicon = false,
      bounds,
      transform,
      noClear = false,
    } = options;
    if (!metal && !silicon) return;
    if (transform) {
      const { translateX, translateY, scale } = transform;
      ctxMetalHot.save();
      ctxSiliconHot.save();
      applyFieldViewTransform(ctxMetalHot, translateX, translateY, scale);
      applyFieldViewTransform(ctxSiliconHot, translateX, translateY, scale);
    }
    const [left, top, right, bottom] = bounds ?? [
      0,
      0,
      dimensions?.columns ?? 0,
      dimensions?.rows ?? 0,
    ];
    if (!noClear) {
      this.clear({ metalHot: metal, siliconHot: silicon, bounds });
    }
    ctxMetalHot.save();
    ctxSiliconHot.save();
    ctxMetalHot.translate(1, 1);
    ctxSiliconHot.translate(1, 1);
    for (let col = left; col <= right; col++) {
      const x = col * TILE_SIZE;
      for (let row = top; row <= bottom; row++) {
        const y = row * TILE_SIZE;
        if (silicon) {
          const nodes = net.getNodesAt([col, row], 'silicon');
          const hot = nodes.some(getNodeState);
          if (hot) {
            this.spriteRenderer.drawSprite(
              ctxSiliconHot,
              KOHCTPYKTOP_TILE_DEFINITION.hot,
              x,
              y,
            );
          }
        }
        if (metal) {
          const nodes = net.getNodesAt([col, row], 'metal');
          const hot = nodes.some(getNodeState);
          if (hot) {
            this.spriteRenderer.drawSprite(
              ctxMetalHot,
              KOHCTPYKTOP_TILE_DEFINITION.hot,
              x,
              y,
            );
          }
        }
      }
    }
    ctxMetalHot.restore();
    ctxSiliconHot.restore();
    if (transform) {
      ctxMetalHot.restore();
      ctxSiliconHot.restore();
    }
  }

  public render(
    options: {
      field?: FieldGraph;
      network?: Network;
      metal?: boolean;
      silicon?: boolean;
      metalHot?: boolean;
      siliconHot?: boolean;
      bounds?: FieldGraphTileRenderBounds;
      transform?: Transform;
      noClear?: boolean;
    } = {},
  ) {
    const {
      field = this.field ?? undefined,
      network = this.network ?? undefined,
      metal = false,
      silicon = false,
      metalHot = false,
      siliconHot = false,
      transform,
      bounds,
      noClear = false,
    } = options;
    if (metal || silicon) {
      this.renderBase({ field, metal, silicon, bounds, noClear, transform });
    }
    if (metalHot || siliconHot) {
      this.renderHot({
        field,
        network,
        metal: metalHot,
        silicon: siliconHot,
        bounds,
        noClear,
        transform,
      });
    }
  }

  public draw(ctx: CanvasRenderingContext2D): void {
    const { width, height } = ctx.canvas;
    this.canvases.silicon &&
      ctx.drawImage(this.canvases.silicon, 0, 0, width, height);
    this.canvases.siliconHot &&
      ctx.drawImage(this.canvases.siliconHot, 0, 0, width, height);
    this.canvases.metal &&
      ctx.drawImage(this.canvases.metal, 0, 0, width, height);
    this.canvases.metalHot &&
      ctx.drawImage(this.canvases.metalHot, 0, 0, width, height);
  }
}
