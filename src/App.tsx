import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { ExportModal } from './components/ExportModal';
import { MathGraphsPanel } from './components/MathGraphsPanel';
import { PaintToolsPanel } from './components/PaintToolsPanel';
import { PostProcessPanel } from './components/PostProcessPanel';
import { ProceduralPanel } from './components/ProceduralPanel';
import { TextureViewport } from './components/TextureViewport';
import {
  applyPostProcessing,
  computeTextureAnalytics,
} from './engine/postProcess';
import {
  createProceduralPass,
  DEFAULT_POST_PROCESS,
  TEXTURE_PRESETS,
} from './engine/presets';
import { renderProceduralStack } from './engine/procedural';
import {
  MathCurveType,
  OutputMapMode,
  PaintSettings,
  PostProcessSettings,
  ProceduralAlgorithm,
  ProceduralPass,
  TexturePreset,
  TextureResolution,
  ViewportMode,
} from './types/texture';

const STORAGE_KEY = 'beast-texture-workspace-v1';

type RightTab = 'procedural' | 'postfx' | 'math';

function loadSavedWorkspace(): {
  passes: ProceduralPass[];
  postProcess: PostProcessSettings;
} {
  const initialPreset = TEXTURE_PRESETS[0];
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      const validPasses =
        Array.isArray(parsed?.passes) && parsed.passes.length > 0
          ? parsed.passes
          : initialPreset.passes;
      const validPost =
        parsed?.postProcess && typeof parsed.postProcess === 'object'
          ? { ...DEFAULT_POST_PROCESS, ...parsed.postProcess }
          : initialPreset.postProcess;
      return { passes: validPasses, postProcess: validPost };
    }
  } catch {
    // Ignore storage errors
  }
  return {
    passes: initialPreset.passes,
    postProcess: initialPreset.postProcess,
  };
}

export default function App() {
  const initialWorkspace = useMemo(() => loadSavedWorkspace(), []);

  const [resolution, setResolution] = useState<TextureResolution>(512);
  const [viewportMode, setViewportMode] = useState<ViewportMode>('single');
  const [outputMode, setOutputMode] = useState<OutputMapMode>('albedo');
  const [rightTab, setRightTab] = useState<RightTab>('procedural');

  const [passes, setPasses] = useState<ProceduralPass[]>(initialWorkspace.passes);
  const [activePassId, setActivePassId] = useState<string | null>(
    () => initialWorkspace.passes[0]?.id ?? null
  );
  const [postProcess, setPostProcess] = useState<PostProcessSettings>(
    initialWorkspace.postProcess
  );

  const [paintSettings, setPaintSettings] = useState<PaintSettings>({
    tool: 'brush',
    color: '#22c55e',
    size: 18,
    hardness: 0.75,
    opacity: 0.9,
    seamless: true,
    stampShape: 'rivet',
  });

  const [scanlineY, setScanlineY] = useState<number>(0.5);
  const [exportOpen, setExportOpen] = useState(false);

  // Offscreen Paint Layer & History (lazily initialized synchronously so no effect cascade is needed)
  const paintCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const compCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const historyRef = useRef<ImageData[]>([]);
  const historyIndexRef = useRef<number>(-1);
  const [historyMeta, setHistoryMeta] = useState({ canUndo: false, canRedo: false });
  const [paintVersion, setPaintVersion] = useState(0);

  if (!paintCanvasRef.current && typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = resolution;
    c.height = resolution;
    paintCanvasRef.current = c;
    const ctx = c.getContext('2d');
    if (ctx) {
      historyRef.current = [ctx.getImageData(0, 0, resolution, resolution)];
      historyIndexRef.current = 0;
    }
  }

  // Save workspace parameters to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ passes, postProcess })
      );
    } catch {
      // Ignore quota errors
    }
  }, [passes, postProcess]);

  const syncHistoryMeta = useCallback(() => {
    const canUndo = historyIndexRef.current > 0;
    const canRedo = historyIndexRef.current < historyRef.current.length - 1;
    setHistoryMeta((prev) =>
      prev.canUndo === canUndo && prev.canRedo === canRedo
        ? prev
        : { canUndo, canRedo }
    );
  }, []);

  const pushHistorySnapshot = useCallback(() => {
    const canvas = paintCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);

    const trimmed = historyRef.current.slice(0, historyIndexRef.current + 1);
    trimmed.push(snap);
    if (trimmed.length > 25) trimmed.shift();
    historyRef.current = trimmed;
    historyIndexRef.current = trimmed.length - 1;
    syncHistoryMeta();
  }, [syncHistoryMeta]);

  const handleResolutionChange = useCallback(
    (nextRes: TextureResolution) => {
      if (nextRes === resolution) return;
      const prevCanvas = paintCanvasRef.current;
      const nextCanvas = document.createElement('canvas');
      nextCanvas.width = nextRes;
      nextCanvas.height = nextRes;
      const ctx = nextCanvas.getContext('2d');
      if (ctx && prevCanvas) {
        ctx.drawImage(prevCanvas, 0, 0, nextRes, nextRes);
      }
      paintCanvasRef.current = nextCanvas;
      if (ctx) {
        historyRef.current = [ctx.getImageData(0, 0, nextRes, nextRes)];
        historyIndexRef.current = 0;
        syncHistoryMeta();
      }
      setResolution(nextRes);
    },
    [resolution, syncHistoryMeta]
  );

  // Step 1: Procedural Synthesis (pure memo, zero effect cascades)
  const procBuffer = useMemo(
    () => renderProceduralStack(resolution, resolution, passes),
    [resolution, passes]
  );

  // Step 2: Composite Procedural + Paint + Post-Processing + Math Analytics
  const { finalImageData, analytics } = useMemo(() => {
    const paintCanvas = paintCanvasRef.current;
    if (!paintCanvas) {
      return { finalImageData: null, analytics: null };
    }

    let compCanvas = compCanvasRef.current;
    if (!compCanvas) {
      compCanvas = document.createElement('canvas');
      compCanvasRef.current = compCanvas;
    }
    if (compCanvas.width !== resolution || compCanvas.height !== resolution) {
      compCanvas.width = resolution;
      compCanvas.height = resolution;
    }

    const compCtx = compCanvas.getContext('2d');
    if (!compCtx) {
      return { finalImageData: null, analytics: null };
    }

    compCtx.putImageData(procBuffer, 0, 0);
    compCtx.drawImage(paintCanvas, 0, 0, resolution, resolution);

    const combined = compCtx.getImageData(0, 0, resolution, resolution);
    const processed = applyPostProcessing(combined, postProcess, outputMode);
    const computedAnalytics = computeTextureAnalytics(processed, scanlineY);

    return { finalImageData: processed, analytics: computedAnalytics };
    // paintVersion triggers recomposite when imperative paintCanvas mutates
  }, [procBuffer, paintVersion, postProcess, outputMode, resolution, scanlineY]);

  // Coalesce rapid pointermove strokes via requestAnimationFrame
  const rafCommitRef = useRef<number | null>(null);
  const commitUndoTimerRef = useRef<number | null>(null);

  const handlePaintStroke = useCallback(() => {
    if (rafCommitRef.current === null) {
      rafCommitRef.current = window.requestAnimationFrame(() => {
        rafCommitRef.current = null;
        setPaintVersion((v) => v + 1);
      });
    }
    if (commitUndoTimerRef.current !== null) {
      window.clearTimeout(commitUndoTimerRef.current);
    }
    commitUndoTimerRef.current = window.setTimeout(() => {
      pushHistorySnapshot();
    }, 180);
  }, [pushHistorySnapshot]);

  useEffect(() => {
    return () => {
      if (rafCommitRef.current !== null) {
        window.cancelAnimationFrame(rafCommitRef.current);
      }
      if (commitUndoTimerRef.current !== null) {
        window.clearTimeout(commitUndoTimerRef.current);
      }
    };
  }, []);

  const handleUndo = useCallback(() => {
    if (historyIndexRef.current <= 0) return;
    historyIndexRef.current -= 1;
    const snap = historyRef.current[historyIndexRef.current];
    const canvas = paintCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx && snap) {
      ctx.putImageData(snap, 0, 0);
      setPaintVersion((v) => v + 1);
    }
    syncHistoryMeta();
  }, [syncHistoryMeta]);

  const handleRedo = useCallback(() => {
    if (historyIndexRef.current >= historyRef.current.length - 1) return;
    historyIndexRef.current += 1;
    const snap = historyRef.current[historyIndexRef.current];
    const canvas = paintCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx && snap) {
      ctx.putImageData(snap, 0, 0);
      setPaintVersion((v) => v + 1);
    }
    syncHistoryMeta();
  }, [syncHistoryMeta]);

  const handleClearPaint = useCallback(() => {
    const canvas = paintCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    pushHistorySnapshot();
    setPaintVersion((v) => v + 1);
  }, [pushHistorySnapshot]);

  // Keyboard shortcuts Ctrl+Z / Ctrl+Y
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  const activePass = useMemo(
    () => passes.find((p) => p.id === activePassId) ?? passes[0] ?? null,
    [passes, activePassId]
  );

  const handleUpdatePass = (id: string, patch: Partial<ProceduralPass>) => {
    setPasses((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...patch } : p))
    );
  };

  const handleAddPass = (algo: ProceduralAlgorithm) => {
    const nextPass = createProceduralPass(algo, passes.length + 1);
    setPasses((prev) => [...prev, nextPass]);
    setActivePassId(nextPass.id);
  };

  const handleRemovePass = (id: string) => {
    if (passes.length <= 1) return;
    const filtered = passes.filter((p) => p.id !== id);
    setPasses(filtered);
    if (activePassId === id) {
      setActivePassId(filtered[0]?.id ?? null);
    }
  };

  const handleApplyPreset = (preset: TexturePreset) => {
    const clonedPasses = preset.passes.map((p) => ({
      ...p,
      id: `pass-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    }));
    setPasses(clonedPasses);
    setActivePassId(clonedPasses[0]?.id ?? null);
    setPostProcess({ ...preset.postProcess });
  };

  const handleCurveChange = (curve: MathCurveType) => {
    if (!activePass) return;
    handleUpdatePass(activePass.id, { curve });
  };

  const navItems: { id: ViewportMode; label: string }[] = [
    { id: 'single', label: 'Studio' },
    { id: 'tiled', label: 'Tile Grid' },
    { id: 'material3d', label: '3D Material' },
    { id: 'mathlab', label: 'Math Lab' },
  ];

  return (
    <div className="flex flex-col h-screen w-full overflow-hidden bg-[#141518] text-[#e4e6eb]">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="flex items-center justify-between gap-8 px-6 py-3 border-b border-[#282c34] bg-[#1a1c20] shrink-0">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="#studio"
          onClick={(e) => {
            e.preventDefault();
            setViewportMode('single');
          }}
          className="font-display text-lg font-bold tracking-tight text-[#f1f3f5] whitespace-nowrap shrink-0"
        >
          The Beast Texture
        </a>

        {/* Zone 2: Clean Single-line Nav Links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          {navItems.map((item) => {
            const active = viewportMode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setViewportMode(item.id)}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[#22c55e] text-[#4ade80]'
                    : 'border-transparent text-[#9ca3af] hover:text-[#f1f3f5]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action CTA */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setExportOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded bg-[#22c55e] text-[#09140d] hover:bg-[#4ade80] transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export PNG / WebP</span>
          </button>
        </div>
      </header>

      {/* Mobile View Switcher */}
      <div className="flex md:hidden items-center gap-1 px-4 py-2 border-b border-[#282c34] bg-[#181a1e] overflow-x-auto shrink-0">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setViewportMode(item.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 ${
              viewportMode === item.id
                ? 'bg-[#22c55e] text-[#09140d]'
                : 'text-[#9ca3af] bg-[#141619]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Main 3-Column Studio Workbench */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* Left Sidebar: Paint Tools & Texture Resolution */}
        <aside className="w-full lg:w-[264px] shrink-0 border-b lg:border-b-0 lg:border-r border-[#282c34] bg-[#181a1e] overflow-y-auto p-4 flex flex-col gap-5">
          {/* Texture Resolution Selector */}
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-[#c5cad3]">
              Canvas Resolution
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {([256, 512, 1024] as const).map((res) => (
                <button
                  key={res}
                  type="button"
                  onClick={() => handleResolutionChange(res)}
                  className={`px-2 py-1.5 font-mono text-xs rounded border transition-colors tabular-nums whitespace-nowrap ${
                    resolution === res
                      ? 'bg-[#22c55e]/18 border-[#22c55e] text-[#86efac]'
                      : 'bg-[#141619] border-[#2d3139] text-[#9ca3af] hover:text-[#e4e6eb]'
                  }`}
                >
                  {res}²
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-[#2a2e36] pt-4">
            <PaintToolsPanel
              paint={paintSettings}
              onChange={setPaintSettings}
              canUndo={historyMeta.canUndo}
              canRedo={historyMeta.canRedo}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onClearPaint={handleClearPaint}
            />
          </div>
        </aside>

        {/* Center Viewport or Expanded Math Lab */}
        <main className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#131417]">
          {viewportMode === 'mathlab' ? (
            <div className="flex-1 overflow-y-auto p-6">
              <div className="max-w-4xl mx-auto flex flex-col gap-6">
                <div className="flex items-center justify-between border-b border-[#282c34] pb-3">
                  <div>
                    <h1 className="font-display text-lg font-semibold text-[#f1f3f5]">
                      Math Graphs & Signal Analysis
                    </h1>
                    <p className="text-xs text-[#9ca3af] mt-0.5">
                      Real-time transfer curve shaping, scanline cross-section
                      waveforms, luminance histogram, and 2D curl vector field.
                    </p>
                  </div>
                </div>

                <MathGraphsPanel
                  activePass={activePass}
                  analytics={analytics}
                  scanlineY={scanlineY}
                  onScanlineYChange={setScanlineY}
                  onCurveChange={handleCurveChange}
                  expanded
                />
              </div>
            </div>
          ) : (
            <TextureViewport
              resolution={resolution}
              viewportMode={viewportMode}
              outputMode={outputMode}
              onOutputModeChange={setOutputMode}
              finalImageData={finalImageData}
              paintCanvasRef={paintCanvasRef}
              paintSettings={paintSettings}
              onColorPicked={(hex) =>
                setPaintSettings((prev) => ({
                  ...prev,
                  color: hex,
                  tool: 'brush',
                }))
              }
              onPaintCommit={handlePaintStroke}
              scanlineY={scanlineY}
              showScanlineOverlay={rightTab === 'math'}
              onScanlineYChange={setScanlineY}
            />
          )}
        </main>

        {/* Right Sidebar: Procedural Stack, Post-Processing, and Live Math Graphs */}
        <aside className="w-full lg:w-[328px] shrink-0 border-t lg:border-t-0 lg:border-l border-[#282c34] bg-[#181a1e] flex flex-col min-h-0">
          {/* Inspector Mode Tabs */}
          <div className="grid grid-cols-3 gap-1 p-2 border-b border-[#282c34] bg-[#15171b] shrink-0">
            <button
              type="button"
              onClick={() => setRightTab('procedural')}
              className={`px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                rightTab === 'procedural'
                  ? 'bg-[#22c55e] text-[#09140d]'
                  : 'text-[#9ca3af] hover:text-[#e4e6eb]'
              }`}
            >
              Procedural
            </button>
            <button
              type="button"
              onClick={() => setRightTab('postfx')}
              className={`px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                rightTab === 'postfx'
                  ? 'bg-[#22c55e] text-[#09140d]'
                  : 'text-[#9ca3af] hover:text-[#e4e6eb]'
              }`}
            >
              Post FX
            </button>
            <button
              type="button"
              onClick={() => setRightTab('math')}
              className={`px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                rightTab === 'math'
                  ? 'bg-[#22c55e] text-[#09140d]'
                  : 'text-[#9ca3af] hover:text-[#e4e6eb]'
              }`}
            >
              Math Graphs
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            {rightTab === 'procedural' && (
              <ProceduralPanel
                passes={passes}
                activePassId={activePass?.id ?? null}
                onSelectPass={setActivePassId}
                onUpdatePass={handleUpdatePass}
                onAddPass={handleAddPass}
                onRemovePass={handleRemovePass}
                onApplyPreset={handleApplyPreset}
              />
            )}

            {rightTab === 'postfx' && (
              <PostProcessPanel
                settings={postProcess}
                onChange={setPostProcess}
              />
            )}

            {rightTab === 'math' && (
              <MathGraphsPanel
                activePass={activePass}
                analytics={analytics}
                scanlineY={scanlineY}
                onScanlineYChange={setScanlineY}
                onCurveChange={handleCurveChange}
              />
            )}
          </div>
        </aside>
      </div>

      {/* PNG & WebP Export Modal */}
      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        passes={passes}
        postProcess={postProcess}
        paintCanvas={paintCanvasRef.current}
        projectName={activePass?.name || 'the-beast-texture'}
      />
    </div>
  );
}
