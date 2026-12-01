import React from 'react';
import { RotateCcw } from 'lucide-react';
import { DEFAULT_POST_PROCESS } from '../engine/presets';
import { PostProcessSettings } from '../types/texture';

interface PostProcessPanelProps {
  settings: PostProcessSettings;
  onChange: (next: PostProcessSettings) => void;
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (v: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  suffix = '',
  onChange,
}) => (
  <div className="flex flex-col gap-1">
    <div className="flex items-center justify-between text-xs">
      <span className="text-[#9ca3af]">{label}</span>
      <span className="font-mono text-[#4ade80] tabular-nums">
        {step < 1 ? value.toFixed(2) : value}
        {suffix}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="beast-slider"
    />
  </div>
);

export const PostProcessPanel: React.FC<PostProcessPanelProps> = ({
  settings,
  onChange,
}) => {
  const update = (patch: Partial<PostProcessSettings>) =>
    onChange({ ...settings, ...patch });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-[#c5cad3]">
          Post-Processing Stack
        </span>
        <button
          type="button"
          onClick={() => onChange({ ...DEFAULT_POST_PROCESS })}
          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-[#2d3139] bg-[#141619] text-[#9ca3af] hover:text-[#e4e6eb] transition-colors whitespace-nowrap"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset</span>
        </button>
      </div>

      {/* Color & Tone */}
      <div className="flex flex-col gap-2.5 pt-2 border-t border-[#2a2e36]">
        <span className="text-[11px] font-semibold text-[#7d8491]">
          Color & Tone
        </span>
        <SliderRow
          label="Brightness"
          value={settings.brightness}
          min={-60}
          max={60}
          onChange={(v) => update({ brightness: v })}
        />
        <SliderRow
          label="Contrast"
          value={settings.contrast}
          min={-60}
          max={80}
          onChange={(v) => update({ contrast: v })}
        />
        <SliderRow
          label="Gamma"
          value={settings.gamma}
          min={0.4}
          max={2.4}
          step={0.05}
          onChange={(v) => update({ gamma: v })}
        />
        <SliderRow
          label="Saturation"
          value={settings.saturation}
          min={-100}
          max={100}
          suffix="%"
          onChange={(v) => update({ saturation: v })}
        />
        <SliderRow
          label="Hue Shift"
          value={settings.hueShift}
          min={-180}
          max={180}
          suffix="°"
          onChange={(v) => update({ hueShift: v })}
        />
        <label className="flex items-center justify-between gap-2 pt-1 cursor-pointer select-none">
          <span className="text-xs text-[#c5cad3]">Invert Polarity</span>
          <input
            type="checkbox"
            checked={settings.invert}
            onChange={(e) => update({ invert: e.target.checked })}
            className="w-4 h-4 accent-[#22c55e] rounded cursor-pointer"
          />
        </label>
      </div>

      {/* Bloom & Optics */}
      <div className="flex flex-col gap-2.5 pt-3 border-t border-[#2a2e36]">
        <span className="text-[11px] font-semibold text-[#7d8491]">
          Glow & Optical FX
        </span>
        <SliderRow
          label="Bloom Intensity"
          value={settings.bloomIntensity}
          min={0}
          max={1.8}
          step={0.05}
          onChange={(v) => update({ bloomIntensity: v })}
        />
        <SliderRow
          label="Bloom Threshold"
          value={settings.bloomThreshold}
          min={0.2}
          max={0.95}
          step={0.02}
          onChange={(v) => update({ bloomThreshold: v })}
        />
        <SliderRow
          label="Bloom Radius"
          value={settings.bloomRadius}
          min={1}
          max={12}
          step={1}
          suffix="px"
          onChange={(v) => update({ bloomRadius: v })}
        />
        <SliderRow
          label="Chromatic Shift"
          value={settings.chromaticAberration}
          min={0}
          max={8}
          step={1}
          suffix="px"
          onChange={(v) => update({ chromaticAberration: v })}
        />
      </div>

      {/* Relief & Stylize */}
      <div className="flex flex-col gap-2.5 pt-3 border-t border-[#2a2e36]">
        <span className="text-[11px] font-semibold text-[#7d8491]">
          Relief & Stylize
        </span>
        <SliderRow
          label="Emboss Relief"
          value={settings.emboss}
          min={0}
          max={2}
          step={0.05}
          onChange={(v) => update({ emboss: v })}
        />
        <SliderRow
          label="Sharpen Edge"
          value={settings.sharpen}
          min={0}
          max={1.5}
          step={0.05}
          onChange={(v) => update({ sharpen: v })}
        />
        <SliderRow
          label="Block Pixelate"
          value={settings.pixelate}
          min={1}
          max={24}
          step={1}
          suffix="px"
          onChange={(v) => update({ pixelate: v })}
        />
        <SliderRow
          label="Posterize Steps"
          value={settings.posterize}
          min={0}
          max={16}
          step={1}
          onChange={(v) => update({ posterize: v === 1 ? 2 : v })}
        />
        <SliderRow
          label="Scanlines"
          value={settings.scanlines}
          min={0}
          max={0.8}
          step={0.05}
          onChange={(v) => update({ scanlines: v })}
        />
        <SliderRow
          label="Sensor Grain"
          value={settings.grain}
          min={0}
          max={0.3}
          step={0.01}
          onChange={(v) => update({ grain: v })}
        />
        <SliderRow
          label="Vignette"
          value={settings.vignette}
          min={0}
          max={1}
          step={0.05}
          onChange={(v) => update({ vignette: v })}
        />
      </div>
    </div>
  );
};
