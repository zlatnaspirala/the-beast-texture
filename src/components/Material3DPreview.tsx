import React, { useEffect, useRef, useState } from 'react';
import { generateNormalMap } from '../engine/postProcess';

interface Material3DPreviewProps {
  textureData: ImageData | null;
}

export const Material3DPreview: React.FC<Material3DPreviewProps> = ({
  textureData,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [shape, setShape] = useState<'block' | 'sphere'>('block');
  const [lightAngle, setLightAngle] = useState({ x: 0.55, y: -0.5 });
  const [bumpDepth, setBumpDepth] = useState(2.2);
  const [gloss, setGloss] = useState(36);
  const isDraggingRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !textureData) return;

    const size = 380;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const normalMap = generateNormalMap(textureData, bumpDepth);
    const texW = textureData.width;
    const texH = textureData.height;
    const albedo = textureData.data;
    const normals = normalMap.data;

    const out = ctx.createImageData(size, size);
    const dst = out.data;

    const lx = lightAngle.x;
    const ly = lightAngle.y;
    const lz = 0.78;
    const lLen = Math.hypot(lx, ly, lz);
    const nlx = lx / lLen;
    const nly = ly / lLen;
    const nlz = lz / lLen;

    // Halfway vector for Blinn-Phong specular (view = 0,0,1)
    let hx = nlx;
    let hy = nly;
    let hz = nlz + 1;
    const hLen = Math.hypot(hx, hy, hz);
    hx /= hLen;
    hy /= hLen;
    hz /= hLen;

    const cx = size / 2;
    const cy = size / 2;
    const radius = size * 0.39;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        const dx = (x - cx) / radius;
        const dy = (y - cy) / radius;

        if (shape === 'sphere') {
          const r2 = dx * dx + dy * dy;
          if (r2 > 1) {
            // Subtle dark studio backdrop
            dst[idx] = 20;
            dst[idx + 1] = 22;
            dst[idx + 2] = 26;
            dst[idx + 3] = 255;
            continue;
          }
          const dz = Math.sqrt(1 - r2);
          // Spherical UV mapping
          const u = (Math.atan2(dx, dz) / Math.PI) * 0.5 + 0.5;
          const v = Math.asin(Math.max(-1, Math.min(1, dy))) / Math.PI + 0.5;
          const tx = Math.min(texW - 1, Math.max(0, Math.floor(u * texW)));
          const ty = Math.min(texH - 1, Math.max(0, Math.floor(v * texH)));
          const tIdx = (ty * texW + tx) * 4;

          // Tangent-space normal perturbed onto sphere normal
          const tnx = (normals[tIdx] / 255) * 2 - 1;
          const tny = (normals[tIdx + 1] / 255) * 2 - 1;
          const tnz = (normals[tIdx + 2] / 255) * 2 - 1;

          let nx = dx * tnz + tnx * 0.6;
          let ny = dy * tnz + tny * 0.6;
          let nz = dz * tnz;
          const nLen = Math.hypot(nx, ny, nz) || 1;
          nx /= nLen;
          ny /= nLen;
          nz /= nLen;

          const diff = Math.max(0.14, nx * nlx + ny * nly + nz * nlz);
          const spec = Math.pow(Math.max(0, nx * hx + ny * hy + nz * hz), gloss);
          const rim = Math.pow(1 - Math.max(0, dz), 3) * 0.25;

          dst[idx] = Math.min(255, albedo[tIdx] * diff + spec * 150 + rim * 34);
          dst[idx + 1] = Math.min(
            255,
            albedo[tIdx + 1] * diff + spec * 170 + rim * 197
          );
          dst[idx + 2] = Math.min(
            255,
            albedo[tIdx + 2] * diff + spec * 150 + rim * 94
          );
          dst[idx + 3] = 255;
        } else {
          // Beveled "Beast Block" rounded square 3D slab
          const ax = Math.abs(dx);
          const ay = Math.abs(dy);
          const boxMax = Math.max(ax, ay);
          if (boxMax > 1.0) {
            dst[idx] = 20;
            dst[idx + 1] = 22;
            dst[idx + 2] = 26;
            dst[idx + 3] = 255;
            continue;
          }

          // Corner rounding mask
          const cornerR = 0.14;
          const inner = 1.0 - cornerR;
          if (ax > inner && ay > inner) {
            const cDist = Math.hypot(ax - inner, ay - inner);
            if (cDist > cornerR) {
              dst[idx] = 20;
              dst[idx + 1] = 22;
              dst[idx + 2] = 26;
              dst[idx + 3] = 255;
              continue;
            }
          }

          const u = dx * 0.5 + 0.5;
          const v = dy * 0.5 + 0.5;
          const tx = Math.min(texW - 1, Math.max(0, Math.floor(u * texW)));
          const ty = Math.min(texH - 1, Math.max(0, Math.floor(v * texH)));
          const tIdx = (ty * texW + tx) * 4;

          // Bevel slope near edges
          const bevelZone = 0.84;
          let bnx = 0;
          let bny = 0;
          if (ax > bevelZone) bnx = Math.sign(dx) * ((ax - bevelZone) / (1 - bevelZone)) * 0.65;
          if (ay > bevelZone) bny = Math.sign(dy) * ((ay - bevelZone) / (1 - bevelZone)) * 0.65;

          const tnx = (normals[tIdx] / 255) * 2 - 1;
          const tny = (normals[tIdx + 1] / 255) * 2 - 1;
          const tnz = (normals[tIdx + 2] / 255) * 2 - 1;

          let nx = tnx + bnx;
          let ny = tny + bny;
          let nz = tnz;
          const nLen = Math.hypot(nx, ny, nz) || 1;
          nx /= nLen;
          ny /= nLen;
          nz /= nLen;

          const diff = Math.max(0.18, nx * nlx + ny * nly + nz * nlz);
          const spec = Math.pow(Math.max(0, nx * hx + ny * hy + nz * hz), gloss);

          dst[idx] = Math.min(255, albedo[tIdx] * diff + spec * 135);
          dst[idx + 1] = Math.min(255, albedo[tIdx + 1] * diff + spec * 155);
          dst[idx + 2] = Math.min(255, albedo[tIdx + 2] * diff + spec * 135);
          dst[idx + 3] = 255;
        }
      }
    }

    ctx.putImageData(out, 0, 0);
  }, [textureData, shape, lightAngle, bumpDepth, gloss]);

  const handlePointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    setLightAngle({
      x: Math.max(-1.2, Math.min(1.2, nx * 1.1)),
      y: Math.max(-1.2, Math.min(1.2, ny * 1.1)),
    });
  };

  return (
    <div className="flex flex-col items-center gap-4 w-full max-w-xl">
      <div className="flex items-center justify-between w-full px-1">
        <div className="flex items-center gap-1 p-1 rounded bg-[#1c1e22] border border-[#2d3139]">
          <button
            type="button"
            onClick={() => setShape('block')}
            className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              shape === 'block'
                ? 'bg-[#22c55e] text-[#09140d]'
                : 'text-[#9ca3af] hover:text-[#e4e6eb]'
            }`}
          >
            Beast Block
          </button>
          <button
            type="button"
            onClick={() => setShape('sphere')}
            className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              shape === 'sphere'
                ? 'bg-[#22c55e] text-[#09140d]'
                : 'text-[#9ca3af] hover:text-[#e4e6eb]'
            }`}
          >
            Material Sphere
          </button>
        </div>

        <span className="text-xs text-[#9ca3af]">
          Drag canvas to move light source
        </span>
      </div>

      <div className="p-2 rounded border border-[#2d3139] bg-[#141619]">
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => {
            isDraggingRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            handlePointer(e);
          }}
          onPointerMove={(e) => {
            if (isDraggingRef.current) handlePointer(e);
          }}
          onPointerUp={() => {
            isDraggingRef.current = false;
          }}
          className="w-[340px] h-[340px] sm:w-[380px] sm:h-[380px] cursor-crosshair rounded"
        />
      </div>

      <div className="grid grid-cols-2 gap-4 w-full px-1">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#9ca3af]">Relief Bump Depth</span>
            <span className="font-mono text-[#4ade80] tabular-nums">
              {bumpDepth.toFixed(1)}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={6}
            step={0.2}
            value={bumpDepth}
            onChange={(e) => setBumpDepth(Number(e.target.value))}
            className="beast-slider"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#9ca3af]">Specular Gloss</span>
            <span className="font-mono text-[#4ade80] tabular-nums">
              {gloss}
            </span>
          </div>
          <input
            type="range"
            min={6}
            max={96}
            step={2}
            value={gloss}
            onChange={(e) => setGloss(Number(e.target.value))}
            className="beast-slider"
          />
        </div>
      </div>
    </div>
  );
};
