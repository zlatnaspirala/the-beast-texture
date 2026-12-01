import React from 'react';
import {
  Circle,
  Droplet,
  Eraser,
  Hexagon,
  Minus,
  PaintBucket,
  Paintbrush,
  Pipette,
  Redo2,
  Square,
  Trash2,
  Undo2,
} from 'lucide-react';
import { PaintSettings, PaintTool, StampShape } from '../types/texture';

interface PaintToolsPanelProps {
  paint: PaintSettings;
  onChange: (next: PaintSettings) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onClearPaint: () => void;
}

const TOOLS: { id: PaintTool; label: string; icon: React.ReactNode }[] = [
  { id: 'brush', label: 'Brush', icon: <Paintbrush className="w-4 h-4" /> },
  { id: 'eraser', label: 'Eraser', icon: <Eraser className="w-4 h-4" /> },
  { id: 'fill', label: 'Fill', icon: <PaintBucket className="w-4 h-4" /> },
  { id: 'line', label: 'Line', icon: <Minus className="w-4 h-4" /> },
  { id: 'rect', label: 'Rect', icon: <Square className="w-4 h-4" /> },
  { id: 'circle', label: 'Circle', icon: <Circle className="w-4 h-4" /> },
  { id: 'smudge', label: 'Soften', icon: <Droplet className="w-4 h-4" /> },
  { id: 'eyedropper', label: 'Pick', icon: <Pipette className="w-4 h-4" /> },
  { id: 'stamp', label: 'Stamp', icon: <Hexagon className="w-4 h-4" /> },
];

const SWATCHES = [
  '#22c55e',
  '#4ade80',
  '#15803d',
  '#e4e6eb',
  '#9ca3af',
  '#4b5563',
  '#23262d',
  '#141518',
  '#f59e0b',
  '#ef4444',
];

const STAMPS: { id: StampShape; label: string }[] = [
  { id: 'rivet', label: 'Rivet' },
  { id: 'hex', label: 'Hex Bolt' },
  { id: 'crosshair', label: 'Target' },
  { id: 'grid', label: 'Vent Grid' },
];

export const PaintToolsPanel: React.FC<PaintToolsPanelProps> = ({
  paint,
  onChange,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onClearPaint,
}) => {
  const update = (patch: Partial<PaintSettings>) =>
    onChange({ ...paint, ...patch });

  return (
    <div className="flex flex-col gap-4">
      {/* Tool Grid */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-[#c5cad3]">Paint Tools</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="Undo (Ctrl+Z)"
              className="p-1.5 rounded border border-[#2d3139] bg-[#141619] text-[#c5cad3] hover:text-[#f1f3f5] disabled:opacity-35 disabled:pointer-events-none transition-colors"
              aria-label="Undo paint action"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title="Redo (Ctrl+Y)"
              className="p-1.5 rounded border border-[#2d3139] bg-[#141619] text-[#c5cad3] hover:text-[#f1f3f5] disabled:opacity-35 disabled:pointer-events-none transition-colors"
              aria-label="Redo paint action"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClearPaint}
              title="Clear Paint Layer"
              className="p-1.5 rounded border border-[#2d3139] bg-[#141619] text-[#c5cad3] hover:text-[#ef4444] hover:border-[#ef4444]/40 transition-colors"
              aria-label="Clear paint layer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {TOOLS.map((t) => {
            const active = paint.tool === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => update({ tool: t.id })}
                className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded border text-[11px] font-medium transition-colors ${
                  active
                    ? 'bg-[#22c55e] border-[#22c55e] text-[#09140d]'
                    : 'bg-[#1c1e22] border-[#2d3139] text-[#b4bac4] hover:text-[#f1f3f5] hover:border-[#3e4450]'
                }`}
              >
                {t.icon}
                <span className="whitespace-nowrap">{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Stamp selector when Stamp tool is active */}
      {paint.tool === 'stamp' && (
        <div className="flex flex-col gap-1.5 pt-2 border-t border-[#2a2e36]">
          <span className="text-xs font-medium text-[#c5cad3]">Stamp Shape</span>
          <div className="grid grid-cols-2 gap-1.5">
            {STAMPS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => update({ stampShape: s.id })}
                className={`px-2 py-1.5 text-xs rounded border transition-colors whitespace-nowrap ${
                  paint.stampShape === s.id
                    ? 'bg-[#22c55e]/20 border-[#22c55e] text-[#86efac]'
                    : 'bg-[#141619] border-[#2d3139] text-[#9ca3af] hover:text-[#e4e6eb]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Color & Swatches */}
      <div className="flex flex-col gap-2 pt-3 border-t border-[#2a2e36]">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-[#c5cad3]">Brush Color</span>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] text-[#9ca3af] uppercase">
              {paint.color}
            </span>
            <input
              type="color"
              value={paint.color}
              onChange={(e) => update({ color: e.target.value })}
              className="w-6 h-6 rounded border border-[#3a3f4b] bg-transparent cursor-pointer"
              aria-label="Pick brush color"
            />
          </div>
        </div>

        <div className="grid grid-cols-5 gap-1.5">
          {SWATCHES.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => update({ color: hex })}
              style={{ backgroundColor: hex }}
              className={`h-6 rounded border transition-transform ${
                paint.color.toLowerCase() === hex
                  ? 'border-[#22c55e] scale-105 ring-1 ring-[#22c55e]'
                  : 'border-[#343842] hover:scale-105'
              }`}
              aria-label={`Select color ${hex}`}
            />
          ))}
        </div>
      </div>

      {/* Size, Hardness, Opacity */}
      <div className="flex flex-col gap-3 pt-3 border-t border-[#2a2e36]">
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#9ca3af]">Size</span>
            <span className="font-mono text-[#4ade80] tabular-nums">
              {paint.size} px
            </span>
          </div>
          <input
            type="range"
            min={1}
            max={96}
            value={paint.size}
            onChange={(e) => update({ size: Number(e.target.value) })}
            className="beast-slider"
          />
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#9ca3af]">Hardness</span>
            <span className="font-mono text-[#4ade80] tabular-nums">
              {Math.round(paint.hardness * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(paint.hardness * 100)}
            onChange={(e) => update({ hardness: Number(e.target.value) / 100 })}
            className="beast-slider"
          />
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#9ca3af]">Opacity</span>
            <span className="font-mono text-[#4ade80] tabular-nums">
              {Math.round(paint.opacity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={5}
            max={100}
            value={Math.round(paint.opacity * 100)}
            onChange={(e) => update({ opacity: Number(e.target.value) / 100 })}
            className="beast-slider"
          />
        </div>

        <label className="flex items-center justify-between gap-2 pt-1 cursor-pointer select-none">
          <span className="text-xs text-[#c5cad3]">Seamless Edge Wrap</span>
          <input
            type="checkbox"
            checked={paint.seamless}
            onChange={(e) => update({ seamless: e.target.checked })}
            className="w-4 h-4 accent-[#22c55e] rounded cursor-pointer"
          />
        </label>
      </div>
    </div>
  );
};
