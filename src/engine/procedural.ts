import {
  BlendMode,
  MathCurveType,
  ProceduralAlgorithm,
  ProceduralPass,
} from '../types/texture';

export interface RGB {
  r: number;
  g: number;
  b: number;
}

export function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0');
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function modInt(n: number, m: number): number {
  return ((n % m) + m) % m;
}

// Fast deterministic 2D integer hash -> [0, 1]
function hash2(ix: number, iy: number, seed: number): number {
  let h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

// Periodic gradient/value noise that wraps cleanly on [0, periodX) x [0, periodY)
export function periodicNoise(
  x: number,
  y: number,
  periodX: number,
  periodY: number,
  seed: number
): number {
  const px = Math.max(1, Math.round(periodX));
  const py = Math.max(1, Math.round(periodY));
  const fx = x * px;
  const fy = y * py;

  const ix0 = Math.floor(fx);
  const iy0 = Math.floor(fy);
  const tx = fx - ix0;
  const ty = fy - iy0;

  const wx0 = modInt(ix0, px);
  const wy0 = modInt(iy0, py);
  const wx1 = modInt(ix0 + 1, px);
  const wy1 = modInt(iy0 + 1, py);

  const u = fade(tx);
  const v = fade(ty);

  const n00 = hash2(wx0, wy0, seed);
  const n10 = hash2(wx1, wy0, seed);
  const n01 = hash2(wx0, wy1, seed);
  const n11 = hash2(wx1, wy1, seed);

  return lerp(lerp(n00, n10, u), lerp(n01, n11, u), v);
}

// Periodic multi-octave Fractional Brownian Motion
export function periodicFbm(
  x: number,
  y: number,
  basePeriodX: number,
  basePeriodY: number,
  octaves: number,
  detail: number,
  seed: number
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let px = Math.max(1, Math.round(basePeriodX));
  let py = Math.max(1, Math.round(basePeriodY));
  const gain = 0.35 + detail * 0.3;

  for (let o = 0; o < octaves; o++) {
    sum += amp * periodicNoise(x, y, px, py, seed + o * 101);
    norm += amp;
    px *= 2;
    py *= 2;
    amp *= gain;
  }
  return norm > 0 ? sum / norm : 0;
}

// Periodic Voronoi / Worley cellular noise on a wrapped torus
function periodicVoronoi(
  x: number,
  y: number,
  period: number,
  seed: number,
  jitter = 0.85
): { f1: number; f2: number; cellVal: number } {
  const p = Math.max(1, Math.round(period));
  const fx = x * p;
  const fy = y * p;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);

  let f1 = 999;
  let f2 = 999;
  let cellVal = 0;

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx;
      const cy = iy + dy;
      const wx = modInt(cx, p);
      const wy = modInt(cy, p);

      const rx = 0.5 + (hash2(wx, wy, seed) - 0.5) * jitter;
      const ry = 0.5 + (hash2(wx, wy, seed + 7919) - 0.5) * jitter;

      const pxPos = cx + rx;
      const pyPos = cy + ry;
      const distX = pxPos - fx;
      const distY = pyPos - fy;
      const d = Math.sqrt(distX * distX + distY * distY);

      if (d < f1) {
        f2 = f1;
        f1 = d;
        cellVal = hash2(wx, wy, seed + 31337);
      } else if (d < f2) {
        f2 = d;
      }
    }
  }
  return { f1, f2, cellVal };
}

// 2D Periodic Curl vector field (div-free swirling flow)
function periodicCurl(
  x: number,
  y: number,
  period: number,
  octaves: number,
  detail: number,
  seed: number
): { vx: number; vy: number; psi: number } {
  const eps = 0.004;
  const psi = periodicFbm(x, y, period, period, octaves, detail, seed);
  const psiDx = periodicFbm(x + eps, y, period, period, octaves, detail, seed);
  const psiDy = periodicFbm(x, y + eps, period, period, octaves, detail, seed);

  // Curl of scalar potential psi: (dPsi/dy, -dPsi/dx)
  const vx = (psiDy - psi) / eps;
  const vy = -(psiDx - psi) / eps;
  return { vx, vy, psi };
}

// Evaluate math shaping curve for both pixel synthesis and Math Graph Visualizer
export function evaluateMathCurve(x: number, curve: MathCurveType): number {
  const t = clamp01(x);
  switch (curve) {
    case 'linear':
      return t;
    case 'smoothstep':
      return t * t * (3 - 2 * t);
    case 'ridged':
      return 1 - Math.abs(t * 2 - 1);
    case 'sineFold':
      return 0.5 + 0.5 * Math.sin(t * Math.PI * 4 - Math.PI * 0.5);
    case 'exponential':
      return Math.pow(t, 2.4);
    case 'stepped': {
      const steps = 6;
      return Math.floor(t * steps) / (steps - 1);
    }
  }
}

export function getMathCurveFormula(curve: MathCurveType): string {
  switch (curve) {
    case 'linear':
      return 'f(x) = x';
    case 'smoothstep':
      return 'f(x) = 3x² - 2x³';
    case 'ridged':
      return 'f(x) = 1 - |2x - 1|';
    case 'sineFold':
      return 'f(x) = 0.5 + 0.5·sin(4πx - π/2)';
    case 'exponential':
      return 'f(x) = x^2.4';
    case 'stepped':
      return 'f(x) = ⌊6x⌋ / 5';
  }
}

export function getAlgorithmFormula(algo: ProceduralAlgorithm): string {
  switch (algo) {
    case 'metal':
      return 'I(u,v) = FBM(u·k, v·6k) + 0.2·sin(v·π·N)';
    case 'stone':
      return 'I(u,v) = FBM(u,v) · smooth(F₂ - F₁)';
    case 'glowing':
      return "E(u,v) = 1 / (|2·FBM(u',v') - 1|·12 + ε)";
    case 'gravure':
      return 'G(u,v) = cos(ω·ψ(u + ∇×ψ, v + ∇×ψ))';
    case 'circuit':
      return 'C(u,v) = quant(F₂ - F₁) ⊕ trace(u,v)';
    case 'beastBlock':
      return 'B(u,v) = bevel(u,v) + seamGlow(u,v)';
  }
}

function blendChannel(a: number, b: number, mode: BlendMode): number {
  switch (mode) {
    case 'normal':
      return b;
    case 'add':
      return Math.min(255, a + b);
    case 'multiply':
      return (a * b) / 255;
    case 'screen':
      return 255 - ((255 - a) * (255 - b)) / 255;
    case 'overlay':
      return a < 128 ? (2 * a * b) / 255 : 255 - (2 * (255 - a) * (255 - b)) / 255;
    case 'difference':
      return Math.abs(a - b);
  }
}

// Sample a single procedural pass at normalized (u, v) in [0, 1)
function samplePass(
  u: number,
  v: number,
  pass: ProceduralPass,
  c1: RGB,
  c2: RGB,
  c3: RGB
): RGB {
  const scale = Math.max(1, Math.round(pass.scale));
  const octaves = Math.max(1, Math.min(8, Math.round(pass.octaves)));
  const warp = pass.warp;
  const detail = pass.detail;
  const seed = pass.seed;

  let baseVal = 0.5;
  let accentMix = 0;

  if (pass.algorithm === 'metal') {
    // Brushed anisotropic metal + micro-scratches + subtle machined bands
    const wx = warp * 0.08 * (periodicNoise(u, v, scale, scale, seed + 13) - 0.5);
    const wy = warp * 0.03 * (periodicNoise(u, v, scale, scale, seed + 29) - 0.5);
    const brushed = periodicFbm(
      u + wx,
      v + wy,
      Math.max(1, Math.round(scale * 0.5)),
      scale * 6,
      octaves,
      detail,
      seed
    );
    const scratch = periodicNoise(u, v, scale * 2, scale * 14, seed + 401);
    const band = 0.5 + 0.5 * Math.sin((v * scale + brushed * 0.6) * Math.PI * 2);
    const raw = brushed * 0.72 + scratch * (0.12 + detail * 0.16) + band * 0.16;
    baseVal = clamp01((raw - 0.5) * pass.contrast + 0.5);
    baseVal = evaluateMathCurve(baseVal, pass.curve);

    // Subtle specular metallic sheen accent along highlight peaks
    accentMix = clamp01((baseVal - 0.72) * 3.5) * (0.35 + detail * 0.5);
  } else if (pass.algorithm === 'stone') {
    // Cracked basalt / mineral granite with Voronoi fracture edges
    const wX =
      warp * 0.06 * (periodicFbm(u, v, scale, scale, 3, 0.5, seed + 19) - 0.5);
    const wY =
      warp * 0.06 * (periodicFbm(u, v, scale, scale, 3, 0.5, seed + 43) - 0.5);
    const nu = u + wX;
    const nv = v + wY;

    const vor = periodicVoronoi(nu, nv, Math.max(2, scale), seed, 0.9);
    const rockFbm = periodicFbm(nu, nv, scale * 2, scale * 2, octaves, detail, seed + 77);
    const crackEdge = clamp01((vor.f2 - vor.f1) * (4.5 + detail * 4));
    const grain = periodicNoise(u, v, scale * 8, scale * 8, seed + 907);

    const raw = rockFbm * 0.65 + vor.cellVal * 0.2 + grain * (0.08 + detail * 0.14);
    const sculpted = raw * (0.35 + 0.65 * crackEdge);
    baseVal = clamp01((sculpted - 0.5) * pass.contrast + 0.5);
    baseVal = evaluateMathCurve(baseVal, pass.curve);

    // Deep fracture veins pick up accent mineral/moss tint
    accentMix = clamp01(1 - crackEdge * 1.4) * 0.85;
  } else if (pass.algorithm === 'glowing') {
    // Glowing plasma veins & energy filaments on dark matrix
    const curl = periodicCurl(u, v, Math.max(1, Math.round(scale * 0.75)), 2, 0.5, seed + 51);
    const nu = u + curl.vx * 0.012 * warp;
    const nv = v + curl.vy * 0.012 * warp;

    const fbm = periodicFbm(nu, nv, scale, scale, octaves, detail, seed);
    const ridge = Math.abs(fbm * 2 - 1);
    const vein = clamp01(1 / (ridge * (10 + detail * 10) + 0.45) - 0.15);

    const vor = periodicVoronoi(nu, nv, Math.max(2, Math.round(scale * 0.8)), seed + 222);
    const core = clamp01(1 - vor.f1 * 2.4);
    const energy = clamp01(Math.max(vein, core * 0.85));

    baseVal = clamp01((fbm - 0.5) * pass.contrast + 0.5);
    baseVal = evaluateMathCurve(baseVal, pass.curve) * 0.45;
    accentMix = clamp01(Math.pow(energy, 1.35) * (0.7 + pass.contrast * 0.4));
  } else if (pass.algorithm === 'gravure') {
    // Special Gravure / Curle: Curl-advected guilloche / intaglio contour engraving
    let pu = u;
    let pv = v;
    const steps = 2;
    const stepSize = 0.012 * (0.4 + warp * 0.85);

    for (let s = 0; s < steps; s++) {
      const c = periodicCurl(pu, pv, scale, Math.max(1, Math.min(4, octaves)), detail, seed + s * 37);
      pu += c.vx * stepSize;
      pv += c.vy * stepSize;
    }

    const field = periodicFbm(pu, pv, scale, scale, octaves, detail, seed + 503);
    const freq = 10 + detail * 26;
    const wave = 0.5 + 0.5 * Math.cos(field * freq * Math.PI);
    const secondaryWave =
      0.5 + 0.5 * Math.sin((pu * scale - pv * scale + field * 2.5) * Math.PI * 2);

    const engraved = wave * 0.78 + secondaryWave * 0.22;
    baseVal = clamp01((engraved - 0.5) * pass.contrast + 0.5);
    baseVal = evaluateMathCurve(baseVal, pass.curve);

    // Highlight razor ridges of the curl gravure with accent color
    accentMix = clamp01((wave - 0.78) * 4.5);
  } else if (pass.algorithm === 'circuit') {
    // Industrial circuit / quantized geometric trace network
    const grid = Math.max(2, scale * 2);
    const qx = Math.floor(u * grid) / grid;
    const qy = Math.floor(v * grid) / grid;
    const cellRand = hash2(Math.floor(u * grid), Math.floor(v * grid), seed);

    const localX = (u * grid) % 1;
    const localY = (v * grid) % 1;
    const traceW = 0.08 + detail * 0.1;

    const isHoriz = cellRand > 0.45 && Math.abs(localY - 0.5) < traceW;
    const isVert = cellRand <= 0.6 && Math.abs(localX - 0.5) < traceW;
    const distCenter = Math.hypot(localX - 0.5, localY - 0.5);
    const isPad = cellRand > 0.72 && distCenter < 0.22;

    const bgNoise = periodicFbm(qx, qy, scale, scale, Math.min(4, octaves), detail, seed);
    baseVal = evaluateMathCurve(clamp01((bgNoise - 0.5) * pass.contrast + 0.5), pass.curve) * 0.55;

    if (isPad) {
      accentMix = 0.95;
      baseVal = 0.8;
    } else if (isHoriz || isVert) {
      accentMix = 0.65;
      baseVal = 0.65;
    }
  } else {
    // 'beastBlock': Heavy modular industrial beveled block with corner bolts & green seam glow
    const tiles = Math.max(1, Math.round(scale * 0.5));
    const tx = (u * tiles) % 1;
    const ty = (v * tiles) % 1;
    const tileIdxX = Math.floor(u * tiles);
    const tileIdxY = Math.floor(v * tiles);
    const tileJitter = hash2(tileIdxX, tileIdxY, seed) * 0.14;

    const edgeDist = Math.min(tx, 1 - tx, ty, 1 - ty);
    const seamWidth = 0.035;
    const bevelWidth = 0.12;

    const grain = periodicFbm(u, v, scale * 2, scale * 2, octaves, detail, seed + 88);

    if (edgeDist < seamWidth) {
      // Recessed green-lit industrial seam
      baseVal = 0.15;
      accentMix = clamp01(1 - edgeDist / seamWidth) * 0.95;
    } else if (edgeDist < bevelWidth) {
      // Chamfered steel bevel
      const bevelT = (edgeDist - seamWidth) / (bevelWidth - seamWidth);
      const topLeft = tx < 0.5 || ty < 0.5 ? 1 : 0.65;
      baseVal = clamp01((0.3 + bevelT * 0.45) * topLeft + grain * 0.12);
      accentMix = (1 - bevelT) * 0.18;
    } else {
      // Inner armored plate + corner rivets
      const cx = Math.min(Math.abs(tx - 0.18), Math.abs(tx - 0.82));
      const cy = Math.min(Math.abs(ty - 0.18), Math.abs(ty - 0.82));
      const boltDist = Math.hypot(cx, cy);
      const isBolt = boltDist < 0.042;
      const innerGroove = Math.abs(edgeDist - 0.22) < 0.012;

      const plate = 0.42 + grain * 0.25 + tileJitter;
      baseVal = isBolt ? 0.82 : innerGroove ? 0.24 : plate;
      baseVal = evaluateMathCurve(clamp01((baseVal - 0.5) * pass.contrast + 0.5), pass.curve);
      accentMix = isBolt ? 0.25 : 0;
    }
  }

  // Mix primary -> secondary by baseVal, then mix accent color by accentMix
  const rBase = lerp(c1.r, c2.r, baseVal);
  const gBase = lerp(c1.g, c2.g, baseVal);
  const bBase = lerp(c1.b, c2.b, baseVal);

  return {
    r: lerp(rBase, c3.r, accentMix),
    g: lerp(gBase, c3.g, accentMix),
    b: lerp(bBase, c3.b, accentMix),
  };
}

export function renderProceduralStack(
  width: number,
  height: number,
  passes: ProceduralPass[]
): ImageData {
  const output = new ImageData(width, height);
  const data = output.data;

  // Initialize base dark slate/gray canvas
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 24;
    data[i + 1] = 26;
    data[i + 2] = 30;
    data[i + 3] = 255;
  }

  const activePasses = passes.filter((p) => p.enabled && p.opacity > 0);
  if (activePasses.length === 0) return output;

  for (const pass of activePasses) {
    const c1 = hexToRgb(pass.primaryColor);
    const c2 = hexToRgb(pass.secondaryColor);
    const c3 = hexToRgb(pass.accentColor);
    const opacity = clamp01(pass.opacity);

    for (let y = 0; y < height; y++) {
      const v = y / height;
      const rowOffset = y * width * 4;
      for (let x = 0; x < width; x++) {
        const u = x / width;
        const sampled = samplePass(u, v, pass, c1, c2, c3);
        const idx = rowOffset + x * 4;

        const br = blendChannel(data[idx], sampled.r, pass.blendMode);
        const bg = blendChannel(data[idx + 1], sampled.g, pass.blendMode);
        const bb = blendChannel(data[idx + 2], sampled.b, pass.blendMode);

        data[idx] = lerp(data[idx], br, opacity);
        data[idx + 1] = lerp(data[idx + 1], bg, opacity);
        data[idx + 2] = lerp(data[idx + 2], bb, opacity);
        data[idx + 3] = 255;
      }
    }
  }

  return output;
}
