import React from 'react';
import {
  Dices,
  Eye,
  EyeOff,
  Layers,
  Minus,
  Plus,
  Trash2,
} from 'lucide-react';
import { TEXTURE_PRESETS } from '../engine/presets';
import {
  BlendMode,
  ProceduralAlgorithm,
  ProceduralPass,
  TexturePreset,
} from '../types/texture';

interface ProceduralPanelProps {
  passes: ProceduralPass[];
  activePassId: string | null;
  onSelectPass: (id: string) => void;
  onUpdatePass: (id: string, patch: Partial<ProceduralPass>) => void;
  onAddPass: (algo: ProceduralAlgorithm) => void;
  onRemovePass: (id: string) => void;
  onApplyPreset: (preset: TexturePreset) => void;
}

const ALGORITHMS: { id: ProceduralAlgorithm; label: string }[] = [
  { id: 'metal', label: 'Metal' },
  { id: 'stone', label: 'Stone' },
  { id: 'glowing', label: 'Glowing' },
  { id: 'gravure', label: 'Gravure / Curl' },
  { id: 'circuit', label: 'Circuit' },
  { id: 'beastBlock', label: 'Beast Block' },
];

const BLEND_MODES: { id: BlendMode; label: string }[] = [
  { id: 'normal', label: 'Normal' },
  { id: 'add', label: 'Add' },
  { id: 'screen', label: 'Screen' },
  { id: 'multiply', label: 'Multiply' },
  { id: 'overlay', label: 'Overlay' },
  { id: 'difference', label: 'Difference' },
];

export const ProceduralPanel: React.FC<ProceduralPanelProps> = ({
  passes,
  activePassId,
  onSelectPass,
  onUpdatePass,
  onAddPass,
  onRemovePass,
  onApplyPreset,
}) => {
  const activePass =
    passes.find((p) => p.id === activePassId) ?? passes[0] ?? null;

  return (
    <div className="flex flex-col gap-4">
      {/* Presets Strip */}
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="preset-select"
          className="text-xs font-medium text-[#c5cad3]"
        >
          Starter Presets
        </label>
        <select
          id="preset-select"
          value=""
          onChange={(e) => {
            const preset = TEXTURE_PRESETS.find((p) => p.id === e.target.value);
            if (preset) onApplyPreset(preset);
          }}
          className="w-full px-2.5 py-1.5 text-xs rounded border border-[#2d3139] bg-[#141619] text-[#e4e6eb] focus:outline-none focus:border-[#22c55e]"
        >
          <option value="" disabled>
            Load texture preset...
          </option>
          {TEXTURE_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.category})
            </option>
          ))}
        </select>
      </div>

      {/* Procedure Stack: More & Less Procedure Controls */}
      <div className="flex flex-col gap-2 pt-3 border-t border-[#2a2e36]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[#4ade80]" />
            <span className="text-xs font-medium text-[#c5cad3]">
              Procedure Stack ({passes.length})
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => activePass && onRemovePass(activePass.id)}
              disabled={passes.length <= 1}
              title="Less procedure: remove selected pass"
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-[#2d3139] bg-[#141619] text-[#c5cad3] hover:text-[#f1f3f5] disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap"
            >
              <Minus className="w-3 h-3" />
              <span>Less</span>
            </button>
            <button
              type="button"
              onClick={() => onAddPass(activePass?.algorithm ?? 'glowing')}
              title="More procedure: add procedural layer"
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-[#22c55e]/50 bg-[#22c55e]/15 text-[#86efac] hover:bg-[#22c55e]/25 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3 h-3" />
              <span>More</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-1 max-h-36 overflow-y-auto pr-0.5">
          {passes.map((pass, idx) => {
            const selected = activePass?.id === pass.id;
            return (
              <div
                key={pass.id}
                onClick={() => onSelectPass(pass.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') onSelectPass(pass.id);
                }}
                className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border text-xs cursor-pointer transition-colors ${
                  selected
                    ? 'bg-[#22c55e]/12 border-[#22c55e] text-[#f1f3f5]'
                    : 'bg-[#141619] border-[#282c34] text-[#9ca3af] hover:border-[#3c424e] hover:text-[#e4e6eb]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdatePass(pass.id, { enabled: !pass.enabled });
                    }}
                    className="text-[#9ca3af] hover:text-[#4ade80]"
                    aria-label={pass.enabled ? 'Hide pass' : 'Show pass'}
                  >
                    {pass.enabled ? (
                      <Eye className="w-3.5 h-3.5 text-[#4ade80]" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <span className="font-mono text-[10px] text-[#7d8491] tabular-nums">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="truncate font-medium">{pass.name}</span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-mono text-[10px] text-[#7d8491] tabular-nums">
                    {Math.round(pass.opacity * 100)}%
                  </span>
                  {passes.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemovePass(pass.id);
                      }}
                      className="text-[#7d8491] hover:text-[#ef4444]"
                      aria-label="Delete pass"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Active Pass Inspector */}
      {activePass && (
        <div className="flex flex-col gap-3 pt-3 border-t border-[#2a2e36]">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-[#c5cad3]">
              Generator Algorithm
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {ALGORITHMS.map((algo) => (
                <button
                  key={algo.id}
                  type="button"
                  onClick={() =>
                    onUpdatePass(activePass.id, {
                      algorithm: algo.id,
                      name: algo.label,
                    })
                  }
                  className={`px-2.5 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                    activePass.algorithm === algo.id
                      ? 'bg-[#22c55e] border-[#22c55e] text-[#09140d]'
                      : 'bg-[#141619] border-[#2d3139] text-[#b4bac4] hover:text-[#f1f3f5] hover:border-[#3e4450]'
                  }`}
                >
                  {algo.label}
                </button>
              ))}
            </div>
          </div>

          {/* Blend & Opacity */}
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1">
              <label className="text-[11px] text-[#9ca3af]">Blend Mode</label>
              <select
                value={activePass.blendMode}
                onChange={(e) =>
                  onUpdatePass(activePass.id, {
                    blendMode: e.target.value as BlendMode,
                  })
                }
                className="px-2 py-1.5 text-xs rounded border border-[#2d3139] bg-[#141619] text-[#e4e6eb] focus:outline-none focus:border-[#22c55e]"
              >
                {BLEND_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#9ca3af]">Pass Opacity</span>
                <span className="font-mono text-[#4ade80] tabular-nums">
                  {Math.round(activePass.opacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(activePass.opacity * 100)}
                onChange={(e) =>
                  onUpdatePass(activePass.id, {
                    opacity: Number(e.target.value) / 100,
                  })
                }
                className="beast-slider mt-1.5"
              />
            </div>
          </div>

          {/* Procedure Octaves (Less <-> More complexity) */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#9ca3af]">Procedure Depth (Octaves)</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onUpdatePass(activePass.id, {
                      octaves: Math.max(1, activePass.octaves - 1),
                    })
                  }
                  className="p-0.5 rounded border border-[#2d3139] bg-[#141619] text-[#9ca3af] hover:text-[#f1f3f5]"
                  aria-label="Less procedural octaves"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="font-mono text-[#4ade80] tabular-nums w-4 text-center">
                  {activePass.octaves}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdatePass(activePass.id, {
                      octaves: Math.min(8, activePass.octaves + 1),
                    })
                  }
                  className="p-0.5 rounded border border-[#2d3139] bg-[#141619] text-[#9ca3af] hover:text-[#f1f3f5]"
                  aria-label="More procedural octaves"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            </div>
            <input
              type="range"
              min={1}
              max={8}
              step={1}
              value={activePass.octaves}
              onChange={(e) =>
                onUpdatePass(activePass.id, { octaves: Number(e.target.value) })
              }
              className="beast-slider"
            />
          </div>

          {/* Scale */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#9ca3af]">Tile Scale / Frequency</span>
              <span className="font-mono text-[#4ade80] tabular-nums">
                {activePass.scale}×
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={16}
              step={1}
              value={activePass.scale}
              onChange={(e) =>
                onUpdatePass(activePass.id, { scale: Number(e.target.value) })
              }
              className="beast-slider"
            />
          </div>

          {/* Curl / Warp */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#9ca3af]">Curl & Domain Warp</span>
              <span className="font-mono text-[#4ade80] tabular-nums">
                {activePass.warp.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={2.4}
              step={0.05}
              value={activePass.warp}
              onChange={(e) =>
                onUpdatePass(activePass.id, { warp: Number(e.target.value) })
              }
              className="beast-slider"
            />
          </div>

          {/* Micro Detail */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#9ca3af]">Micro Detail / Etch</span>
              <span className="font-mono text-[#4ade80] tabular-nums">
                {Math.round(activePass.detail * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={activePass.detail}
              onChange={(e) =>
                onUpdatePass(activePass.id, { detail: Number(e.target.value) })
              }
              className="beast-slider"
            />
          </div>

          {/* Contrast */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#9ca3af]">Signal Contrast</span>
              <span className="font-mono text-[#4ade80] tabular-nums">
                {activePass.contrast.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={0.4}
              max={2.8}
              step={0.05}
              value={activePass.contrast}
              onChange={(e) =>
                onUpdatePass(activePass.id, { contrast: Number(e.target.value) })
              }
              className="beast-slider"
            />
          </div>

          {/* Seed */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[#9ca3af]">Noise Seed</span>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                value={activePass.seed}
                onChange={(e) =>
                  onUpdatePass(activePass.id, {
                    seed: Number(e.target.value) || 0,
                  })
                }
                className="w-20 px-2 py-1 font-mono text-xs rounded border border-[#2d3139] bg-[#141619] text-[#e4e6eb] tabular-nums focus:outline-none focus:border-[#22c55e]"
              />
              <button
                type="button"
                onClick={() =>
                  onUpdatePass(activePass.id, {
                    seed: Math.floor(Math.random() * 9999) + 1,
                  })
                }
                title="Randomize seed"
                className="p-1.5 rounded border border-[#2d3139] bg-[#141619] text-[#c5cad3] hover:text-[#4ade80] hover:border-[#22c55e]/50 transition-colors"
                aria-label="Randomize seed"
              >
                <Dices className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Tri-tone Colors */}
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#2a2e36]">
            <label className="flex flex-col gap-1 text-[11px] text-[#9ca3af] cursor-pointer">
              <span>Shadow</span>
              <div className="flex items-center gap-1.5 p-1 rounded border border-[#2d3139] bg-[#141619]">
                <input
                  type="color"
                  value={activePass.primaryColor}
                  onChange={(e) =>
                    onUpdatePass(activePass.id, { primaryColor: e.target.value })
                  }
                  className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
                />
                <span className="font-mono text-[10px] truncate">
                  {activePass.primaryColor}
                </span>
              </div>
            </label>

            <label className="flex flex-col gap-1 text-[11px] text-[#9ca3af] cursor-pointer">
              <span>Midtone</span>
              <div className="flex items-center gap-1.5 p-1 rounded border border-[#2d3139] bg-[#141619]">
                <input
                  type="color"
                  value={activePass.secondaryColor}
                  onChange={(e) =>
                    onUpdatePass(activePass.id, {
                      secondaryColor: e.target.value,
                    })
                  }
                  className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
                />
                <span className="font-mono text-[10px] truncate">
                  {activePass.secondaryColor}
                </span>
              </div>
            </label>

            <label className="flex flex-col gap-1 text-[11px] text-[#9ca3af] cursor-pointer">
              <span>Accent</span>
              <div className="flex items-center gap-1.5 p-1 rounded border border-[#2d3139] bg-[#141619]">
                <input
                  type="color"
                  value={activePass.accentColor}
                  onChange={(e) =>
                    onUpdatePass(activePass.id, { accentColor: e.target.value })
                  }
                  className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
                />
                <span className="font-mono text-[10px] truncate">
                  {activePass.accentColor}
                </span>
              </div>
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
