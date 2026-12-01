import React, { useEffect, useRef, useState } from 'react';
import { Grid3X3, ZoomIn, ZoomOut } from 'lucide-react';
import { hexToRgb, rgbToHex } from '../engine/procedural';
import {
  OutputMapMode,
  PaintSettings,
  StampShape,
  TextureResolution,
  ViewportMode,
} from '../types/texture';
import { Material3DPreview } from './Material3DPreview';

interface TextureViewportProps {
  resolution: TextureResolution;
  viewportMode: ViewportMode;
  outputMode: OutputMapMode;
  onOutputModeChange: (mode: OutputMapMode) => void;
  finalImageData: ImageData | null;
  paintCanvasRef: React.MutableRefObject<HTMLCanvasElement | null>;
  paintSettings: PaintSettings;
  onColorPicked: (hex: string) => void;
  onPaintCommit: () => void;
  scanlineY: number;
  showScanlineOverlay: boolean;
  onScanlineYChange: (y: number) => void;
}

function drawStamp(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  shape: StampShape,
  color: string,
  opacity: number
) {
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.5, size * 0.12);
  const r = size * 0.5;

  if (shape === 'rivet') {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.65, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - r * 0.4, y);
    ctx.lineTo(x + r * 0.4, y);
    ctx.stroke();
  } else if (shape === 'hex') {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 6;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.35, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape === 'crosshair') {
    ctx.beginPath();
    ctx.arc(x, y, r * 0.72, 0, Math.PI * 2);
    ctx.moveTo(x - r, y);
    ctx.lineTo(x + r, y);
    ctx.moveTo(x, y - r);
    ctx.lineTo(x, y + r);
    ctx.stroke();
  } else {
    // Vent grid
    const cell = (r * 2) / 3;
    for (let gy = -1; gy <= 1; gy++) {
      for (let gx = -1; gx <= 1; gx++) {
        ctx.fillRect(
          x + gx * cell - cell * 0.32,
          y + gy * cell - cell * 0.32,
          cell * 0.64,
          cell * 0.64
        );
      }
    }
  }
  ctx.restore();
}

export const TextureViewport: React.FC<TextureViewportProps> = ({
  resolution,
  viewportMode,
  outputMode,
  onOutputModeChange,
  finalImageData,
  paintCanvasRef,
  paintSettings,
  onColorPicked,
  onPaintCommit,
  scanlineY,
  showScanlineOverlay,
  onScanlineYChange,
}) => {
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const tiledCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [showGrid, setShowGrid] = useState(false);

  const isDrawingRef = useRef(false);
  const lastPosRef = useRef<{ x: number; y: number } | null>(null);
  const shapeStartRef = useRef<{ x: number; y: number } | null>(null);
  const shapeSnapshotRef = useRef<ImageData | null>(null);

  // Render finalImageData onto visible displayCanvas (and 3x3 tiled canvas)
  useEffect(() => {
    if (!finalImageData) return;

    if (viewportMode === 'single' && displayCanvasRef.current) {
      const c = displayCanvasRef.current;
      if (c.width !== resolution || c.height !== resolution) {
        c.width = resolution;
        c.height = resolution;
      }
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.putImageData(finalImageData, 0, 0);
      }
    }

    if (viewportMode === 'tiled' && tiledCanvasRef.current) {
      const tc = tiledCanvasRef.current;
      const tilePx = 220;
      const total = tilePx * 3;
      if (tc.width !== total || tc.height !== total) {
        tc.width = total;
        tc.height = total;
      }
      const off = document.createElement('canvas');
      off.width = resolution;
      off.height = resolution;
      const offCtx = off.getContext('2d');
      const tCtx = tc.getContext('2d');
      if (offCtx && tCtx) {
        offCtx.putImageData(finalImageData, 0, 0);
        tCtx.clearRect(0, 0, total, total);
        for (let ty = 0; ty < 3; ty++) {
          for (let tx = 0; tx < 3; tx++) {
            tCtx.drawImage(off, tx * tilePx, ty * tilePx, tilePx, tilePx);
          }
        }
      }
    }
  }, [finalImageData, resolution, viewportMode]);

  const getCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * resolution;
    const y = ((e.clientY - rect.top) / rect.height) * resolution;
    return {
      x: Math.max(0, Math.min(resolution - 1, x)),
      y: Math.max(0, Math.min(resolution - 1, y)),
    };
  };

  const getWrappedOffsets = (x: number, y: number, margin: number) => {
    if (!paintSettings.seamless) return [{ ox: 0, oy: 0 }];
    const xs = [0];
    const ys = [0];
    if (x < margin) xs.push(resolution);
    if (x > resolution - margin) xs.push(-resolution);
    if (y < margin) ys.push(resolution);
    if (y > resolution - margin) ys.push(-resolution);
    const list: { ox: number; oy: number }[] = [];
    for (const ox of xs) {
      for (const oy of ys) {
        list.push({ ox, oy });
      }
    }
    return list;
  };

  const dabBrush = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    erase: boolean
  ) => {
    const radius = Math.max(0.8, paintSettings.size / 2);
    const offsets = getWrappedOffsets(x, y, radius + 2);

    ctx.save();
    ctx.globalCompositeOperation = erase ? 'destination-out' : 'source-over';
    const rgb = hexToRgb(paintSettings.color);

    for (const { ox, oy } of offsets) {
      const cx = x + ox;
      const cy = y + oy;
      if (paintSettings.hardness >= 0.96) {
        ctx.fillStyle = erase
          ? `rgba(0,0,0,${paintSettings.opacity})`
          : `rgba(${rgb.r},${rgb.g},${rgb.b},${paintSettings.opacity})`;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const innerR = radius * paintSettings.hardness;
        const grad = ctx.createRadialGradient(cx, cy, innerR, cx, cy, radius);
        const alpha = paintSettings.opacity;
        if (erase) {
          grad.addColorStop(0, `rgba(0,0,0,${alpha})`);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
        } else {
          grad.addColorStop(0, `rgba(${rgb.r},${rgb.g},${rgb.b},${alpha})`);
          grad.addColorStop(1, `rgba(${rgb.r},${rgb.g},${rgb.b},0)`);
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  };

  const softenDab = (ctx: CanvasRenderingContext2D, x: number, y: number) => {
    const r = Math.max(3, Math.round(paintSettings.size * 0.5));
    const sx = Math.max(0, Math.round(x - r));
    const sy = Math.max(0, Math.round(y - r));
    const sw = Math.min(resolution - sx, r * 2);
    const sh = Math.min(resolution - sy, r * 2);
    if (sw <= 2 || sh <= 2) return;

    const img = ctx.getImageData(sx, sy, sw, sh);
    const src = new Uint8ClampedArray(img.data);
    const dst = img.data;
    const strength = paintSettings.opacity * 0.5;

    for (let py = 1; py < sh - 1; py++) {
      for (let px = 1; px < sw - 1; px++) {
        const dist = Math.hypot(px - r, py - r);
        if (dist > r) continue;
        const idx = (py * sw + px) * 4;
        const u = ((py - 1) * sw + px) * 4;
        const d = ((py + 1) * sw + px) * 4;
        const l = (py * sw + (px - 1)) * 4;
        const ri = (py * sw + (px + 1)) * 4;

        for (let ch = 0; ch < 4; ch++) {
          const avg =
            (src[idx + ch] +
              src[u + ch] +
              src[d + ch] +
              src[l + ch] +
              src[ri + ch]) /
            5;
          dst[idx + ch] = src[idx + ch] + (avg - src[idx + ch]) * strength;
        }
      }
    }
    ctx.putImageData(img, sx, sy);
  };

  const floodFill = (
    ctx: CanvasRenderingContext2D,
    startX: number,
    startY: number
  ) => {
    const x0 = Math.floor(startX);
    const y0 = Math.floor(startY);
    const img = ctx.getImageData(0, 0, resolution, resolution);
    const data = img.data;
    const targetIdx = (y0 * resolution + x0) * 4;
    const tr = data[targetIdx];
    const tg = data[targetIdx + 1];
    const tb = data[targetIdx + 2];
    const ta = data[targetIdx + 3];

    const fillRgb = hexToRgb(paintSettings.color);
    const fa = Math.round(paintSettings.opacity * 255);
    if (
      Math.abs(tr - fillRgb.r) < 3 &&
      Math.abs(tg - fillRgb.g) < 3 &&
      Math.abs(tb - fillRgb.b) < 3 &&
      Math.abs(ta - fa) < 3
    ) {
      return;
    }

    const tol = 32;
    const visited = new Uint8Array(resolution * resolution);
    const stack = [x0, y0];

    while (stack.length > 0) {
      const cy = stack.pop()!;
      const cx = stack.pop()!;
      const pIdx = cy * resolution + cx;
      if (visited[pIdx]) continue;

      const idx = pIdx * 4;
      const dr = Math.abs(data[idx] - tr);
      const dg = Math.abs(data[idx + 1] - tg);
      const db = Math.abs(data[idx + 2] - tb);
      const da = Math.abs(data[idx + 3] - ta);
      if (dr > tol || dg > tol || db > tol || da > tol) continue;

      visited[pIdx] = 1;
      data[idx] = fillRgb.r;
      data[idx + 1] = fillRgb.g;
      data[idx + 2] = fillRgb.b;
      data[idx + 3] = fa;

      if (cx > 0) stack.push(cx - 1, cy);
      if (cx < resolution - 1) stack.push(cx + 1, cy);
      if (cy > 0) stack.push(cx, cy - 1);
      if (cy < resolution - 1) stack.push(cx, cy + 1);
    }

    ctx.putImageData(img, 0, 0);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (viewportMode !== 'single') return;
    const paintCanvas = paintCanvasRef.current;
    if (!paintCanvas) return;
    const ctx = paintCanvas.getContext('2d');
    if (!ctx) return;

    const pos = getCanvasCoords(e);

    if (paintSettings.tool === 'eyedropper') {
      if (finalImageData) {
        const ix = Math.floor(pos.x);
        const iy = Math.floor(pos.y);
        const idx = (iy * finalImageData.width + ix) * 4;
        const hex = rgbToHex(
          finalImageData.data[idx],
          finalImageData.data[idx + 1],
          finalImageData.data[idx + 2]
        );
        onColorPicked(hex);
      }
      return;
    }

    if (paintSettings.tool === 'fill') {
      floodFill(ctx, pos.x, pos.y);
      onPaintCommit();
      return;
    }

    if (paintSettings.tool === 'stamp') {
      const offsets = getWrappedOffsets(pos.x, pos.y, paintSettings.size);
      for (const { ox, oy } of offsets) {
        drawStamp(
          ctx,
          pos.x + ox,
          pos.y + oy,
          paintSettings.size,
          paintSettings.stampShape,
          paintSettings.color,
          paintSettings.opacity
        );
      }
      onPaintCommit();
      return;
    }

    isDrawingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);

    if (
      paintSettings.tool === 'line' ||
      paintSettings.tool === 'rect' ||
      paintSettings.tool === 'circle'
    ) {
      shapeStartRef.current = pos;
      shapeSnapshotRef.current = ctx.getImageData(0, 0, resolution, resolution);
      return;
    }

    lastPosRef.current = pos;
    if (paintSettings.tool === 'smudge') {
      softenDab(ctx, pos.x, pos.y);
    } else {
      dabBrush(ctx, pos.x, pos.y, paintSettings.tool === 'eraser');
    }
    onPaintCommit();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const paintCanvas = paintCanvasRef.current;
    if (!paintCanvas) return;
    const ctx = paintCanvas.getContext('2d');
    if (!ctx) return;

    const pos = getCanvasCoords(e);

    if (
      (paintSettings.tool === 'line' ||
        paintSettings.tool === 'rect' ||
        paintSettings.tool === 'circle') &&
      shapeStartRef.current &&
      shapeSnapshotRef.current
    ) {
      ctx.putImageData(shapeSnapshotRef.current, 0, 0);
      const start = shapeStartRef.current;
      const rgb = hexToRgb(paintSettings.color);
      ctx.save();
      ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${paintSettings.opacity})`;
      ctx.lineWidth = Math.max(1, paintSettings.size * 0.25);
      ctx.lineCap = 'round';

      if (paintSettings.tool === 'line') {
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(pos.x, pos.y);
        ctx.stroke();
      } else if (paintSettings.tool === 'rect') {
        ctx.strokeRect(
          start.x,
          start.y,
          pos.x - start.x,
          pos.y - start.y
        );
      } else {
        const r = Math.hypot(pos.x - start.x, pos.y - start.y);
        ctx.beginPath();
        ctx.arc(start.x, start.y, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
      onPaintCommit();
      return;
    }

    const prev = lastPosRef.current ?? pos;
    const dist = Math.hypot(pos.x - prev.x, pos.y - prev.y);
    const stepSize = Math.max(1, paintSettings.size * 0.22);
    const steps = Math.max(1, Math.ceil(dist / stepSize));

    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const ix = prev.x + (pos.x - prev.x) * t;
      const iy = prev.y + (pos.y - prev.y) * t;
      if (paintSettings.tool === 'smudge') {
        softenDab(ctx, ix, iy);
      } else {
        dabBrush(ctx, ix, iy, paintSettings.tool === 'eraser');
      }
    }

    lastPosRef.current = pos;
    onPaintCommit();
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastPosRef.current = null;
    shapeStartRef.current = null;
    shapeSnapshotRef.current = null;
    onPaintCommit();
  };

  return (
    <div className="flex flex-col h-full w-full">
      {/* Sub-toolbar above viewport */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2 border-b border-[#282c34] bg-[#181a1e]">
        {/* Output Channel Switcher */}
        <div className="flex items-center gap-1 p-0.5 rounded bg-[#141619] border border-[#2a2e36]">
          {(
            [
              { id: 'albedo', label: 'Color Albedo' },
              { id: 'height', label: 'Height Map' },
              { id: 'normal', label: 'Normal Map' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onOutputModeChange(m.id)}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                outputMode === m.id
                  ? 'bg-[#22c55e] text-[#09140d]'
                  : 'text-[#9ca3af] hover:text-[#e4e6eb]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Zoom & Grid Controls */}
        {viewportMode === 'single' && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowGrid((g) => !g)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded border transition-colors whitespace-nowrap shrink-0 ${
                showGrid
                  ? 'bg-[#22c55e]/15 border-[#22c55e] text-[#86efac]'
                  : 'bg-[#141619] border-[#2d3139] text-[#9ca3af] hover:text-[#e4e6eb]'
              }`}
            >
              <Grid3X3 className="w-3.5 h-3.5" />
              <span>Grid</span>
            </button>

            <div className="flex items-center gap-1 border border-[#2d3139] rounded bg-[#141619] px-1.5 py-0.5">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                className="p-1 text-[#9ca3af] hover:text-[#e4e6eb]"
                aria-label="Zoom out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono text-xs text-[#e4e6eb] tabular-nums w-11 text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.5, z + 0.25))}
                className="p-1 text-[#9ca3af] hover:text-[#e4e6eb]"
                aria-label="Zoom in"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main Viewport Body */}
      <div className="flex-1 overflow-auto flex items-center justify-center p-6 bg-[#131417]">
        {viewportMode === 'single' && (
          <div
            className="relative rounded border border-[#323741] shadow-2xl beast-checkerboard select-none"
            style={{
              width: `${Math.round(480 * zoom)}px`,
              height: `${Math.round(480 * zoom)}px`,
            }}
          >
            <canvas
              ref={displayCanvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{ imageRendering: zoom >= 1.75 ? 'pixelated' : 'auto' }}
              className="w-full h-full block cursor-crosshair rounded"
            />

            {/* Optional 8x8 Sub-grid */}
            {showGrid && (
              <div
                className="pointer-events-none absolute inset-0 rounded"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(34,197,94,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(34,197,94,0.18) 1px, transparent 1px)',
                  backgroundSize: '12.5% 12.5%',
                }}
              />
            )}

            {/* Live Math Scanline Probe Overlay */}
            {showScanlineOverlay && (
              <div
                onClick={(e) => {
                  const rect = e.currentTarget.parentElement?.getBoundingClientRect();
                  if (!rect) return;
                  onScanlineYChange(
                    Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height))
                  );
                }}
                style={{ top: `${scanlineY * 100}%` }}
                className="pointer-events-none absolute left-0 right-0 h-px bg-[#22c55e]/75 shadow-[0_0_6px_#22c55e]"
              >
                <span className="absolute right-1 -top-4 px-1 py-0.5 rounded bg-[#141619]/90 font-mono text-[10px] text-[#4ade80] tabular-nums">
                  y={Math.round(scanlineY * 100)}%
                </span>
              </div>
            )}
          </div>
        )}

        {viewportMode === 'tiled' && (
          <div className="flex flex-col items-center gap-3">
            <div className="relative rounded border border-[#323741] overflow-hidden shadow-2xl">
              <canvas
                ref={tiledCanvasRef}
                className="w-[480px] h-[480px] sm:w-[560px] sm:h-[560px] block"
              />
              {/* Subtle 3x3 seam boundary guide */}
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(34,197,94,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(34,197,94,0.35) 1px, transparent 1px)',
                  backgroundSize: '33.3333% 33.3333%',
                }}
              />
            </div>
            <span className="text-xs text-[#9ca3af]">
              3×3 Seamless Tile Inspection · Switch to Studio tab to paint
            </span>
          </div>
        )}

        {viewportMode === 'material3d' && (
          <Material3DPreview textureData={finalImageData} />
        )}
      </div>
    </div>
  );
};
