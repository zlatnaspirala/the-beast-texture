import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, X } from 'lucide-react';
import { applyPostProcessing } from '../engine/postProcess';
import { renderProceduralStack } from '../engine/procedural';
import {
  OutputMapMode,
  PostProcessSettings,
  ProceduralPass,
} from '../types/texture';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  passes: ProceduralPass[];
  postProcess: PostProcessSettings;
  paintCanvas: HTMLCanvasElement | null;
  projectName: string;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onClose,
  passes,
  postProcess,
  paintCanvas,
  projectName,
}) => {
  const [format, setFormat] = useState<'png' | 'webp'>('png');
  const [quality, setQuality] = useState(92);
  const [exportRes, setExportRes] = useState<256 | 512 | 1024 | 2048>(512);
  const [mapType, setMapType] = useState<OutputMapMode | 'sheet2x2'>('albedo');
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [fileSizeKb, setFileSizeKb] = useState<number>(0);
  const [copied, setCopied] = useState(false);

  const buildExportCanvas = (
    targetSize: number,
    mode: OutputMapMode | 'sheet2x2'
  ): HTMLCanvasElement => {
    const singleSize = mode === 'sheet2x2' ? Math.min(1024, targetSize / 2) : targetSize;

    // 1. Render procedural stack crisply at singleSize
    const procData = renderProceduralStack(singleSize, singleSize, passes);

    // 2. Composite procedural + paint layer onto an offscreen canvas
    const compCanvas = document.createElement('canvas');
    compCanvas.width = singleSize;
    compCanvas.height = singleSize;
    const compCtx = compCanvas.getContext('2d');
    if (compCtx) {
      compCtx.putImageData(procData, 0, 0);
      if (paintCanvas) {
        compCtx.drawImage(paintCanvas, 0, 0, singleSize, singleSize);
      }
      const combined = compCtx.getImageData(0, 0, singleSize, singleSize);
      const outputMode: OutputMapMode = mode === 'sheet2x2' ? 'albedo' : mode;
      const finalData = applyPostProcessing(combined, postProcess, outputMode);
      compCtx.putImageData(finalData, 0, 0);
    }

    if (mode !== 'sheet2x2') {
      return compCanvas;
    }

    // Tile 2x2 sheet
    const sheet = document.createElement('canvas');
    sheet.width = singleSize * 2;
    sheet.height = singleSize * 2;
    const sCtx = sheet.getContext('2d');
    if (sCtx) {
      sCtx.drawImage(compCanvas, 0, 0);
      sCtx.drawImage(compCanvas, singleSize, 0);
      sCtx.drawImage(compCanvas, 0, singleSize);
      sCtx.drawImage(compCanvas, singleSize, singleSize);
    }
    return sheet;
  };

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let createdUrl = '';

    const previewCanvas = buildExportCanvas(256, mapType);
    const mime = format === 'png' ? 'image/png' : 'image/webp';
    const q = format === 'webp' ? quality / 100 : undefined;

    previewCanvas.toBlob(
      (blob) => {
        if (!blob || cancelled) return;
        createdUrl = URL.createObjectURL(blob);
        setPreviewUrl(createdUrl);
        const ratio = Math.pow(exportRes / 256, 2);
        setFileSizeKb(Math.max(1, Math.round((blob.size / 1024) * ratio * 0.72)));
      },
      mime,
      q
    );

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, format, quality, exportRes, mapType]);

  if (!open) return null;

  const handleDownload = () => {
    const canvas = buildExportCanvas(exportRes, mapType);
    const mime = format === 'png' ? 'image/png' : 'image/webp';
    const q = format === 'webp' ? quality / 100 : undefined;
    const safeName = projectName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const suffix = mapType === 'albedo' ? '' : `-${mapType}`;
    const filename = `${safeName || 'beast-texture'}-${exportRes}px${suffix}.${format}`;

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      },
      mime,
      q
    );
  };

  const handleCopyClipboard = async () => {
    const canvas = buildExportCanvas(Math.min(1024, exportRes), mapType);
    canvas.toBlob(async (blob) => {
      if (!blob || !navigator.clipboard) return;
      try {
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': blob }),
        ]);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      } catch {
        // Clipboard API may be restricted in some browser contexts
      }
    }, 'image/png');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="w-full max-w-lg rounded-lg border border-[#343842] bg-[#1c1e22] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#2b2e35]">
          <h2
            id="export-modal-title"
            className="font-display text-base font-semibold text-[#f1f3f5]"
          >
            Export Texture
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-[#9ca3af] hover:text-[#f1f3f5] hover:bg-[#2a2d35] transition-colors"
            aria-label="Close export dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-5">
          <div className="flex flex-col sm:flex-row gap-4 items-center">
            <div className="w-36 h-36 shrink-0 rounded border border-[#343842] beast-checkerboard overflow-hidden flex items-center justify-center">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Export preview"
                  className="w-full h-full object-contain"
                />
              ) : (
                <span className="text-xs text-[#7d8491]">Rendering...</span>
              )}
            </div>

            <div className="flex-1 w-full flex flex-col gap-3">
              {/* Format Toggle */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-[#c5cad3]">
                  File Format
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFormat('png')}
                    className={`px-3 py-2 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                      format === 'png'
                        ? 'bg-[#22c55e] border-[#22c55e] text-[#09140d]'
                        : 'bg-[#141619] border-[#2d3139] text-[#c5cad3] hover:border-[#424854]'
                    }`}
                  >
                    PNG (Lossless)
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormat('webp')}
                    className={`px-3 py-2 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                      format === 'webp'
                        ? 'bg-[#22c55e] border-[#22c55e] text-[#09140d]'
                        : 'bg-[#141619] border-[#2d3139] text-[#c5cad3] hover:border-[#424854]'
                    }`}
                  >
                    WebP (Optimized)
                  </button>
                </div>
              </div>

              {/* Resolution */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-[#c5cad3]">
                  Export Resolution
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {([256, 512, 1024, 2048] as const).map((res) => (
                    <button
                      key={res}
                      type="button"
                      onClick={() => setExportRes(res)}
                      className={`px-2 py-1.5 font-mono text-xs rounded border transition-colors tabular-nums whitespace-nowrap ${
                        exportRes === res
                          ? 'bg-[#22c55e]/20 border-[#22c55e] text-[#86efac]'
                          : 'bg-[#141619] border-[#2d3139] text-[#9ca3af] hover:text-[#e4e6eb]'
                      }`}
                    >
                      {res}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Map Type */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-[#c5cad3]">
              Output Channel / Sheet
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'albedo', label: 'Albedo Color' },
                  { id: 'normal', label: 'Normal Map' },
                  { id: 'height', label: 'Height Map' },
                  { id: 'sheet2x2', label: '2×2 Tiled' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMapType(opt.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                    mapType === opt.id
                      ? 'bg-[#22c55e]/20 border-[#22c55e] text-[#86efac]'
                      : 'bg-[#141619] border-[#2d3139] text-[#9ca3af] hover:text-[#e4e6eb]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* WebP Quality Slider */}
          {format === 'webp' && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#c5cad3]">WebP Compression Quality</span>
                <span className="font-mono text-[#4ade80] tabular-nums">
                  {quality}%
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="beast-slider"
              />
            </div>
          )}

          <div className="flex items-center justify-between pt-3 border-t border-[#2b2e35] text-xs text-[#9ca3af]">
            <span className="font-mono tabular-nums">
              {exportRes} × {exportRes} px · ~{fileSizeKb} KB est.
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyClipboard}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded border border-[#343842] bg-[#252830] text-[#e4e6eb] hover:bg-[#2e323c] transition-colors whitespace-nowrap shrink-0"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#4ade80]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy PNG</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded bg-[#22c55e] text-[#09140d] hover:bg-[#4ade80] transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download {format.toUpperCase()}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
