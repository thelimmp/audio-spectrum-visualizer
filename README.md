# Audio Spectrum Visualizer (Web Audio API + Canvas FFT)

Interactive, zero-dependency **real-time audio spectrum visualizer** built with **HTML5 Canvas (HiDPI 60 FPS)**, **Web Audio API (FFT)**, and **Vanilla ES Modules**.

Originally created for the *Computer Graphics* course (7th Semester, Systems Engineering — UNA Puno) and upgraded with HiDPI rendering, 4 visualizer modes, 4 color palettes, local audio drag & drop, live microphone capture, an offline **Demo Synth** generator, real album artwork, live DSP telemetry (FPS, peak dB, dominant Hz, bass/mid/treble bands), automated Node tests, CI, and GitHub Pages deployment.

**Live Demo:** https://thelimmp.github.io/audio-spectrum-visualizer/

---

## Features

- **4 Real-Time Visualizers:** `Barras` (with falling peak-hold caps), `Onda` (oscilloscope), `Círculo` (radial spectrum pulsing with bass), and `Espejo` (mirrored frequency bars).
- **4 Color Palettes:** `Arcoíris`, `Cyberpunk`, `Océano`, and `Fuego`.
- **Configurable FFT Resolution:** `256`, `512`, `1024`, or `2048` points.
- **3 Audio Sources:**
  1. **iTunes Search API** (no API key required) with real album artwork and related tracks.
  2. **Local Audio Files** (drag & drop or file picker: `MP3`, `WAV`, `OGG`, `M4A`, `FLAC`).
  3. **Live Microphone & Offline Demo Synth** (120 BPM Web Audio synthwave loop so it works even offline).
- **Live DSP Telemetry:** FPS counter, peak dB meter, dominant frequency (Hz), and Bass / Mid / Treble energy bars.
- **Playback Controls:** Safe click/drag seek bar, volume (persisted in `localStorage`), mute, speed (`0.75x` – `1.5x`), prev/next/restart, and fullscreen mode.

---

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `Space` | Play / Pause |
| `←` / `→` | Previous / Next track |
| `Shift + ←` | Restart track |
| `↑` / `↓` | Volume ±5% |
| `M` | Mute / Unmute |
| `V` | Cycle visualizer mode |
| `F` | Toggle fullscreen |

---

## Run Locally

Because it uses ES modules, serve it over HTTP (no build step required):

```bash
python -m http.server 8080
```

Open `http://localhost:8080`.

---

## Tests & CI

```bash
npm run check
npm test
```

Uses Node.js built-in `node:test` + `node:assert/strict` (zero dependencies) to verify DSP utilities (`formatTime`, `computeSeekTime`, `computeFrequencyMetrics`, `getPaletteColor`, `dedupeTracks`, `upgradeArtworkUrl`) and module integrity.

---

## Key Bugfixes Over Original `aspectro`

- Renamed `Audio` module to `AudioEngine` so it never shadows global `window.Audio`.
- Replaced racy `setInterval` crossfades with cancellable `GainNode` ramps.
- Added HiDPI `devicePixelRatio` scaling and removed per-bar `shadowBlur` for smooth 60 FPS.
- Clamped seek bar calculations and guarded against `NaN`/`Infinity` audio durations.
- Rendered real iTunes album artwork (upgraded to `300x300`) instead of static emoji placeholders.
- Added microphone feedback protection (mic connects only to `AnalyserNode`, never to speakers).
- Renamed `aspectro.html` to `index.html` for GitHub Pages compatibility.

---

## License

MIT License — see [LICENSE](LICENSE).
