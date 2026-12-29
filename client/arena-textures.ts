import * as T from 'three';

type Paint = (ctx: CanvasRenderingContext2D, size: number) => void;
export function painted(size: number, paint: Paint) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  paint(canvas.getContext('2d')!, size);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
/** Diagonal warning stripes inside a rectangle. */
export function stripes(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  step: number,
  light = '#ffc34a',
  dark = '#141f2b',
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();
  ctx.fillStyle = dark;
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = light;
  for (let at = x - height - step; at < x + width + step; at += step * 2) {
    ctx.beginPath();
    ctx.moveTo(at, y + height);
    ctx.lineTo(at + step, y + height);
    ctx.lineTo(at + step + height, y);
    ctx.lineTo(at + height, y);
    ctx.fill();
  }
  ctx.restore();
}
function grime(ctx: CanvasRenderingContext2D, size: number, amount: number) {
  let seed = 4711;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < amount; i++) {
    const long = random() > 0.6;
    ctx.fillStyle = random() > 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.09)';
    ctx.fillRect(
      random() * size,
      random() * size,
      long ? 20 + random() * 90 : 3 + random() * 9,
      long ? 1.5 : 3 + random() * 7,
    );
  }
}
/** Share of the picture, from the bottom, that belongs to the plate's side walls. */
export const PLATE_WALL = 0.08;
export interface PlateLook {
  ring: number;
  gate: boolean;
}
const PLATE_TONES = ['#4c6178', '#43566c', '#3b4d62'] as const;
/** v = 0 is the inner edge (after the wall strip), v = 1 the outer edge. */
export function plateTexture({ ring, gate }: PlateLook, glow: boolean) {
  return painted(512, (ctx, size) => {
    const top = size * (1 - PLATE_WALL);
    ctx.fillStyle = glow ? '#474747' : PLATE_TONES[ring];
    ctx.fillRect(0, 0, size, size);
    if (!glow) {
      const shade = ctx.createLinearGradient(0, 0, 0, top);
      shade.addColorStop(0, 'rgba(10,18,30,.32)');
      shade.addColorStop(0.5, 'rgba(255,255,255,.05)');
      shade.addColorStop(1, 'rgba(10,18,30,.18)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, size, top);
      grime(ctx, size, 170);
      ctx.strokeStyle = 'rgba(8,14,22,.5)';
      ctx.lineWidth = 4;
      for (const y of [0.36, 0.68]) {
        ctx.beginPath();
        ctx.moveTo(0, top * y);
        ctx.lineTo(size, top * y);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(size / 2, top * 0.36);
      ctx.lineTo(size / 2, top * 0.68);
      ctx.stroke();
      ctx.fillStyle = 'rgba(8,14,22,.6)';
      for (const x of [0.2, 0.38, 0.62, 0.8])
        for (const y of [0.41, 0.63]) {
          ctx.beginPath();
          ctx.arc(size * x, top * y, 5, 0, 7);
          ctx.fill();
        }
    }
    // The outer edge is the top of the canvas, because textures are flipped vertically.
    if (gate) {
      if (glow) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, 26);
      } else {
        stripes(ctx, 0, 0, size, 64, 34, '#ff5a3c', '#2a1016');
        ctx.fillStyle = '#ff5a3c';
        for (const y of [150, 205]) {
          ctx.beginPath();
          ctx.moveTo(size / 2 - 74, y);
          ctx.lineTo(size / 2, y - 50);
          ctx.lineTo(size / 2 + 74, y);
          ctx.lineTo(size / 2 + 74, y + 24);
          ctx.lineTo(size / 2, y - 24);
          ctx.lineTo(size / 2 - 74, y + 24);
          ctx.fill();
        }
      }
    } else if (glow) {
      ctx.fillStyle = '#d8d8d8';
      ctx.fillRect(0, 0, size, 12);
    } else {
      stripes(ctx, 0, 0, size, 40, 26, ring === 2 ? '#ffc34a' : '#c9a14e');
    }
    ctx.fillStyle = glow ? '#050505' : '#1b2633';
    ctx.fillRect(0, top, size, size - top);
    if (glow) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, top + 2, size, 12);
    }
  });
}
export function coreTexture(glow: boolean) {
  return painted(1024, (ctx, size) => {
    const c = size / 2;
    ctx.fillStyle = glow ? '#101010' : '#576d85';
    ctx.fillRect(0, 0, size, size);
    if (!glow) grime(ctx, size, 260);
    const ring = (radius: number, width: number, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(c, c, radius, 0, 7);
      ctx.stroke();
    };
    if (glow) {
      ring(c * 0.93, 10, '#ffffff');
      ring(c * 0.36, 9, '#ffffff');
      return;
    }
    ring(c * 0.93, 10, '#ffe2a0');
    ring(c * 0.64, c * 0.34, '#22364a');
    ring(c * 0.36, 9, '#ffe2a0');
    ctx.fillStyle = '#ffc34a';
    ctx.font = "120px 'Bungee', 'Arial Black', sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const text = 'TURBO RUMBLE · ARENA · ';
    for (let i = 0; i < text.length; i++) {
      const angle = (i / text.length) * Math.PI * 2;
      ctx.save();
      ctx.translate(c + Math.sin(angle) * c * 0.64, c - Math.cos(angle) * c * 0.64);
      ctx.rotate(angle);
      ctx.fillText(text[i], 0, 6);
      ctx.restore();
    }
  });
}
export const targetTexture = () =>
  painted(256, (ctx, size) => {
    const c = size / 2;
    const glow = ctx.createRadialGradient(c, c, 10, c, c, c);
    glow.addColorStop(0, 'rgba(255,70,40,.75)');
    glow.addColorStop(0.75, 'rgba(255,50,30,.35)');
    glow.addColorStop(1, 'rgba(255,40,20,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#ffd9c8';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(c, c, c * 0.88, 0, 7);
    ctx.stroke();
    ctx.lineWidth = 7;
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.translate(c, c);
      ctx.rotate((i * Math.PI) / 2);
      ctx.beginPath();
      ctx.moveTo(0, -c * 0.88);
      ctx.lineTo(0, -c * 0.5);
      ctx.stroke();
      ctx.restore();
    }
  });
export const ringTexture = () =>
  painted(256, (ctx, size) => {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.46, 0, 7);
    ctx.stroke();
  });
export const laneTexture = () => {
  const texture = painted(128, (ctx, size) => {
    ctx.fillStyle = 'rgba(255,60,30,.38)';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#ffd3bd';
    ctx.fillRect(0, 0, 7, size);
    ctx.fillRect(size - 7, 0, 7, size);
    ctx.beginPath();
    ctx.moveTo(20, 78);
    ctx.lineTo(64, 34);
    ctx.lineTo(108, 78);
    ctx.lineTo(108, 104);
    ctx.lineTo(64, 60);
    ctx.lineTo(20, 104);
    ctx.fill();
  });
  texture.wrapT = T.RepeatWrapping;
  return texture;
};
export const stripeTexture = (light = '#ffc34a', dark = '#17212c') => {
  const texture = painted(128, (ctx, size) => stripes(ctx, 0, 0, size, size, 32, light, dark));
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  return texture;
};
export const glowTexture = () =>
  painted(128, (ctx, size) => {
    const c = size / 2,
      glow = ctx.createRadialGradient(c, c, 0, c, c, c);
    glow.addColorStop(0, 'rgba(255,255,255,1)');
    glow.addColorStop(0.25, 'rgba(255,255,255,.5)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size, size);
  });
