/** Textures drawn with the 2D canvas: signs, the noren curtain and speech bubbles. */
import { CanvasTexture, SRGBColorSpace } from 'three';

export function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, width, height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

interface EmblemColors {
  fries: string;
  sauce: string;
  cone: string;
}

/** The PatatSaus emblem (a cone of fries with a dollop of sauce), centred at cx, cy with size s. */
export function drawEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  colors: EmblemColors,
): void {
  ctx.fillStyle = colors.fries;
  const fries: [number, number, number, number][] = [
    [-0.27, -0.1, 0.32, -0.21],
    [-0.13, -0.22, 0.42, -0.09],
    [0, -0.28, 0.48, 0],
    [0.13, -0.2, 0.4, 0.09],
    [0.27, -0.08, 0.3, 0.21],
  ];
  for (const [x, top, h, rot] of fries) {
    ctx.save();
    ctx.translate(cx + x * s, cy + (top + h) * s * 0.5);
    ctx.rotate(rot);
    ctx.fillRect(-0.045 * s, -h * s * 0.5 - (top < -0.2 ? 0.08 * s : 0), 0.09 * s, h * s);
    ctx.restore();
  }
  ctx.fillStyle = colors.sauce;
  ctx.beginPath();
  ctx.ellipse(cx - 0.1 * s, cy + 0.04 * s, 0.13 * s, 0.09 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 0.08 * s, cy + 0.03 * s, 0.14 * s, 0.1 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = colors.cone;
  ctx.beginPath();
  ctx.moveTo(cx - 0.33 * s, cy + 0.1 * s);
  ctx.lineTo(cx + 0.33 * s, cy + 0.1 * s);
  ctx.lineTo(cx + 0.21 * s, cy + 0.48 * s);
  ctx.lineTo(cx - 0.21 * s, cy + 0.48 * s);
  ctx.closePath();
  ctx.fill();
}

export type BubbleKind = 'dots' | 'quest' | 'ready';

/** Comic speech bubble shown above a fry: "..." for chatter, "!" for a quest, "?" for a quest to hand in. */
export function bubbleTexture(kind: BubbleKind): CanvasTexture {
  return canvasTexture(128, 96, (ctx) => {
    const fill = kind === 'dots' ? '#ffffff' : '#f2d06b';
    ctx.fillStyle = fill;
    ctx.strokeStyle = '#1b1d2e';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.roundRect(8, 8, 112, 60, 26);
    ctx.moveTo(48, 66);
    ctx.lineTo(40, 90);
    ctx.lineTo(66, 66);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = fill;
    ctx.fillRect(44, 60, 20, 10);
    ctx.fillStyle = '#1b1d2e';
    if (kind === 'dots') {
      for (const x of [42, 64, 86]) {
        ctx.beginPath();
        ctx.arc(x, 38, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.font = '900 50px "Zen Maru Gothic", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(kind === 'quest' ? '!' : '?', 64, 40);
    }
  });
}
