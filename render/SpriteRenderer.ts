export type SpritesheetDefinition = {
  columns: number;
  rows: number;
  spriteWidth: number;
  spriteHeight: number;
  gutterX: number;
  gutterY: number;
};

export type SpriteRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

const loader = useImageLoader();

function toImage(src: string | HTMLImageElement): HTMLImageElement {
  if (typeof src === 'string') {
    return loader.findImage(src);
  }
  return src;
}

export class SpriteRenderer {
  protected definition: SpritesheetDefinition;
  protected spritesheet: HTMLImageElement;
  protected spriteRectCache: { [idx: number]: SpriteRect } = {};

  constructor(
    spritesheet: string | HTMLImageElement,
    definition: SpritesheetDefinition,
  ) {
    this.spritesheet = toImage(spritesheet);
    this.definition = structuredClone(definition);
  }

  public applyDefinition(
    definition: Partial<SpritesheetDefinition>,
  ): SpriteRenderer {
    Object.assign(this.definition, definition);
    this.spriteRectCache = {};
    return this;
  }

  public getDefinition(): Readonly<SpritesheetDefinition> {
    return this.definition;
  }

  public getSpritesheet(): HTMLImageElement {
    return this.spritesheet;
  }

  /**
   * Resolves when the spritesheet image is loaded and ready to be drawn.
   */
  public async yieldSpritesheet(): Promise<HTMLImageElement> {
    return loader.findImageAsync(this.spritesheet.src);
  }

  public isValidSpriteIndex(index: number): boolean {
    const { columns, rows } = this.definition;
    return index >= 0 && index < columns * rows;
  }

  public getSpriteRect(index: number): SpriteRect {
    if (this.spriteRectCache.hasOwnProperty(index)) {
      return this.spriteRectCache[index];
    }
    const { columns, rows, gutterX, gutterY, spriteWidth, spriteHeight } =
      this.definition;
    if (index < 0 || index >= columns * rows) {
      throw new Error(
        `Sprite index ${index} is out of bounds for spritesheet with ${columns} columns and ${rows} rows.`,
      );
    }
    const x = (index % columns) * (spriteWidth + gutterX);
    const y = Math.floor(index / columns) * (spriteHeight + gutterY);
    const rect = { x, y, width: spriteWidth, height: spriteHeight };
    this.spriteRectCache[index] = rect;
    return rect;
  }

  public drawSprite(
    ctx: CanvasRenderingContext2D,
    idx: number,
    translateX?: number,
    translateY?: number,
  ): void;
  public drawSprite(
    ctx: CanvasRenderingContext2D,
    rect: SpriteRect,
    translateX?: number,
    translateY?: number,
  ): void;
  public drawSprite(
    ctx: CanvasRenderingContext2D,
    idxOrRect: number | SpriteRect,
    translateX?: number,
    translateY?: number,
  ): void {
    const { x, y, width, height } =
      typeof idxOrRect === 'number' ? this.getSpriteRect(idxOrRect) : idxOrRect;
    ctx.drawImage(
      this.spritesheet,
      x,
      y,
      width,
      height,
      translateX ?? 0,
      translateY ?? 0,
      width,
      height,
    );
  }

  public drawSpriteBatch(
    ctx: CanvasRenderingContext2D,
    idx: number,
    batchTranslate: [translateX: number, translateY: number][],
  ): void;
  public drawSpriteBatch(
    ctx: CanvasRenderingContext2D,
    rect: SpriteRect,
    batchTranslate: [translateX: number, translateY: number][],
  ): void;
  public drawSpriteBatch(
    ctx: CanvasRenderingContext2D,
    idxOrRect: number | SpriteRect,
    batchTranslate: [translateX: number, translateY: number][],
  ): void {
    const { x, y, width, height } =
      typeof idxOrRect === 'number' ? this.getSpriteRect(idxOrRect) : idxOrRect;
    for (const [tx, ty] of batchTranslate) {
      ctx.drawImage(
        this.spritesheet,
        x,
        y,
        width,
        height,
        tx,
        ty,
        width,
        height,
      );
    }
  }
}
