export type TextureResolution = 256 | 512 | 1024;

export type PaintTool =
  | 'brush'
  | 'eraser'
  | 'fill'
  | 'line'
  | 'rect'
  | 'circle'
  | 'smudge'
  | 'eyedropper'
  | 'stamp';

export type StampShape = 'rivet' | 'crosshair' | 'hex' | 'grid';

export interface PaintSettings {
  tool: PaintTool;
  color: string;
  size: number;
  hardness: number; // 0..1
  opacity: number; // 0.05..1
  seamless: boolean;
  stampShape: StampShape;
}

export type ProceduralAlgorithm =
  | 'metal'
  | 'stone'
  | 'glowing'
  | 'gravure'
  | 'circuit'
  | 'beastBlock';

export type MathCurveType =
  | 'linear'
  | 'smoothstep'
  | 'ridged'
  | 'sineFold'
  | 'exponential'
  | 'stepped';

export type BlendMode =
  | 'normal'
  | 'add'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'difference';

export interface ProceduralPass {
  id: string;
  enabled: boolean;
  name: string;
  algorithm: ProceduralAlgorithm;
  seed: number;
  scale: number; // 1..24
  octaves: number; // 1..8
  warp: number; // 0..2.5
  detail: number; // 0..1
  contrast: number; // 0.3..3.0
  curve: MathCurveType;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  blendMode: BlendMode;
  opacity: number; // 0..1
}

export interface PostProcessSettings {
  brightness: number; // -100..100
  contrast: number; // -100..100
  saturation: number; // -100..100
  hueShift: number; // -180..180
  gamma: number; // 0.4..2.4
  bloomIntensity: number; // 0..2
  bloomThreshold: number; // 0.2..0.95
  bloomRadius: number; // 1..12
  emboss: number; // 0..2
  sharpen: number; // 0..1.5
  chromaticAberration: number; // 0..10
  vignette: number; // 0..1
  grain: number; // 0..0.35
  pixelate: number; // 1..32
  posterize: number; // 0 or 2..24
  scanlines: number; // 0..0.8
  invert: boolean;
}

export type OutputMapMode = 'albedo' | 'height' | 'normal';

export type ViewportMode = 'single' | 'tiled' | 'material3d' | 'mathlab';

export interface TextureAnalytics {
  histR: number[];
  histG: number[];
  histB: number[];
  histL: number[];
  profileR: number[];
  profileG: number[];
  profileB: number[];
  profileL: number[];
  minLum: number;
  maxLum: number;
  meanLum: number;
  stdDev: number;
}

export interface TexturePreset {
  id: string;
  name: string;
  category: string;
  passes: ProceduralPass[];
  postProcess: PostProcessSettings;
}
