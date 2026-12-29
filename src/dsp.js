export const VISUALIZER_MODES = ['bars', 'wave', 'circle', 'mirror'];
export const PALETTES = ['rainbow', 'cyberpunk', 'ocean', 'fire'];
export const VALID_FFT_SIZES = [256, 512, 1024, 2048];

export function clamp(value, min, max) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export function computeSeekTime(clientX, rectLeft, rectWidth, duration) {
  if (!Number.isFinite(duration) || duration <= 0) return null;
  if (!Number.isFinite(rectWidth) || rectWidth <= 0) return null;
  const ratio = clamp((clientX - rectLeft) / rectWidth, 0, 1);
  return ratio * duration;
}

export function getPaletteColor(paletteName, ratio, intensity = 0.8) {
  const r = clamp(ratio, 0, 1);
  const k = clamp(intensity, 0, 1);

  switch (paletteName) {
    case 'cyberpunk': {
      // Magenta (315) -> Violet (275) -> Cyan (185)
      const hue = Math.round(315 - r * 130);
      const light = Math.round(46 + k * 20);
      return `hsl(${hue}, 96%, ${light}%)`;
    }
    case 'ocean': {
      // Deep blue (230) -> Cyan/Aqua (175)
      const hue = Math.round(230 - r * 55);
      const light = Math.round(40 + k * 28);
      return `hsl(${hue}, 92%, ${light}%)`;
    }
    case 'fire': {
      // Crimson (0) -> Orange (28) -> Gold (52)
      const hue = Math.round(r * 52);
      const light = Math.round(44 + k * 22);
      return `hsl(${hue}, 100%, ${light}%)`;
    }
    case 'rainbow':
    default: {
      const hue = Math.round(r * 320);
      const light = Math.round(46 + k * 20);
      return `hsl(${hue}, 95%, ${light}%)`;
    }
  }
}

export function computeFrequencyMetrics(freqBins, sampleRate = 44100, fftSize = 512) {
  const len = freqBins?.length || 0;
  if (len === 0 || !Number.isFinite(sampleRate) || sampleRate <= 0) {
    return { bass: 0, mid: 0, treble: 0, rms: 0, peakDb: -60, dominantHz: 0 };
  }

  const binHz = sampleRate / fftSize;
  let bassSum = 0;
  let bassCount = 0;
  let midSum = 0;
  let midCount = 0;
  let trebleSum = 0;
  let trebleCount = 0;
  let sqSum = 0;
  let maxVal = 0;
  let maxIdx = 0;

  for (let i = 0; i < len; i += 1) {
    const val = freqBins[i] || 0;
    const freq = i * binHz;
    sqSum += val * val;

    if (i >= 1 && val > maxVal) {
      maxVal = val;
      maxIdx = i;
    }

    if (freq >= 20 && freq <= 250) {
      bassSum += val;
      bassCount += 1;
    } else if (freq > 250 && freq <= 2000) {
      midSum += val;
      midCount += 1;
    } else if (freq > 2000 && freq <= 12000) {
      trebleSum += val;
      trebleCount += 1;
    }
  }

  const toPct = (sum, count) => (count > 0 ? Math.round(clamp((sum / count / 255) * 100, 0, 100)) : 0);
  const rmsNorm = Math.sqrt(sqSum / len) / 255;
  const peakNorm = maxVal / 255;
  const peakDb = peakNorm <= 0.001 ? -60 : Math.round(clamp(20 * Math.log10(peakNorm), -60, 0));

  return {
    bass: toPct(bassSum, bassCount),
    mid: toPct(midSum, midCount),
    treble: toPct(trebleSum, trebleCount),
    rms: Math.round(clamp(rmsNorm * 100, 0, 100)),
    peakDb,
    dominantHz: maxVal > 0 ? Math.round(maxIdx * binHz) : 0,
  };
}

export function dedupeTracks(tracks) {
  const seen = new Set();
  const out = [];
  for (const track of tracks || []) {
    if (!track || seen.has(track.id)) continue;
    seen.add(track.id);
    out.push(track);
  }
  return out;
}

export function upgradeArtworkUrl(url) {
  if (typeof url !== 'string' || !url.trim()) return '';
  return url.replace('100x100bb', '300x300bb');
}
