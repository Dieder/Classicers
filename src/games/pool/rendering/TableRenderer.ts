import {
  BALL_RADIUS,
  CENTER_Y,
  CORNER_POCKET_OFFSET,
  CUSHION_WIDTH,
  FOOT_SPOT_X,
  FRAME_WIDTH,
  getBallAppearance,
  HEAD_STRING_X,
  POCKETS,
  SIDE_POCKET_HALF_WIDTH,
  TABLE_HEIGHT,
  TABLE_THEMES,
  TABLE_WIDTH,
} from '../physics/constants';
import type {
  BallPhysicsState,
  Quaternion,
  TableTheme,
  TableThemeId,
  TrajectoryPrediction,
  Vector2,
} from '../physics/types';
import type { PoolCameraMode, PoolGraphicsQuality } from '../core/types';

export interface TableTransform {
  canvasW: number;
  canvasH: number;
  scale: number; // px per mm along X
  scaleY: number; // px per mm along Y (slightly foreshortened in 'angled' mode)
  originX: number; // screen X of physics (0, TABLE_HEIGHT) top-left corner
  originY: number; // screen Y of physics (0, TABLE_HEIGHT) top-left corner
  cameraMode: PoolCameraMode;
}

export interface CueRenderState {
  visible: boolean;
  angle: number; // physics angle in radians
  pullback: number; // 0..1 visual pullback
  strikeOffset: number; // signed offset during forward strike / follow-through (mm)
  alpha: number; // 0..1 fade
}

export interface RenderOptions {
  themeId: TableThemeId;
  cameraMode: PoolCameraMode;
  quality: PoolGraphicsQuality;
  zoom: number;
  balls: BallPhysicsState[];
  trajectory: TrajectoryPrediction | null;
  showTrajectory: boolean;
  cue: CueRenderState;
  showBallInHandZone: 'none' | 'kitchen' | 'anywhere';
  draggingCueBall: boolean;
  highlightPocketsForEight: boolean;
  calledPocket: number;
  hoveredPocket: number;
  legalTargetIds: number[];
  pulseTime: number;
  isMyTurn: boolean;
  cueSpinX: number;
  cueSpinY: number;
}

/** Rotate a 3D local vector v by unit quaternion q. */
function rotateVecByQuat(q: Quaternion, vx: number, vy: number, vz: number): [number, number, number] {
  const { w, x, y, z } = q;
  // t = 2 * cross(q.xyz, v)
  const tx = 2 * (y * vz - z * vy);
  const ty = 2 * (z * vx - x * vz);
  const tz = 2 * (x * vy - y * vx);
  return [
    vx + w * tx + (y * tz - z * ty),
    vy + w * ty + (z * tx - x * tz),
    vz + w * tz + (x * ty - y * tx),
  ];
}

/**
 * Computes the screen-space mapping from physics millimeters to canvas CSS pixels.
 * Guarantees exact inverse hit-testing in both top-down and angled camera views.
 */
export function computeTableTransform(
  canvasW: number,
  canvasH: number,
  cameraMode: PoolCameraMode,
  zoom = 1,
): TableTransform {
  const totalW = TABLE_WIDTH + FRAME_WIDTH * 2;
  const totalH = TABLE_HEIGHT + FRAME_WIDTH * 2;
  const padX = Math.max(20, canvasW * 0.035);
  const padY = Math.max(20, canvasH * 0.045);

  const availW = Math.max(120, canvasW - padX * 2);
  const availH = Math.max(120, canvasH - padY * 2);
  const yFactor = cameraMode === 'angled' ? 0.84 : 1.0;

  const baseScale = Math.min(availW / totalW, availH / (totalH * yFactor));
  const scale = baseScale * Math.max(0.85, Math.min(1.85, zoom));
  const scaleY = scale * yFactor;

  const drawW = TABLE_WIDTH * scale;
  const drawH = TABLE_HEIGHT * scaleY;
  const originX = (canvasW - drawW) / 2;
  const originY = (canvasH - drawH) / 2 + (cameraMode === 'angled' ? 6 : 0);

  return { canvasW, canvasH, scale, scaleY, originX, originY, cameraMode };
}

export function physicsToScreen(tr: TableTransform, wx: number, wy: number): Vector2 {
  return {
    x: tr.originX + wx * tr.scale,
    y: tr.originY + (TABLE_HEIGHT - wy) * tr.scaleY,
  };
}

export function screenToPhysics(tr: TableTransform, sx: number, sy: number): Vector2 {
  return {
    x: (sx - tr.originX) / tr.scale,
    y: TABLE_HEIGHT - (sy - tr.originY) / tr.scaleY,
  };
}

/** Deterministic PRNG for wood grain and woven felt speckle texture. */
function hash2(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export class TableRenderer {
  private staticLayer: HTMLCanvasElement | null = null;
  private staticKey = '';

  public render(ctx: CanvasRenderingContext2D, tr: TableTransform, opts: RenderOptions): void {
    const theme = TABLE_THEMES[opts.themeId];
    const { canvasW, canvasH } = tr;

    // 1. Parlor backdrop gradient
    const bg = ctx.createRadialGradient(
      canvasW * 0.5,
      canvasH * 0.44,
      canvasW * 0.08,
      canvasW * 0.5,
      canvasH * 0.5,
      Math.max(canvasW, canvasH) * 0.72,
    );
    bg.addColorStop(0, theme.backdropTop);
    bg.addColorStop(1, theme.backdropBottom);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvasW, canvasH);

    // 2. Cached static table surface (wood frame, felt, cushions, diamond sights, pockets)
    this.ensureStaticLayer(tr, theme, opts.quality);
    if (this.staticLayer) {
      ctx.drawImage(this.staticLayer, 0, 0, canvasW, canvasH);
    }

    // 3. Ball-in-hand placement highlight zone
    if (opts.showBallInHandZone !== 'none') {
      this.drawBallInHandZone(ctx, tr, opts.showBallInHandZone, opts.pulseTime);
    }

    // 4. Called-pocket interactive rings (8-ball shot or hover)
    if (opts.highlightPocketsForEight || opts.calledPocket >= 0) {
      this.drawPocketHighlights(
        ctx,
        tr,
        opts.highlightPocketsForEight,
        opts.calledPocket,
        opts.hoveredPocket,
        opts.pulseTime,
      );
    }

    // 5. Simulation-based trajectory guides
    if (opts.showTrajectory && opts.trajectory && opts.trajectory.cuePath.length > 0) {
      this.drawTrajectory(ctx, tr, opts.trajectory, opts.isMyTurn);
    }

    // 6. Subtle motion streaks for fast-moving balls (high/medium quality)
    if (opts.quality !== 'low') {
      this.drawMotionStreaks(ctx, tr, opts.balls);
    }

    // 7. Legal target soft halo on cue ball hover / ball-in-hand cue highlight
    if (opts.showBallInHandZone !== 'none') {
      const cue = opts.balls.find((b) => b.id === 0 && !b.isPocketed);
      if (cue) {
        const sp = physicsToScreen(tr, cue.position.x, cue.position.y);
        const r = BALL_RADIUS * tr.scale;
        const pulse = 0.55 + Math.sin(opts.pulseTime * 5) * 0.25;
        ctx.save();
        ctx.strokeStyle = opts.draggingCueBall
          ? 'rgba(255, 255, 255, 0.95)'
          : `rgba(250, 204, 21, ${pulse})`;
        ctx.lineWidth = Math.max(1.8, r * 0.14);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r * 1.48, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 8. Draw pocketed-animating balls first (so they sit recessed beneath active balls)
    const pocketAnimBalls = opts.balls.filter((b) => b.isPocketed && b.pocketAnim < 1);
    for (const ball of pocketAnimBalls) {
      this.drawBall(ctx, tr, ball, opts.quality, false, false);
    }

    // 9. Draw active balls sorted top-to-bottom for clean slight angled overlap
    const activeBalls = opts.balls
      .filter((b) => !b.isPocketed)
      .sort((a, b) => b.position.y - a.position.y);
    for (const ball of activeBalls) {
      const isCue = ball.id === 0;
      const isLegal = opts.legalTargetIds.includes(ball.id);
      const shouldPulseCue = isCue && opts.isMyTurn && opts.cue.visible;
      this.drawBall(ctx, tr, ball, opts.quality, shouldPulseCue, isLegal && opts.quality === 'high');
    }

    // 10. Animated wooden cue stick
    if (opts.cue.visible && opts.cue.alpha > 0.02) {
      const cueBall = opts.balls.find((b) => b.id === 0 && !b.isPocketed);
      if (cueBall) {
        this.drawCueStick(ctx, tr, cueBall, opts.cue, opts.cueSpinX, opts.cueSpinY);
      }
    }

    // 11. Subtle overhead warm brass parlor lamp specular sheen across table
    if (opts.quality === 'high') {
      const lx = tr.originX + TABLE_WIDTH * 0.5 * tr.scale;
      const ly = tr.originY + TABLE_HEIGHT * 0.5 * tr.scaleY;
      const sheen = ctx.createRadialGradient(
        lx,
        ly,
        0,
        lx,
        ly,
        TABLE_WIDTH * 0.58 * tr.scale,
      );
      sheen.addColorStop(0, 'rgba(255, 248, 224, 0.065)');
      sheen.addColorStop(0.6, 'rgba(255, 248, 224, 0.012)');
      sheen.addColorStop(1, 'rgba(0, 0, 0, 0.14)');
      ctx.fillStyle = sheen;
      ctx.fillRect(
        tr.originX - FRAME_WIDTH * tr.scale,
        tr.originY - FRAME_WIDTH * tr.scaleY,
        (TABLE_WIDTH + FRAME_WIDTH * 2) * tr.scale,
        (TABLE_HEIGHT + FRAME_WIDTH * 2) * tr.scaleY,
      );
    }
  }

  private ensureStaticLayer(
    tr: TableTransform,
    theme: TableTheme,
    quality: PoolGraphicsQuality,
  ): void {
    const key = [
      Math.round(tr.canvasW),
      Math.round(tr.canvasH),
      Math.round(tr.scale * 1000),
      tr.cameraMode,
      theme.id,
      quality,
    ].join('|');

    if (this.staticKey === key && this.staticLayer) return;
    this.staticKey = key;

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(tr.canvasW));
    canvas.height = Math.max(1, Math.round(tr.canvasH));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sx = tr.scale;
    const sy = tr.scaleY;
    const ox = tr.originX;
    const oy = tr.originY;
    const w = TABLE_WIDTH * sx;
    const h = TABLE_HEIGHT * sy;
    const fw = FRAME_WIDTH * sx;
    const fh = FRAME_WIDTH * sy;
    const cw = CUSHION_WIDTH * sx;
    const ch = CUSHION_WIDTH * sy;
    const outerR = Math.max(12, fw * 0.42);

    // Table floor shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.62)';
    ctx.shadowBlur = Math.max(24, fw * 0.9);
    ctx.shadowOffsetY = tr.cameraMode === 'angled' ? Math.max(18, fh * 0.55) : Math.max(10, fh * 0.25);
    ctx.fillStyle = theme.woodOuter;
    this.roundRect(ctx, ox - fw, oy - fh, w + fw * 2, h + fh * 2, outerR);
    ctx.fill();
    ctx.restore();

    // Angled mode table side-apron thickness illusion
    if (tr.cameraMode === 'angled') {
      const skirtH = Math.max(14, fh * 0.44);
      const skirtGrad = ctx.createLinearGradient(0, oy + h + fh - outerR * 0.4, 0, oy + h + fh + skirtH);
      skirtGrad.addColorStop(0, theme.woodInner);
      skirtGrad.addColorStop(1, '#120B07');
      ctx.fillStyle = skirtGrad;
      this.roundRect(ctx, ox - fw + 2, oy + h + fh - outerR * 0.6, w + fw * 2 - 4, skirtH + outerR * 0.6, outerR * 0.6);
      ctx.fill();
    }

    // Outer wooden frame gradient + bevel
    const woodGrad = ctx.createLinearGradient(ox - fw, oy - fh, ox + w + fw, oy + h + fh);
    woodGrad.addColorStop(0, theme.woodHighlight);
    woodGrad.addColorStop(0.28, theme.woodInner);
    woodGrad.addColorStop(0.75, theme.woodOuter);
    woodGrad.addColorStop(1, theme.woodInner);
    ctx.fillStyle = woodGrad;
    this.roundRect(ctx, ox - fw, oy - fh, w + fw * 2, h + fh * 2, outerR);
    ctx.fill();

    // Subtle wood grain streaks on frame
    if (quality !== 'low') {
      ctx.save();
      this.roundRect(ctx, ox - fw, oy - fh, w + fw * 2, h + fh * 2, outerR);
      ctx.clip();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.08)';
      ctx.lineWidth = Math.max(1, sx * 2.5);
      for (let i = 0; i < 42; i++) {
        const yPos = oy - fh + (h + fh * 2) * (i / 42);
        ctx.beginPath();
        ctx.moveTo(ox - fw, yPos);
        ctx.bezierCurveTo(
          ox + w * 0.3,
          yPos + (hash2(i * 3) - 0.5) * 14,
          ox + w * 0.7,
          yPos + (hash2(i * 7) - 0.5) * 14,
          ox + w + fw,
          yPos,
        );
        ctx.stroke();
      }
      ctx.restore();
    }

    // Inner bevel frame highlight
    ctx.strokeStyle = 'rgba(255, 240, 210, 0.16)';
    ctx.lineWidth = 1.5;
    this.roundRect(ctx, ox - fw + 3, oy - fh + 3, w + fw * 2 - 6, h + fh * 2 - 6, outerR - 2);
    ctx.stroke();

    // Brushed metallic corner & side pocket plates
    this.drawMetalPlates(ctx, tr, theme);

    // Cushion recess background
    ctx.fillStyle = theme.cushionShadow;
    this.roundRect(ctx, ox - cw, oy - ch, w + cw * 2, h + ch * 2, Math.max(6, cw * 0.25));
    ctx.fill();

    // Playing surface worsted wool felt
    const feltGrad = ctx.createRadialGradient(
      ox + w * 0.5,
      oy + h * 0.5,
      w * 0.08,
      ox + w * 0.5,
      oy + h * 0.5,
      w * 0.68,
    );
    feltGrad.addColorStop(0, theme.feltCenter);
    feltGrad.addColorStop(1, theme.feltEdge);
    ctx.fillStyle = feltGrad;
    ctx.fillRect(ox - cw * 0.45, oy - ch * 0.45, w + cw * 0.9, h + ch * 0.9);

    // Woven felt micro-texture speckles
    if (quality !== 'low') {
      ctx.save();
      ctx.beginPath();
      ctx.rect(ox - cw * 0.4, oy - ch * 0.4, w + cw * 0.8, h + ch * 0.8);
      ctx.clip();
      const count = quality === 'high' ? 2800 : 1200;
      for (let i = 0; i < count; i++) {
        const px = ox + hash2(i * 1.37) * w;
        const py = oy + hash2(i * 2.91 + 17) * h;
        ctx.fillStyle = i % 2 === 0
          ? `rgba(255,255,255,${theme.feltGrainAlpha * 0.65})`
          : `rgba(0,0,0,${theme.feltGrainAlpha})`;
        ctx.fillRect(px, py, 1.3, 1.3);
      }
      ctx.restore();
    }

    // Cushion strips with beveled 3D lighting
    this.drawCushions(ctx, tr, theme);

    // Crisp recessed shadow cast by cushions onto the felt
    const edgeSh = Math.max(5, 16 * sx);
    const topSh = ctx.createLinearGradient(0, oy, 0, oy + edgeSh);
    topSh.addColorStop(0, 'rgba(0,0,0,0.42)');
    topSh.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = topSh;
    ctx.fillRect(ox, oy, w, edgeSh);

    const botSh = ctx.createLinearGradient(0, oy + h, 0, oy + h - edgeSh);
    botSh.addColorStop(0, 'rgba(0,0,0,0.28)');
    botSh.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = botSh;
    ctx.fillRect(ox, oy + h - edgeSh, w, edgeSh);

    const leftSh = ctx.createLinearGradient(ox, 0, ox + edgeSh, 0);
    leftSh.addColorStop(0, 'rgba(0,0,0,0.34)');
    leftSh.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = leftSh;
    ctx.fillRect(ox, oy, edgeSh, h);

    const rightSh = ctx.createLinearGradient(ox + w, 0, ox + w - edgeSh, 0);
    rightSh.addColorStop(0, 'rgba(0,0,0,0.34)');
    rightSh.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rightSh;
    ctx.fillRect(ox + w - edgeSh, oy, edgeSh, h);

    // Table markings: head string (baulk line), head spot, center spot, foot spot
    ctx.strokeStyle = theme.lineColor;
    ctx.lineWidth = Math.max(1, 2.5 * sx);
    const hsTop = physicsToScreen(tr, HEAD_STRING_X, TABLE_HEIGHT);
    const hsBot = physicsToScreen(tr, HEAD_STRING_X, 0);
    ctx.beginPath();
    ctx.moveTo(hsTop.x, hsTop.y);
    ctx.lineTo(hsBot.x, hsBot.y);
    ctx.stroke();

    const drawSpot = (wx: number, wy: number, rMm: number) => {
      const p = physicsToScreen(tr, wx, wy);
      ctx.fillStyle = theme.lineColor;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(2.2, rMm * sx), 0, Math.PI * 2);
      ctx.fill();
    };
    drawSpot(HEAD_STRING_X, CENTER_Y, 9);
    drawSpot(TABLE_WIDTH * 0.5, CENTER_Y, 6);
    drawSpot(FOOT_SPOT_X, CENTER_Y, 10);

    // Six pocket drop holes (drawn above cushion ends for clean sharp mouths)
    for (const pocket of POCKETS) {
      const p = physicsToScreen(tr, pocket.center.x, pocket.center.y);
      const r = pocket.visualRadius * sx;
      const ry = pocket.visualRadius * sy;

      // Leather lip rim
      ctx.fillStyle = theme.pocketLip;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * 1.15, ry * 1.15, 0, 0, Math.PI * 2);
      ctx.fill();

      // Deep dark well
      const holeGrad = ctx.createRadialGradient(p.x, p.y, r * 0.15, p.x, p.y, r * 1.05);
      holeGrad.addColorStop(0, '#000000');
      holeGrad.addColorStop(0.75, theme.pocketVoid);
      holeGrad.addColorStop(1, '#1C1712');
      ctx.fillStyle = holeGrad;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * 1.02, ry * 1.02, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mother-of-pearl diamond sights inlaid along wooden frame
    this.drawDiamonds(ctx, tr, theme);

    this.staticLayer = canvas;
  }

  private drawMetalPlates(ctx: CanvasRenderingContext2D, tr: TableTransform, theme: TableTheme): void {
    const sx = tr.scale;
    const sy = tr.scaleY;
    const ox = tr.originX;
    const oy = tr.originY;
    const w = TABLE_WIDTH * sx;
    const h = TABLE_HEIGHT * sy;
    const fw = FRAME_WIDTH * sx;
    const fh = FRAME_WIDTH * sy;
    const plateLen = fw * 1.38;
    const plateThick = fw * 0.34;

    ctx.save();
    ctx.fillStyle = theme.metalColor;
    ctx.globalAlpha = 0.85;

    // 4 subtle corner caps
    const corners = [
      { x: ox - fw, y: oy - fh, rx: 1, ry: 1 },
      { x: ox + w + fw, y: oy - fh, rx: -1, ry: 1 },
      { x: ox + w + fw, y: oy + h + fh, rx: -1, ry: -1 },
      { x: ox - fw, y: oy + h + fh, rx: 1, ry: -1 },
    ];
    for (const c of corners) {
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x + c.rx * plateLen, c.y);
      ctx.lineTo(c.x + c.rx * plateLen, c.y + c.ry * plateThick * 0.65);
      ctx.lineTo(c.x + c.rx * plateThick * 0.65, c.y + c.ry * plateThick * 0.65);
      ctx.lineTo(c.x + c.rx * plateThick * 0.65, c.y + c.ry * plateLen);
      ctx.lineTo(c.x, c.y + c.ry * plateLen);
      ctx.closePath();
      ctx.fill();
    }

    // 2 side pocket plates
    const sideW = fw * 1.15;
    ctx.fillRect(ox + w * 0.5 - sideW * 0.5, oy - fh, sideW, plateThick * 0.5);
    ctx.fillRect(ox + w * 0.5 - sideW * 0.5, oy + h + fh - plateThick * 0.5, sideW, plateThick * 0.5);
    ctx.restore();
  }

  private drawCushions(ctx: CanvasRenderingContext2D, tr: TableTransform, theme: TableTheme): void {
    const drawPoly = (pts: Vector2[], fill: string, highlightEdge?: [Vector2, Vector2]) => {
      ctx.beginPath();
      pts.forEach((p, i) => {
        const sp = physicsToScreen(tr, p.x, p.y);
        if (i === 0) ctx.moveTo(sp.x, sp.y);
        else ctx.lineTo(sp.x, sp.y);
      });
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (highlightEdge) {
        const a = physicsToScreen(tr, highlightEdge[0].x, highlightEdge[0].y);
        const b = physicsToScreen(tr, highlightEdge[1].x, highlightEdge[1].y);
        ctx.strokeStyle = theme.cushionHighlight;
        ctx.lineWidth = Math.max(1.2, tr.scale * 4.5);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    };

    const cw = CUSHION_WIDTH;
    const co = CORNER_POCKET_OFFSET;
    const so = SIDE_POCKET_HALF_WIDTH;
    const bevel = 32;
    const sideBevel = 16;
    const mid = TABLE_WIDTH / 2;

    // Bottom-left cushion (y = 0)
    drawPoly(
      [
        { x: co - bevel, y: -cw },
        { x: mid - so + sideBevel, y: -cw },
        { x: mid - so, y: 0 },
        { x: co, y: 0 },
      ],
      theme.cushionColor,
      [{ x: co, y: 0 }, { x: mid - so, y: 0 }],
    );
    // Bottom-right cushion
    drawPoly(
      [
        { x: mid + so - sideBevel, y: -cw },
        { x: TABLE_WIDTH - co + bevel, y: -cw },
        { x: TABLE_WIDTH - co, y: 0 },
        { x: mid + so, y: 0 },
      ],
      theme.cushionColor,
      [{ x: mid + so, y: 0 }, { x: TABLE_WIDTH - co, y: 0 }],
    );
    // Top-left cushion (y = TABLE_HEIGHT)
    drawPoly(
      [
        { x: co - bevel, y: TABLE_HEIGHT + cw },
        { x: mid - so + sideBevel, y: TABLE_HEIGHT + cw },
        { x: mid - so, y: TABLE_HEIGHT },
        { x: co, y: TABLE_HEIGHT },
      ],
      theme.cushionColor,
      [{ x: co, y: TABLE_HEIGHT }, { x: mid - so, y: TABLE_HEIGHT }],
    );
    // Top-right cushion
    drawPoly(
      [
        { x: mid + so - sideBevel, y: TABLE_HEIGHT + cw },
        { x: TABLE_WIDTH - co + bevel, y: TABLE_HEIGHT + cw },
        { x: TABLE_WIDTH - co, y: TABLE_HEIGHT },
        { x: mid + so, y: TABLE_HEIGHT },
      ],
      theme.cushionColor,
      [{ x: mid + so, y: TABLE_HEIGHT }, { x: TABLE_WIDTH - co, y: TABLE_HEIGHT }],
    );
    // Left cushion (x = 0)
    drawPoly(
      [
        { x: -cw, y: co - bevel },
        { x: -cw, y: TABLE_HEIGHT - co + bevel },
        { x: 0, y: TABLE_HEIGHT - co },
        { x: 0, y: co },
      ],
      theme.cushionColor,
      [{ x: 0, y: co }, { x: 0, y: TABLE_HEIGHT - co }],
    );
    // Right cushion (x = TABLE_WIDTH)
    drawPoly(
      [
        { x: TABLE_WIDTH + cw, y: co - bevel },
        { x: TABLE_WIDTH + cw, y: TABLE_HEIGHT - co + bevel },
        { x: TABLE_WIDTH, y: TABLE_HEIGHT - co },
        { x: TABLE_WIDTH, y: co },
      ],
      theme.cushionColor,
      [{ x: TABLE_WIDTH, y: co }, { x: TABLE_WIDTH, y: TABLE_HEIGHT - co }],
    );
  }

  private drawDiamonds(ctx: CanvasRenderingContext2D, tr: TableTransform, theme: TableTheme): void {
    const sx = tr.scale;
    const sy = tr.scaleY;
    const railMid = CUSHION_WIDTH + (FRAME_WIDTH - CUSHION_WIDTH) * 0.5;
    const rx = Math.max(3, 12 * sx);
    const ry = Math.max(2, 7.5 * sy);

    const drawDiamond = (wx: number, wy: number, vertical: boolean) => {
      const p = physicsToScreen(tr, wx, wy);
      ctx.fillStyle = theme.diamondColor;
      ctx.beginPath();
      if (vertical) {
        ctx.moveTo(p.x, p.y - rx);
        ctx.lineTo(p.x + ry, p.y);
        ctx.lineTo(p.x, p.y + rx);
        ctx.lineTo(p.x - ry, p.y);
      } else {
        ctx.moveTo(p.x, p.y - ry);
        ctx.lineTo(p.x + rx, p.y);
        ctx.lineTo(p.x, p.y + ry);
        ctx.lineTo(p.x - rx, p.y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    };

    // 6 diamonds along top & bottom long rails (skip center side pockets at 4/8)
    for (let i = 1; i <= 7; i++) {
      if (i === 4) continue;
      const x = (TABLE_WIDTH * i) / 8;
      drawDiamond(x, -railMid, true);
      drawDiamond(x, TABLE_HEIGHT + railMid, true);
    }
    // 3 diamonds along left & right short rails
    for (let i = 1; i <= 3; i++) {
      const y = (TABLE_HEIGHT * i) / 4;
      drawDiamond(-railMid, y, false);
      drawDiamond(TABLE_WIDTH + railMid, y, false);
    }
  }

  private drawBallInHandZone(
    ctx: CanvasRenderingContext2D,
    tr: TableTransform,
    mode: 'kitchen' | 'anywhere',
    pulseTime: number,
  ): void {
    const tl = physicsToScreen(tr, 0, TABLE_HEIGHT);
    const maxX = mode === 'kitchen' ? HEAD_STRING_X : TABLE_WIDTH;
    const br = physicsToScreen(tr, maxX, 0);
    const alpha = 0.08 + Math.sin(pulseTime * 3.5) * 0.03;

    ctx.save();
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.fillRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
    ctx.strokeStyle = `rgba(254, 240, 138, ${0.42 + Math.sin(pulseTime * 3.5) * 0.16})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(tl.x + 2, tl.y + 2, br.x - tl.x - 4, br.y - tl.y - 4);
    ctx.restore();
  }

  private drawPocketHighlights(
    ctx: CanvasRenderingContext2D,
    tr: TableTransform,
    interactive: boolean,
    calledPocket: number,
    hoveredPocket: number,
    pulseTime: number,
  ): void {
    for (const pocket of POCKETS) {
      const isCalled = pocket.id === calledPocket;
      const isHover = interactive && pocket.id === hoveredPocket;
      if (!interactive && !isCalled) continue;

      const p = physicsToScreen(tr, pocket.center.x, pocket.center.y);
      const r = pocket.visualRadius * tr.scale;
      const pulse = 1 + Math.sin(pulseTime * 5) * 0.06;

      ctx.save();
      if (isCalled) {
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = Math.max(3, tr.scale * 11);
        ctx.fillStyle = 'rgba(250, 204, 21, 0.24)';
      } else if (isHover) {
        ctx.strokeStyle = '#86EFAC';
        ctx.lineWidth = Math.max(2.5, tr.scale * 9);
        ctx.fillStyle = 'rgba(134, 239, 172, 0.2)';
      } else {
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
        ctx.lineWidth = Math.max(2, tr.scale * 6);
        ctx.fillStyle = 'rgba(250, 204, 21, 0.08)';
      }
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * 1.28 * pulse, r * 1.28 * (tr.scaleY / tr.scale) * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawTrajectory(
    ctx: CanvasRenderingContext2D,
    tr: TableTransform,
    pred: TrajectoryPrediction,
    isMyTurn: boolean,
  ): void {
    if (!isMyTurn) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const drawPolyline = (pts: Vector2[], color: string, width: number, dashed = false) => {
      if (pts.length < 2) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dashed ? [Math.max(4, width * 2.6), Math.max(4, width * 2.4)] : []);
      ctx.beginPath();
      pts.forEach((pt, idx) => {
        const sp = physicsToScreen(tr, pt.x, pt.y);
        if (idx === 0) ctx.moveTo(sp.x, sp.y);
        else ctx.lineTo(sp.x, sp.y);
      });
      ctx.stroke();
    };

    const r = BALL_RADIUS * tr.scale;
    const baseW = Math.max(1.5, r * 0.13);

    // Primary cue path
    drawPolyline(
      pred.cuePath,
      pred.isIllegalTarget ? 'rgba(248, 113, 113, 0.85)' : 'rgba(255, 255, 255, 0.84)',
      baseW,
      true,
    );

    // Cushion bounce path (when aiming at a rail before any object ball)
    if (pred.cueRailBouncePath.length > 1) {
      drawPolyline(pred.cueRailBouncePath, 'rgba(255, 255, 255, 0.45)', baseW * 0.85, true);
    }

    // Object ball path after ghost-ball contact
    if (pred.objectPath.length > 1) {
      drawPolyline(
        pred.objectPath,
        pred.isIllegalTarget
          ? 'rgba(248, 113, 113, 0.82)'
          : pred.objectPocketId !== null
            ? 'rgba(74, 222, 128, 0.92)'
            : 'rgba(254, 240, 138, 0.88)',
        baseW * 1.1,
        false,
      );
    }

    // Cue ball post-contact deflection path (incorporates spin/follow/draw!)
    if (pred.cuePostContactPath.length > 1) {
      drawPolyline(pred.cuePostContactPath, 'rgba(186, 230, 253, 0.68)', baseW * 0.9, true);
    }

    // Ghost ball indicator circle at exact contact location
    if (pred.ghostBallCenter) {
      const gp = physicsToScreen(tr, pred.ghostBallCenter.x, pred.ghostBallCenter.y);
      ctx.setLineDash([]);
      ctx.fillStyle = pred.isIllegalTarget
        ? 'rgba(239, 68, 68, 0.18)'
        : 'rgba(255, 255, 255, 0.14)';
      ctx.strokeStyle = pred.isIllegalTarget
        ? 'rgba(248, 113, 113, 0.95)'
        : 'rgba(255, 255, 255, 0.88)';
      ctx.lineWidth = Math.max(1.4, r * 0.1);
      ctx.beginPath();
      ctx.ellipse(gp.x, gp.y, r, r * (tr.scaleY / tr.scale), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (pred.isIllegalTarget) {
        const xOff = r * 0.48;
        ctx.beginPath();
        ctx.moveTo(gp.x - xOff, gp.y - xOff);
        ctx.lineTo(gp.x + xOff, gp.y + xOff);
        ctx.moveTo(gp.x + xOff, gp.y - xOff);
        ctx.lineTo(gp.x - xOff, gp.y + xOff);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawMotionStreaks(ctx: CanvasRenderingContext2D, tr: TableTransform, balls: BallPhysicsState[]): void {
    const r = BALL_RADIUS * tr.scale;
    ctx.save();
    for (const b of balls) {
      if (b.isPocketed) continue;
      const spd = Math.hypot(b.velocity.x, b.velocity.y);
      if (spd < 950) continue;
      const app = getBallAppearance(b.id);
      const sp = physicsToScreen(tr, b.position.x, b.position.y);
      const trailLen = Math.min(r * 3.2, (spd / 3200) * r * 2.2);
      const ux = b.velocity.x / spd;
      const uy = -b.velocity.y / spd;
      const grad = ctx.createLinearGradient(sp.x, sp.y, sp.x - ux * trailLen, sp.y - uy * trailLen);
      grad.addColorStop(0, app.id === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.16)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = r * 1.45;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y);
      ctx.lineTo(sp.x - ux * trailLen, sp.y - uy * trailLen);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawBall(
    ctx: CanvasRenderingContext2D,
    tr: TableTransform,
    ball: BallPhysicsState,
    quality: PoolGraphicsQuality,
    pulseCue: boolean,
    subtleTargetHalo: boolean,
  ): void {
    const app = getBallAppearance(ball.id);
    const sp = physicsToScreen(tr, ball.position.x, ball.position.y);
    const shrink = ball.isPocketed ? Math.max(0.28, 1 - ball.pocketAnim * 0.65) : 1;
    const alpha = ball.isPocketed ? Math.max(0, 1 - ball.pocketAnim * 0.92) : 1;
    const r = Math.max(2.5, BALL_RADIUS * tr.scale * shrink);

    if (alpha <= 0.02) return;

    ctx.save();
    ctx.globalAlpha = alpha;

    // Ground contact shadow (slightly offset away from overhead center lamp)
    if (!ball.isPocketed) {
      const lampDx = (ball.position.x - TABLE_WIDTH * 0.5) / TABLE_WIDTH;
      const lampDy = (TABLE_HEIGHT * 0.5 - ball.position.y) / TABLE_HEIGHT;
      const shX = sp.x + lampDx * r * 0.5 + r * 0.12;
      const shY = sp.y + lampDy * r * 0.4 + r * 0.18;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.beginPath();
      ctx.ellipse(shX, shY, r * 1.04, r * 0.96, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (subtleTargetHalo && !ball.isPocketed && ball.id !== 0) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r + 2.2, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (pulseCue) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r + 2.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Clip to sphere silhouette
    ctx.save();
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
    ctx.clip();

    // Base coat (ivory for cue & stripes, rich phenolic color for solids & 8-ball)
    ctx.fillStyle = app.isStripe ? '#F8F5EE' : app.color;
    ctx.fillRect(sp.x - r, sp.y - r, r * 2, r * 2);

    // True 3D stripe band oriented by ball quaternion!
    if (app.isStripe) {
      // Local pole axis (0, 0, 1) rotated by ball orientation; band lies near equator |dot(p, axis)| <= 0.5
      const [ax, ay, az] = rotateVecByQuat(ball.orientation, 0, 0, 1);
      // Draw stripe using screen-space normal (ax, -ay, az)
      const ny = -ay;
      const tiltAngle = Math.atan2(ny, ax);
      const planarLen = Math.hypot(ax, ny);

      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.rotate(tiltAngle);
      ctx.fillStyle = app.color;

      if (planarLen < 0.14) {
        // Pole pointing straight toward camera: stripe forms outer ring around white pole cap
        ctx.fillRect(-r, -r, r * 2, r * 2);
        ctx.fillStyle = '#F8F5EE';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Project equator band as smooth curved fill between front/back ellipses
        const bandHalf = r * 0.52;
        const proj = Math.abs(az);
        const rx = r * 1.15;
        const ryTop = Math.max(0.1, proj * r * 0.54);
        ctx.beginPath();
        ctx.ellipse(0, 0, bandHalf + rx * 0.1, r * 1.12, 0, 0, Math.PI * 2);
        ctx.fill();

        // Cut two ivory polar caps scaled by equator tilt
        const capOffset = Math.max(bandHalf * 0.92, r * (1 - proj * 0.45) * 0.85);
        ctx.fillStyle = '#F8F5EE';
        ctx.beginPath();
        ctx.ellipse(capOffset, 0, r * 0.62, r * 1.05, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(-capOffset, 0, r * 0.62, r * 1.05, 0, 0, Math.PI * 2);
        ctx.fill();
        // Suppress unused var lint nicely
        void ryTop;
      }
      ctx.restore();
    }

    // Dual opposing number medallions driven by ball quaternion so numbers visibly roll!
    if (ball.id > 0) {
      const poles: [number, number, number][] = [
        rotateVecByQuat(ball.orientation, 0, 1, 0),
        rotateVecByQuat(ball.orientation, 0, -1, 0),
      ];
      for (const [px, py, pz] of poles) {
        if (pz <= 0.12) continue; // on back side of ball
        const mx = sp.x + px * r * 0.94;
        const my = sp.y - py * r * 0.94;
        const badgeR = r * 0.43;
        const foreshorten = Math.max(0.22, pz);
        const rot = Math.atan2(-py, px);

        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(rot);
        ctx.scale(foreshorten, 1);

        ctx.fillStyle = '#FAF8F2';
        ctx.beginPath();
        ctx.arc(0, 0, badgeR, 0, Math.PI * 2);
        ctx.fill();

        if (r >= 6.5) {
          ctx.fillStyle = app.numberColor;
          ctx.font = `700 ${Math.max(5.5, badgeR * 1.25).toFixed(1)}px ui-sans-serif, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(app.label, 0, badgeR * 0.06);
        }
        ctx.restore();
      }
    } else if (quality !== 'low') {
      // Subtle classic measles red dot indicator on cue ball so spin is visually legible!
      const dots: [number, number, number][] = [
        rotateVecByQuat(ball.orientation, 0, 0, 1),
        rotateVecByQuat(ball.orientation, 0, 1, 0),
        rotateVecByQuat(ball.orientation, 1, 0, 0),
        rotateVecByQuat(ball.orientation, 0, 0, -1),
        rotateVecByQuat(ball.orientation, 0, -1, 0),
        rotateVecByQuat(ball.orientation, -1, 0, 0),
      ];
      ctx.fillStyle = 'rgba(200, 38, 38, 0.72)';
      for (const [dx, dy, dz] of dots) {
        if (dz <= 0.15) continue;
        ctx.beginPath();
        ctx.arc(sp.x + dx * r * 0.88, sp.y - dy * r * 0.88, Math.max(1.2, r * 0.12 * dz), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 3D spherical lighting shading & phenolic glossy specular highlight
    const sphereShade = ctx.createRadialGradient(
      sp.x - r * 0.34,
      sp.y - r * 0.36,
      r * 0.08,
      sp.x,
      sp.y,
      r * 1.05,
    );
    sphereShade.addColorStop(0, 'rgba(255, 255, 255, 0.44)');
    sphereShade.addColorStop(0.28, 'rgba(255, 255, 255, 0.06)');
    sphereShade.addColorStop(0.7, 'rgba(0, 0, 0, 0.1)');
    sphereShade.addColorStop(1, 'rgba(0, 0, 0, 0.48)');
    ctx.fillStyle = sphereShade;
    ctx.fillRect(sp.x - r, sp.y - r, r * 2, r * 2);

    // Crisp bright overhead specular reflection spot
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.beginPath();
    ctx.ellipse(sp.x - r * 0.33, sp.y - r * 0.35, r * 0.22, r * 0.14, -0.65, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore(); // end sphere clip

    // Thin edge outline for sharp contrast on dark themes
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  private drawCueStick(
    ctx: CanvasRenderingContext2D,
    tr: TableTransform,
    cueBall: BallPhysicsState,
    cue: CueRenderState,
    spinX: number,
    spinY: number,
  ): void {
    const sp = physicsToScreen(tr, cueBall.position.x, cueBall.position.y);
    // Screen angle from physics angle (flip Y)
    const dirX = Math.cos(cue.angle);
    const dirY = -Math.sin(cue.angle);
    const screenAngle = Math.atan2(dirY, dirX);

    const sx = tr.scale;
    const tipGap = (BALL_RADIUS + 18) * sx + cue.pullback * 260 * sx - cue.strikeOffset * sx;
    const cueLen = 1480 * sx;
    const tipHalfW = Math.max(2.2, 6.2 * sx);
    const buttHalfW = Math.max(4.8, 16.5 * sx);

    // Subtle visual cue offset reflecting side English (spinX)
    const lateralOffset = spinX * BALL_RADIUS * 0.55 * sx;
    void spinY;

    ctx.save();
    ctx.globalAlpha = cue.alpha;
    ctx.translate(sp.x, sp.y);
    ctx.rotate(screenAngle + Math.PI); // draw extending behind cue ball
    ctx.translate(tipGap, lateralOffset);

    // Soft cast shadow on cloth
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.beginPath();
    ctx.moveTo(0, tipHalfW + 4);
    ctx.lineTo(cueLen, buttHalfW + 10);
    ctx.lineTo(cueLen, -buttHalfW + 10);
    ctx.lineTo(0, -tipHalfW + 4);
    ctx.closePath();
    ctx.fill();

    // Maple shaft (tip -> 52% of cue)
    const shaftLen = cueLen * 0.52;
    const shaftMidW = tipHalfW + (buttHalfW - tipHalfW) * 0.52;
    const shaftGrad = ctx.createLinearGradient(0, -shaftMidW, 0, shaftMidW);
    shaftGrad.addColorStop(0, '#F5E7CE');
    shaftGrad.addColorStop(0.4, '#E8CEAA');
    shaftGrad.addColorStop(1, '#B38D5D');
    ctx.fillStyle = shaftGrad;
    ctx.beginPath();
    ctx.moveTo(14 * sx, -tipHalfW);
    ctx.lineTo(shaftLen, -shaftMidW);
    ctx.lineTo(shaftLen, shaftMidW);
    ctx.lineTo(14 * sx, tipHalfW);
    ctx.closePath();
    ctx.fill();

    // Blue chalked leather tip + ivory ferrule
    ctx.fillStyle = '#3B82F6';
    ctx.beginPath();
    ctx.roundRect(-2 * sx, -tipHalfW, 8 * sx, tipHalfW * 2, 2);
    ctx.fill();
    ctx.fillStyle = '#F7F3E9';
    ctx.fillRect(6 * sx, -tipHalfW, 11 * sx, tipHalfW * 2);

    // Brass joint collar
    ctx.fillStyle = '#D4AF5A';
    ctx.fillRect(shaftLen, -shaftMidW, 18 * sx, shaftMidW * 2);

    // Walnut butt (52% -> 100%)
    const buttGrad = ctx.createLinearGradient(0, -buttHalfW, 0, buttHalfW);
    buttGrad.addColorStop(0, '#6B3B1E');
    buttGrad.addColorStop(0.35, '#422210');
    buttGrad.addColorStop(1, '#1E0F06');
    ctx.fillStyle = buttGrad;
    ctx.beginPath();
    ctx.moveTo(shaftLen + 18 * sx, -shaftMidW);
    ctx.lineTo(cueLen - 16 * sx, -buttHalfW);
    ctx.lineTo(cueLen - 16 * sx, buttHalfW);
    ctx.lineTo(shaftLen + 18 * sx, shaftMidW);
    ctx.closePath();
    ctx.fill();

    // Linen grip wrap
    const wrapStart = cueLen * 0.66;
    const wrapEnd = cueLen * 0.87;
    const w1 = tipHalfW + (buttHalfW - tipHalfW) * 0.66;
    const w2 = tipHalfW + (buttHalfW - tipHalfW) * 0.87;
    ctx.fillStyle = '#1E1B18';
    ctx.beginPath();
    ctx.moveTo(wrapStart, -w1);
    ctx.lineTo(wrapEnd, -w2);
    ctx.lineTo(wrapEnd, w2);
    ctx.lineTo(wrapStart, w1);
    ctx.closePath();
    ctx.fill();

    // Rubber bumper
    ctx.fillStyle = '#0D0D0D';
    ctx.beginPath();
    ctx.roundRect(cueLen - 16 * sx, -buttHalfW * 0.94, 18 * sx, buttHalfW * 1.88, 3);
    ctx.fill();

    ctx.restore();
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ): void {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }
}
