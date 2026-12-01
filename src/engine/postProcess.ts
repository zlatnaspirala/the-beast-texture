import {
  OutputMapMode,
  PostProcessSettings,
  TextureAnalytics,
} from '../types/texture';

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      case bn:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }
  return [h, s, l];
}

function hue2rgb(p: number, q: number, t: number): number {
  let tt = t;
  if (tt < 0) tt += 1;
  if (tt > 1) tt -= 1;
  if (tt < 1 / 6) return p + (q - p) * 6 * tt;
  if (tt < 1 / 2) return q;
  if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
  return p;
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

// Separable box blur on a 3-channel Float32Array
function boxBlurFloat(
  src: Float32Array,
  width: number,
  height: number,
  radius: number
): Float32Array {
  const r = Math.max(1, Math.round(radius));
  const tmp = new Float32Array(src.length);
  const dst = new Float32Array(src.length);
  const diam = r * 2 + 1;

  // Horizontal pass (periodic wrap for seamless bloom)
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sr = 0;
    let sg = 0;
    let sb = 0;
    for (let k = -r; k <= r; k++) {
      const wx = ((k % width) + width) % width;
      const idx = (row + wx) * 3;
      sr += src[idx];
      sg += src[idx + 1];
      sb += src[idx + 2];
    }
    for (let x = 0; x < width; x++) {
      const outIdx = (row + x) * 3;
      tmp[outIdx] = sr / diam;
      tmp[outIdx + 1] = sg / diam;
      tmp[outIdx + 2] = sb / diam;

      const xRem = (((x - r) % width) + width) % width;
      const xAdd = (x + r + 1) % width;
      const remIdx = (row + xRem) * 3;
      const addIdx = (row + xAdd) * 3;
      sr += src[addIdx] - src[remIdx];
      sg += src[addIdx + 1] - src[remIdx + 1];
      sb += src[addIdx + 2] - src[remIdx + 2];
    }
  }

  // Vertical pass
  for (let x = 0; x < width; x++) {
    let sr = 0;
    let sg = 0;
    let sb = 0;
    for (let k = -r; k <= r; k++) {
      const wy = ((k % height) + height) % height;
      const idx = (wy * width + x) * 3;
      sr += tmp[idx];
      sg += tmp[idx + 1];
      sb += tmp[idx + 2];
    }
    for (let y = 0; y < height; y++) {
      const outIdx = (y * width + x) * 3;
      dst[outIdx] = sr / diam;
      dst[outIdx + 1] = sg / diam;
      dst[outIdx + 2] = sb / diam;

      const yRem = (((y - r) % height) + height) % height;
      const yAdd = (y + r + 1) % height;
      const remIdx = (yRem * width + x) * 3;
      const addIdx = (yAdd * width + x) * 3;
      sr += tmp[addIdx] - tmp[remIdx];
      sg += tmp[addIdx + 1] - tmp[remIdx + 1];
      sb += tmp[addIdx + 2] - tmp[remIdx + 2];
    }
  }

  return dst;
}

export function applyPostProcessing(
  source: ImageData,
  settings: PostProcessSettings,
  outputMode: OutputMapMode = 'albedo'
): ImageData {
  const { width, height } = source;
  const src = source.data;
  const out = new ImageData(width, height);
  const dst = out.data;

  // Step 1: Pixelate + Color Grade (Brightness, Contrast, Gamma, Hue/Sat, Posterize, Invert)
  const pixSize = Math.max(1, Math.round(settings.pixelate));
  const brightOffset = (settings.brightness / 100) * 255;
  const contrastFactor =
    (259 * (settings.contrast + 255)) / (255 * (259 - settings.contrast));
  const invGamma = 1 / Math.max(0.1, settings.gamma);
  const hasHsl = settings.saturation !== 0 || settings.hueShift !== 0;
  const hueOffset = settings.hueShift / 360;
  const satScale = 1 + settings.saturation / 100;

  for (let y = 0; y < height; y++) {
    const sy = pixSize > 1 ? Math.floor(y / pixSize) * pixSize : y;
    for (let x = 0; x < width; x++) {
      const sx = pixSize > 1 ? Math.floor(x / pixSize) * pixSize : x;
      const sIdx = (sy * width + sx) * 4;
      const dIdx = (y * width + x) * 4;

      let r = src[sIdx];
      let g = src[sIdx + 1];
      let b = src[sIdx + 2];

      // Gamma
      if (settings.gamma !== 1) {
        r = Math.pow(r / 255, invGamma) * 255;
        g = Math.pow(g / 255, invGamma) * 255;
        b = Math.pow(b / 255, invGamma) * 255;
      }

      // Brightness & Contrast
      r = contrastFactor * (r + brightOffset - 128) + 128;
      g = contrastFactor * (g + brightOffset - 128) + 128;
      b = contrastFactor * (b + brightOffset - 128) + 128;

      r = clamp255(r);
      g = clamp255(g);
      b = clamp255(b);

      if (hasHsl) {
        const [h, s, l] = rgbToHsl(r, g, b);
        const nh = (((h + hueOffset) % 1) + 1) % 1;
        const ns = Math.max(0, Math.min(1, s * satScale));
        [r, g, b] = hslToRgb(nh, ns, l);
      }

      if (settings.posterize >= 2) {
        const levels = Math.round(settings.posterize) - 1;
        r = Math.round((r / 255) * levels) * (255 / levels);
        g = Math.round((g / 255) * levels) * (255 / levels);
        b = Math.round((b / 255) * levels) * (255 / levels);
      }

      if (settings.invert) {
        r = 255 - r;
        g = 255 - g;
        b = 255 - b;
      }

      dst[dIdx] = r;
      dst[dIdx + 1] = g;
      dst[dIdx + 2] = b;
      dst[dIdx + 3] = src[sIdx + 3];
    }
  }

  // Step 2: Sharpen & Emboss convolution (wrapped seamlessly)
  if (settings.sharpen > 0 || settings.emboss > 0) {
    const snap = new Uint8ClampedArray(dst);
    const sh = settings.sharpen;
    const em = settings.emboss;

    for (let y = 0; y < height; y++) {
      const ym = (y - 1 + height) % height;
      const yp = (y + 1) % height;
      for (let x = 0; x < width; x++) {
        const xm = (x - 1 + width) % width;
        const xp = (x + 1) % width;

        const c = (y * width + x) * 4;
        const n = (ym * width + x) * 4;
        const s = (yp * width + x) * 4;
        const w = (y * width + xm) * 4;
        const e = (y * width + xp) * 4;
        const nw = (ym * width + xm) * 4;
        const se = (yp * width + xp) * 4;

        for (let ch = 0; ch < 3; ch++) {
          let val = snap[c + ch];
          if (sh > 0) {
            const lap =
              4 * snap[c + ch] -
              snap[n + ch] -
              snap[s + ch] -
              snap[w + ch] -
              snap[e + ch];
            val += lap * sh * 0.65;
          }
          if (em > 0) {
            const relief = (snap[se + ch] - snap[nw + ch]) * em;
            val += relief;
          }
          dst[c + ch] = clamp255(val);
        }
      }
    }
  }

  // Step 3: Optical Bloom (bright-pass + box blur + screen/add)
  if (settings.bloomIntensity > 0) {
    const bright = new Float32Array(width * height * 3);
    const thresh = settings.bloomThreshold * 255;

    for (let i = 0, j = 0; i < dst.length; i += 4, j += 3) {
      const r = dst[i];
      const g = dst[i + 1];
      const b = dst[i + 2];
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (lum > thresh) {
        const factor = Math.min(1, (lum - thresh) / Math.max(1, 255 - thresh));
        bright[j] = r * factor;
        bright[j + 1] = g * factor;
        bright[j + 2] = b * factor;
      }
    }

    const blurred = boxBlurFloat(bright, width, height, settings.bloomRadius);
    const intensity = settings.bloomIntensity;
    for (let i = 0, j = 0; i < dst.length; i += 4, j += 3) {
      dst[i] = clamp255(dst[i] + blurred[j] * intensity);
      dst[i + 1] = clamp255(dst[i + 1] + blurred[j + 1] * intensity);
      dst[i + 2] = clamp255(dst[i + 2] + blurred[j + 2] * intensity);
    }
  }

  // Step 4: Chromatic Aberration
  if (settings.chromaticAberration > 0) {
    const snap = new Uint8ClampedArray(dst);
    const shift = Math.round(settings.chromaticAberration);
    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 0; x < width; x++) {
        const xr = (x + shift) % width;
        const xb = (x - shift + width) % width;
        const idx = (row + x) * 4;
        dst[idx] = snap[(row + xr) * 4];
        dst[idx + 2] = snap[(row + xb) * 4 + 2];
      }
    }
  }

  // Step 5: Scanlines, Grain, Vignette
  if (settings.scanlines > 0 || settings.grain > 0 || settings.vignette > 0) {
    const halfW = width * 0.5;
    const halfH = height * 0.5;
    for (let y = 0; y < height; y++) {
      const scanFactor =
        settings.scanlines > 0 && y % 2 === 1 ? 1 - settings.scanlines * 0.75 : 1;
      const dy = (y - halfH) / halfH;

      for (let x = 0; x < width; x++) {
        const dx = (x - halfW) / halfW;
        let vig = 1;
        if (settings.vignette > 0) {
          const dist2 = dx * dx + dy * dy;
          vig = Math.max(0, 1 - dist2 * settings.vignette * 0.65);
        }

        let noiseOffset = 0;
        if (settings.grain > 0) {
          // Fast deterministic pixel grain hash
          let h = (x * 374761393 + y * 668265263) | 0;
          h = ((h ^ (h >> 13)) * 1274126177) | 0;
          const rand = ((h ^ (h >> 16)) >>> 0) / 4294967295 - 0.5;
          noiseOffset = rand * settings.grain * 255;
        }

        const idx = (y * width + x) * 4;
        const mult = scanFactor * vig;
        dst[idx] = clamp255(dst[idx] * mult + noiseOffset);
        dst[idx + 1] = clamp255(dst[idx + 1] * mult + noiseOffset);
        dst[idx + 2] = clamp255(dst[idx + 2] * mult + noiseOffset);
      }
    }
  }

  // Step 6: Optional Height / Normal Map output mode
  if (outputMode === 'height') {
    for (let i = 0; i < dst.length; i += 4) {
      const lum = Math.round(0.299 * dst[i] + 0.587 * dst[i + 1] + 0.114 * dst[i + 2]);
      dst[i] = lum;
      dst[i + 1] = lum;
      dst[i + 2] = lum;
    }
  } else if (outputMode === 'normal') {
    return generateNormalMap(out, 2.8);
  }

  return out;
}

export function generateNormalMap(source: ImageData, strength = 2.5): ImageData {
  const { width, height, data } = source;
  const lum = new Float32Array(width * height);

  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    lum[p] = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
  }

  const out = new ImageData(width, height);
  const dst = out.data;

  for (let y = 0; y < height; y++) {
    const ym = (y - 1 + height) % height;
    const yp = (y + 1) % height;
    for (let x = 0; x < width; x++) {
      const xm = (x - 1 + width) % width;
      const xp = (x + 1) % width;

      // Sobel gradient with seamless torus wrap
      const tl = lum[ym * width + xm];
      const t = lum[ym * width + x];
      const tr = lum[ym * width + xp];
      const l = lum[y * width + xm];
      const r = lum[y * width + xp];
      const bl = lum[yp * width + xm];
      const b = lum[yp * width + x];
      const br = lum[yp * width + xp];

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (y * width + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  return out;
}

export function computeTextureAnalytics(
  imageData: ImageData,
  scanlineRatio: number
): TextureAnalytics {
  const bins = 64;
  const histR = new Array(bins).fill(0);
  const histG = new Array(bins).fill(0);
  const histB = new Array(bins).fill(0);
  const histL = new Array(bins).fill(0);

  const { width, height, data } = imageData;
  const totalPixels = width * height;

  let minLum = 255;
  let maxLum = 0;
  let sumLum = 0;
  let sumSqLum = 0;

  // Subsample stride of 2 for 1024x1024 speed while staying accurate
  const stride = width >= 1024 ? 2 : 1;
  let count = 0;

  for (let y = 0; y < height; y += stride) {
    for (let x = 0; x < width; x += stride) {
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;

      histR[Math.min(bins - 1, (r * bins) >> 8)]++;
      histG[Math.min(bins - 1, (g * bins) >> 8)]++;
      histB[Math.min(bins - 1, (b * bins) >> 8)]++;
      histL[Math.min(bins - 1, (l * bins) >> 8)]++;

      if (l < minLum) minLum = l;
      if (l > maxLum) maxLum = l;
      sumLum += l;
      sumSqLum += l * l;
      count++;
    }
  }

  const meanLum = count > 0 ? sumLum / count : 0;
  const variance = count > 0 ? Math.max(0, sumSqLum / count - meanLum * meanLum) : 0;
  const stdDev = Math.sqrt(variance);

  // Normalize histograms to [0, 1] relative to peak
  const maxBin = Math.max(1, ...histL, ...histR, ...histG, ...histB);
  for (let i = 0; i < bins; i++) {
    histR[i] /= maxBin;
    histG[i] /= maxBin;
    histB[i] /= maxBin;
    histL[i] /= maxBin;
  }

  // Sample 1D scanline cross-section (128 samples across width)
  const samples = 128;
  const sy = Math.max(0, Math.min(height - 1, Math.round(scanlineRatio * (height - 1))));
  const profileR: number[] = [];
  const profileG: number[] = [];
  const profileB: number[] = [];
  const profileL: number[] = [];

  for (let s = 0; s < samples; s++) {
    const sx = Math.min(width - 1, Math.floor((s / (samples - 1)) * (width - 1)));
    const idx = (sy * width + sx) * 4;
    const r = data[idx] / 255;
    const g = data[idx + 1] / 255;
    const b = data[idx + 2] / 255;
    profileR.push(r);
    profileG.push(g);
    profileB.push(b);
    profileL.push(0.2126 * r + 0.7152 * g + 0.0722 * b);
  }

  void totalPixels;

  return {
    histR,
    histG,
    histB,
    histL,
    profileR,
    profileG,
    profileB,
    profileL,
    minLum: Math.round(minLum),
    maxLum: Math.round(maxLum),
    meanLum: Math.round(meanLum),
    stdDev: Number(stdDev.toFixed(1)),
  };
}
