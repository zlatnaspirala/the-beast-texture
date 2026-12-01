import React, { useEffect, useRef } from 'react';
import {
  evaluateMathCurve,
  getAlgorithmFormula,
  getMathCurveFormula,
  periodicFbm,
} from '../engine/procedural';
import {
  MathCurveType,
  ProceduralPass,
  TextureAnalytics,
} from '../types/texture';

interface MathGraphsPanelProps {
  activePass: ProceduralPass | null;
  analytics: TextureAnalytics | null;
  scanlineY: number;
  onScanlineYChange: (y: number) => void;
  onCurveChange: (curve: MathCurveType) => void;
  expanded?: boolean;
}

const CURVES: { value: MathCurveType; label: string }[] = [
  { value: 'linear', label: 'Linear' },
  { value: 'smoothstep', label: 'Smooth' },
  { value: 'ridged', label: 'Ridged' },
  { value: 'sineFold', label: 'Sine Fold' },
  { value: 'exponential', label: 'Exp Glow' },
  { value: 'stepped', label: 'Stepped' },
];

export const MathGraphsPanel: React.FC<MathGraphsPanelProps> = ({
  activePass,
  analytics,
  scanlineY,
  onScanlineYChange,
  onCurveChange,
  expanded = false,
}) => {
  const curveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const histCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fieldCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // 1. Draw Transfer Curve f(x)
  useEffect(() => {
    const canvas = curveCanvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w === 0 || h === 0) return;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    // Background & grid
    ctx.fillStyle = '#141619';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#252932';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const gx = (w / 4) * i;
      const gy = (h / 4) * i;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }

    // Diagonal identity baseline
    ctx.strokeStyle = '#333844';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(8, h - 8);
    ctx.lineTo(w - 8, 8);
    ctx.stroke();
    ctx.setLineDash([]);

    const curve = activePass?.curve ?? 'linear';
    const contrast = activePass?.contrast ?? 1;

    // Area fill under curve
    ctx.beginPath();
    ctx.moveTo(8, h - 8);
    const steps = 100;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const shaped = Math.max(0, Math.min(1, (t - 0.5) * contrast + 0.5));
      const yVal = evaluateMathCurve(shaped, curve);
      const px = 8 + t * (w - 16);
      const py = h - 8 - yVal * (h - 16);
      ctx.lineTo(px, py);
    }
    ctx.lineTo(w - 8, h - 8);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(34, 197, 94, 0.24)');
    grad.addColorStop(1, 'rgba(34, 197, 94, 0.02)');
    ctx.fillStyle = grad;
    ctx.fill();

    // Curve stroke
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const shaped = Math.max(0, Math.min(1, (t - 0.5) * contrast + 0.5));
      const yVal = evaluateMathCurve(shaped, curve);
      const px = 8 + t * (w - 16);
      const py = h - 8 - yVal * (h - 16);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 2;
    ctx.stroke();
  }, [activePass?.curve, activePass?.contrast, expanded]);

  // 2. Draw 1D Scanline Cross-Section Signal Wave
  useEffect(() => {
    const canvas = waveCanvasRef.current;
    if (!canvas || !analytics) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w === 0 || h === 0) return;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#141619';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#252932';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const gy = (h / 4) * i;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }

    const drawSeries = (arr: number[], color: string, lw: number) => {
      if (arr.length < 2) return;
      ctx.beginPath();
      for (let i = 0; i < arr.length; i++) {
        const px = 6 + (i / (arr.length - 1)) * (w - 12);
        const py = h - 6 - arr[i] * (h - 12);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.stroke();
    };

    drawSeries(analytics.profileR, 'rgba(239, 68, 68, 0.55)', 1.1);
    drawSeries(analytics.profileB, 'rgba(96, 165, 250, 0.55)', 1.1);
    drawSeries(analytics.profileG, 'rgba(74, 222, 128, 0.9)', 1.6);
    drawSeries(analytics.profileL, '#e4e6eb', 1.4);
  }, [analytics, expanded]);

  // 3. Draw RGB & Luminance Histogram
  useEffect(() => {
    const canvas = histCanvasRef.current;
    if (!canvas || !analytics) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w === 0 || h === 0) return;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#141619';
    ctx.fillRect(0, 0, w, h);

    const bins = analytics.histL.length;
    const barW = w / bins;

    // Luminance bars
    for (let i = 0; i < bins; i++) {
      const val = analytics.histL[i];
      const bh = val * (h - 8);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.fillRect(i * barW, h - bh, Math.max(1, barW - 0.5), bh);
    }

    // Green channel curve overlay
    const drawHistLine = (arr: number[], color: string) => {
      ctx.beginPath();
      for (let i = 0; i < bins; i++) {
        const px = (i + 0.5) * barW;
        const py = h - 4 - arr[i] * (h - 10);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    };

    drawHistLine(analytics.histR, 'rgba(239, 68, 68, 0.7)');
    drawHistLine(analytics.histB, 'rgba(96, 165, 250, 0.7)');
    drawHistLine(analytics.histG, '#22c55e');
  }, [analytics, expanded]);

  // 4. Expanded Math Lab: 2D Vector Curl / Noise Field Plotter
  useEffect(() => {
    if (!expanded) return;
    const canvas = fieldCanvasRef.current;
    if (!canvas || !activePass) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w === 0 || h === 0) return;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#141619';
    ctx.fillRect(0, 0, w, h);

    const cols = 20;
    const rows = 14;
    const scale = Math.max(1, Math.round(activePass.scale));
    const eps = 0.01;

    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const u = (gx + 0.5) / cols;
        const v = (gy + 0.5) / rows;
        const p = periodicFbm(
          u,
          v,
          scale,
          scale,
          Math.min(3, activePass.octaves),
          activePass.detail,
          activePass.seed
        );
        const px1 = periodicFbm(
          u + eps,
          v,
          scale,
          scale,
          Math.min(3, activePass.octaves),
          activePass.detail,
          activePass.seed
        );
        const py1 = periodicFbm(
          u,
          v + eps,
          scale,
          scale,
          Math.min(3, activePass.octaves),
          activePass.detail,
          activePass.seed
        );

        const vx = (py1 - p) / eps;
        const vy = -(px1 - p) / eps;
        const mag = Math.min(1, Math.hypot(vx, vy) * 0.25 * (0.4 + activePass.warp));
        const angle = Math.atan2(vy, vx);

        const cx = u * w;
        const cy = v * h;
        const len = 7 + mag * 14;
        const ex = cx + Math.cos(angle) * len;
        const ey = cy + Math.sin(angle) * len;

        ctx.strokeStyle = `rgba(34, 197, 94, ${0.28 + mag * 0.7})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        ctx.fillStyle = '#4ade80';
        ctx.fillRect(ex - 1.5, ey - 1.5, 3, 3);
      }
    }
  }, [expanded, activePass]);

  return (
    <div className="flex flex-col gap-4">
      {/* Transfer Curve & Formula */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#c5cad3]">
            Transfer Function
          </span>
          <span className="font-mono text-[11px] text-[#4ade80] tabular-nums truncate">
            {activePass ? getMathCurveFormula(activePass.curve) : 'f(x) = x'}
          </span>
        </div>

        <canvas
          ref={curveCanvasRef}
          className={`w-full rounded border border-[#2d3139] ${
            expanded ? 'h-48' : 'h-24'
          }`}
        />

        {activePass && (
          <div className="grid grid-cols-3 gap-1">
            {CURVES.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => onCurveChange(c.value)}
                className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
                  activePass.curve === c.value
                    ? 'bg-[#22c55e]/15 border-[#22c55e] text-[#86efac]'
                    : 'bg-[#1c1e22] border-[#2d3139] text-[#9ca3af] hover:text-[#e4e6eb] hover:border-[#3e4450]'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        )}

        {activePass && (
          <div className="px-2.5 py-1.5 rounded bg-[#141619] border border-[#282c34] font-mono text-[11px] text-[#9ca3af] truncate">
            {getAlgorithmFormula(activePass.algorithm)}
          </div>
        )}
      </div>

      {/* 1D Scanline Signal Wave */}
      <div className="flex flex-col gap-2 pt-3 border-t border-[#2a2e36]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#c5cad3]">
            Scanline Signal Wave
          </span>
          <span className="font-mono text-[11px] text-[#9ca3af] tabular-nums">
            y = {Math.round(scanlineY * 100)}%
          </span>
        </div>

        <canvas
          ref={waveCanvasRef}
          className={`w-full rounded border border-[#2d3139] ${
            expanded ? 'h-44' : 'h-24'
          }`}
        />

        <div className="flex items-center gap-2">
          <span className="text-[11px] text-[#7d8491] whitespace-nowrap">
            Probe Y
          </span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(scanlineY * 100)}
            onChange={(e) => onScanlineYChange(Number(e.target.value) / 100)}
            className="beast-slider flex-1"
            aria-label="Scanline probe vertical position"
          />
        </div>
      </div>

      {/* RGB & Luminance Histogram */}
      <div className="flex flex-col gap-2 pt-3 border-t border-[#2a2e36]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#c5cad3]">
            Luminance & Channel Distribution
          </span>
        </div>

        <canvas
          ref={histCanvasRef}
          className={`w-full rounded border border-[#2d3139] ${
            expanded ? 'h-44' : 'h-20'
          }`}
        />

        {analytics && (
          <div className="grid grid-cols-4 gap-1.5 pt-1 font-mono text-[11px] tabular-nums">
            <div className="px-2 py-1 rounded bg-[#141619] border border-[#282c34]">
              <div className="text-[#7d8491] text-[10px]">Min</div>
              <div className="text-[#e4e6eb]">{analytics.minLum}</div>
            </div>
            <div className="px-2 py-1 rounded bg-[#141619] border border-[#282c34]">
              <div className="text-[#7d8491] text-[10px]">Mean</div>
              <div className="text-[#4ade80]">{analytics.meanLum}</div>
            </div>
            <div className="px-2 py-1 rounded bg-[#141619] border border-[#282c34]">
              <div className="text-[#7d8491] text-[10px]">Max</div>
              <div className="text-[#e4e6eb]">{analytics.maxLum}</div>
            </div>
            <div className="px-2 py-1 rounded bg-[#141619] border border-[#282c34]">
              <div className="text-[#7d8491] text-[10px]">StdDev</div>
              <div className="text-[#e4e6eb]">{analytics.stdDev}</div>
            </div>
          </div>
        )}
      </div>

      {/* Expanded 2D Curl Vector Field Plotter (visible in Math Lab view) */}
      {expanded && (
        <div className="flex flex-col gap-2 pt-3 border-t border-[#2a2e36]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#c5cad3]">
              2D Curl Vector Field ∇ × ψ(u, v)
            </span>
            <span className="font-mono text-[11px] text-[#4ade80] tabular-nums">
              Scale {activePass?.scale ?? 4} · Warp {activePass?.warp.toFixed(2) ?? '0.80'}
            </span>
          </div>
          <canvas
            ref={fieldCanvasRef}
            className="w-full h-56 rounded border border-[#2d3139]"
          />
        </div>
      )}
    </div>
  );
};
