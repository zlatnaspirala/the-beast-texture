import {
  PostProcessSettings,
  ProceduralAlgorithm,
  ProceduralPass,
  TexturePreset,
} from '../types/texture';

export const DEFAULT_POST_PROCESS: PostProcessSettings = {
  brightness: 0,
  contrast: 12,
  saturation: 0,
  hueShift: 0,
  gamma: 1.0,
  bloomIntensity: 0.28,
  bloomThreshold: 0.62,
  bloomRadius: 4,
  emboss: 0.15,
  sharpen: 0.15,
  chromaticAberration: 0,
  vignette: 0.12,
  grain: 0.03,
  pixelate: 1,
  posterize: 0,
  scanlines: 0,
  invert: false,
};

const ALGO_LABELS: Record<ProceduralAlgorithm, string> = {
  metal: 'Brushed Metal',
  stone: 'Fractured Stone',
  glowing: 'Glowing Veins',
  gravure: 'Curl Gravure',
  circuit: 'Circuit Trace',
  beastBlock: 'Beast Block',
};

export function createProceduralPass(
  algorithm: ProceduralAlgorithm,
  index = 1
): ProceduralPass {
  const id = `pass-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const base: ProceduralPass = {
    id,
    enabled: true,
    name: `${ALGO_LABELS[algorithm]} ${index}`,
    algorithm,
    seed: Math.floor(Math.random() * 9000) + 100,
    scale: 4,
    octaves: 4,
    warp: 0.8,
    detail: 0.5,
    contrast: 1.25,
    curve: 'linear',
    primaryColor: '#1b1d22',
    secondaryColor: '#5c6270',
    accentColor: '#22c55e',
    blendMode: index > 1 ? 'screen' : 'normal',
    opacity: index > 1 ? 0.65 : 1,
  };

  if (algorithm === 'glowing') {
    base.curve = 'exponential';
    base.primaryColor = '#111316';
    base.secondaryColor = '#272b33';
    base.accentColor = '#34d399';
    base.contrast = 1.6;
  } else if (algorithm === 'gravure') {
    base.curve = 'sineFold';
    base.warp = 1.35;
    base.detail = 0.6;
    base.primaryColor = '#181a1f';
    base.secondaryColor = '#6a7180';
    base.accentColor = '#4ade80';
  } else if (algorithm === 'stone') {
    base.curve = 'smoothstep';
    base.scale = 5;
    base.octaves = 5;
    base.primaryColor = '#1e2024';
    base.secondaryColor = '#6b707b';
    base.accentColor = '#22c55e';
  } else if (algorithm === 'metal') {
    base.curve = 'ridged';
    base.scale = 6;
    base.primaryColor = '#22252b';
    base.secondaryColor = '#8a919e';
    base.accentColor = '#86efac';
  } else if (algorithm === 'beastBlock') {
    base.scale = 4;
    base.octaves = 3;
    base.primaryColor = '#191b1f';
    base.secondaryColor = '#555b66';
    base.accentColor = '#22c55e';
  }

  return base;
}

export const TEXTURE_PRESETS: TexturePreset[] = [
  {
    id: 'beast-block-matrix',
    name: 'Beast Block Plate',
    category: 'Industrial',
    passes: [
      {
        id: 'p-bb-1',
        enabled: true,
        name: 'Beast Block Core',
        algorithm: 'beastBlock',
        seed: 404,
        scale: 4,
        octaves: 4,
        warp: 0.4,
        detail: 0.55,
        contrast: 1.35,
        curve: 'smoothstep',
        primaryColor: '#17191d',
        secondaryColor: '#565d68',
        accentColor: '#22c55e',
        blendMode: 'normal',
        opacity: 1,
      },
      {
        id: 'p-bb-2',
        enabled: true,
        name: 'Brushed Alloy Sheen',
        algorithm: 'metal',
        seed: 712,
        scale: 8,
        octaves: 4,
        warp: 0.35,
        detail: 0.45,
        contrast: 1.2,
        curve: 'linear',
        primaryColor: '#1c1e22',
        secondaryColor: '#7a8290',
        accentColor: '#4ade80',
        blendMode: 'overlay',
        opacity: 0.38,
      },
    ],
    postProcess: {
      ...DEFAULT_POST_PROCESS,
      contrast: 14,
      bloomIntensity: 0.42,
      bloomThreshold: 0.55,
      emboss: 0.25,
      sharpen: 0.2,
    },
  },
  {
    id: 'curl-gravure-steel',
    name: 'Guilloché Curl Gravure',
    category: 'Engraved',
    passes: [
      {
        id: 'p-cg-1',
        enabled: true,
        name: 'Curl Gravure Etch',
        algorithm: 'gravure',
        seed: 1337,
        scale: 4,
        octaves: 4,
        warp: 1.45,
        detail: 0.62,
        contrast: 1.45,
        curve: 'sineFold',
        primaryColor: '#16181c',
        secondaryColor: '#7b8290',
        accentColor: '#4ade80',
        blendMode: 'normal',
        opacity: 1,
      },
    ],
    postProcess: {
      ...DEFAULT_POST_PROCESS,
      emboss: 0.55,
      sharpen: 0.3,
      bloomIntensity: 0.2,
      contrast: 18,
    },
  },
  {
    id: 'glowing-basalt-stone',
    name: 'Fractured Emerald Stone',
    category: 'Natural',
    passes: [
      {
        id: 'p-gs-1',
        enabled: true,
        name: 'Basalt Bedrock',
        algorithm: 'stone',
        seed: 912,
        scale: 5,
        octaves: 5,
        warp: 0.9,
        detail: 0.6,
        contrast: 1.4,
        curve: 'smoothstep',
        primaryColor: '#181a1d',
        secondaryColor: '#5b616b',
        accentColor: '#16a34a',
        blendMode: 'normal',
        opacity: 1,
      },
      {
        id: 'p-gs-2',
        enabled: true,
        name: 'Bioluminescent Fissures',
        algorithm: 'glowing',
        seed: 518,
        scale: 4,
        octaves: 4,
        warp: 1.1,
        detail: 0.5,
        contrast: 1.75,
        curve: 'exponential',
        primaryColor: '#0f1114',
        secondaryColor: '#252930',
        accentColor: '#34d399',
        blendMode: 'screen',
        opacity: 0.85,
      },
    ],
    postProcess: {
      ...DEFAULT_POST_PROCESS,
      bloomIntensity: 0.65,
      bloomThreshold: 0.48,
      bloomRadius: 6,
      emboss: 0.3,
    },
  },
  {
    id: 'brushed-titanium',
    name: 'Brushed Titanium Alloy',
    category: 'Metal',
    passes: [
      {
        id: 'p-bt-1',
        enabled: true,
        name: 'Anisotropic Steel',
        algorithm: 'metal',
        seed: 2048,
        scale: 7,
        octaves: 5,
        warp: 0.45,
        detail: 0.72,
        contrast: 1.35,
        curve: 'ridged',
        primaryColor: '#23262d',
        secondaryColor: '#98a0ae',
        accentColor: '#a7f3d0',
        blendMode: 'normal',
        opacity: 1,
      },
    ],
    postProcess: {
      ...DEFAULT_POST_PROCESS,
      contrast: 20,
      sharpen: 0.35,
      bloomIntensity: 0.12,
      emboss: 0.2,
    },
  },
  {
    id: 'plasma-reactor-core',
    name: 'Reactor Plasma Matrix',
    category: 'Glowing',
    passes: [
      {
        id: 'p-pr-1',
        enabled: true,
        name: 'Plasma Filaments',
        algorithm: 'glowing',
        seed: 606,
        scale: 5,
        octaves: 5,
        warp: 1.4,
        detail: 0.65,
        contrast: 1.9,
        curve: 'exponential',
        primaryColor: '#101215',
        secondaryColor: '#242930',
        accentColor: '#22c55e',
        blendMode: 'normal',
        opacity: 1,
      },
      {
        id: 'p-pr-2',
        enabled: true,
        name: 'Curl Harmonics',
        algorithm: 'gravure',
        seed: 808,
        scale: 3,
        octaves: 3,
        warp: 1.6,
        detail: 0.4,
        contrast: 1.2,
        curve: 'ridged',
        primaryColor: '#14171a',
        secondaryColor: '#3a4149',
        accentColor: '#86efac',
        blendMode: 'add',
        opacity: 0.45,
      },
    ],
    postProcess: {
      ...DEFAULT_POST_PROCESS,
      bloomIntensity: 0.95,
      bloomThreshold: 0.42,
      bloomRadius: 7,
      chromaticAberration: 1,
      vignette: 0.25,
    },
  },
  {
    id: 'circuit-monolith',
    name: 'Monolith Circuit Grid',
    category: 'Tech',
    passes: [
      {
        id: 'p-cm-1',
        enabled: true,
        name: 'Logic Traces',
        algorithm: 'circuit',
        seed: 314,
        scale: 5,
        octaves: 3,
        warp: 0.2,
        detail: 0.55,
        contrast: 1.3,
        curve: 'stepped',
        primaryColor: '#16181c',
        secondaryColor: '#484e58',
        accentColor: '#22c55e',
        blendMode: 'normal',
        opacity: 1,
      },
    ],
    postProcess: {
      ...DEFAULT_POST_PROCESS,
      bloomIntensity: 0.5,
      bloomThreshold: 0.55,
      sharpen: 0.4,
    },
  },
];
