import {
  PALETTES,
  VISUALIZER_MODES,
  computeFrequencyMetrics,
  computeSeekTime,
  formatTime,
} from './dsp.js';
import { AudioEngine } from './audioEngine.js';
import { CanvasRenderer } from './canvasRenderer.js';
import { fetchRelatedTracks, searchTracks } from './itunesApi.js';

const STORAGE_PREFIX = 'spectrumViz_v2_';

const loadSetting = (key, fallback) => {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${key}`);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const saveSetting = (key, value) => {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
};

const escapeHtml = (text) => {
  const div = document.createElement('div');
  div.textContent = String(text ?? '');
  return div.innerHTML;
};

const $ = (id) => document.getElementById(id);

const dom = {
  stage: $('visualizerStage'),
  canvas: $('canvas'),
  audio: $('audio'),
  dropOverlay: $('dropOverlay'),
  synthBtn: $('synthBtn'),
  micBtn: $('micBtn'),
  localFileInput: $('localFileInput'),
  fullscreenBtn: $('fullscreenBtn'),
  fftSelect: $('fftSelect'),
  modeButtons: document.querySelectorAll('[data-mode]'),
  paletteButtons: document.querySelectorAll('[data-palette]'),
  fpsReadout: $('fpsReadout'),
  dbReadout: $('dbReadout'),
  hzReadout: $('hzReadout'),
  bassBar: $('bassBar'),
  midBar: $('midBar'),
  trebleBar: $('trebleBar'),
  playerArt: $('playerArt'),
  trackName: $('currentTrackName'),
  trackArtist: $('currentArtistName'),
  playPauseBtn: $('playPauseBtn'),
  prevBtn: $('prevBtn'),
  nextBtn: $('nextBtn'),
  muteBtn: $('muteBtn'),
  speedSelect: $('speedSelect'),
  progressBar: $('progressBar'),
  progressFill: $('progressFill'),
  currentTime: $('currentTime'),
  totalTime: $('totalTime'),
  volumeSlider: $('volumeSlider'),
  volumeValue: $('volumeValue'),
  searchForm: $('searchForm'),
  searchInput: $('searchInput'),
  searchBtn: $('searchBtn'),
  chips: document.querySelectorAll('.chip[data-query]'),
  tabButtons: document.querySelectorAll('.tab-btn[data-tab]'),
  resultsTab: $('resultsTab'),
  relatedTab: $('relatedTab'),
  localTab: $('localTab'),
  resultsCount: $('resultsCount'),
  relatedCount: $('relatedCount'),
  localCount: $('localCount'),
  toast: $('toast'),
};

const state = {
  mode: loadSetting('mode', 'bars'),
  palette: loadSetting('palette', 'cyberpunk'),
  fftSize: loadSetting('fftSize', 512),
  volume: loadSetting('volume', 70),
  muted: false,
  playlist: [],
  currentIndex: -1,
  localTracks: [],
  lastFrameAt: performance.now(),
  fpsSamples: 0,
  fpsAccumAt: performance.now(),
  seeking: false,
};

const engine = new AudioEngine(dom.audio);
const renderer = new CanvasRenderer(dom.canvas);
engine.setFftSize(state.fftSize);
engine.setVolume(state.volume / 100);

let toastTimer = null;
function showToast(message, type = 'info') {
  dom.toast.textContent = message;
  dom.toast.className = `toast show ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    dom.toast.className = 'toast';
  }, 2600);
}

function updateActiveControls() {
  dom.modeButtons.forEach((btn) => btn.classList.toggle('active', btn.dataset.mode === state.mode));
  dom.paletteButtons.forEach((btn) => btn.classList.toggle('active', btn.dataset.palette === state.palette));
  dom.fftSelect.value = String(state.fftSize);
  dom.synthBtn.classList.toggle('active', engine.sourceMode === 'synth');
  dom.synthBtn.textContent = engine.sourceMode === 'synth' ? '⏹ Detener Synth' : '🎹 Demo Synth';
  dom.micBtn.classList.toggle('active', engine.sourceMode === 'mic');
  dom.micBtn.textContent = engine.sourceMode === 'mic' ? '⏹ Detener Mic' : '🎤 Micrófono';
  dom.playPauseBtn.textContent = engine.isActive() ? '⏸' : '▶';
  dom.muteBtn.textContent = state.muted ? '🔇' : '🔊';
}

function setArtwork(el, src, title) {
  if (src) {
    el.innerHTML = `<img src="${escapeHtml(src)}" alt="${escapeHtml(title)}" loading="lazy" />`;
    const img = el.querySelector('img');
    img.onerror = () => {
      el.textContent = '🎵';
    };
  } else {
    el.textContent = '🎵';
  }
}

function switchTab(name) {
  dom.tabButtons.forEach((btn) => {
    const active = btn.dataset.tab === name;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  dom.resultsTab.hidden = name !== 'results';
  dom.relatedTab.hidden = name !== 'related';
  dom.localTab.hidden = name !== 'local';
}

function renderTracks(tracks, container, emptyMsg) {
  if (!tracks.length) {
    container.innerHTML = `<div class="empty-state">${escapeHtml(emptyMsg)}</div>`;
    return;
  }
  container.innerHTML = tracks
    .map((t, i) => {
      const artHtml = t.artwork
        ? `<img src="${escapeHtml(t.artwork)}" alt="${escapeHtml(t.title)}" loading="lazy" />`
        : '🎵';
      return `
        <button type="button" class="track-card" data-idx="${i}">
          <div class="track-art">${artHtml}</div>
          <div class="track-meta">
            <strong>${escapeHtml(t.title)}</strong>
            <span>${escapeHtml(t.artist)}</span>
          </div>
        </button>`;
    })
    .join('');

  container.querySelectorAll('.track-card').forEach((card) => {
    const img = card.querySelector('img');
    if (img) {
      img.onerror = () => {
        img.parentElement.textContent = '🎵';
      };
    }
    card.addEventListener('click', () => {
      state.playlist = tracks;
      playAtIndex(Number(card.dataset.idx));
    });
  });
}

async function playAtIndex(index) {
  const track = state.playlist[index];
  if (!track) return;
  state.currentIndex = index;
  dom.trackName.textContent = track.title;
  dom.trackArtist.textContent = track.artist;
  setArtwork(dom.playerArt, track.artwork, track.title);

  try {
    await engine.playTrackUrl(track.preview);
    updateActiveControls();
    if (track.source === 'itunes') {
      loadRelated(track.artist, track.genre);
    }
  } catch (err) {
    showToast(`No se pudo reproducir: ${err.message}`, 'error');
  }
}

async function runSearch(query) {
  const clean = query.trim();
  if (!clean) return;
  dom.searchBtn.disabled = true;
  dom.searchBtn.textContent = 'Buscando...';
  dom.resultsTab.innerHTML = '<div class="empty-state">Buscando en iTunes...</div>';
  switchTab('results');
  try {
    const tracks = await searchTracks(clean, 24);
    dom.resultsCount.textContent = String(tracks.length);
    renderTracks(tracks, dom.resultsTab, 'No se encontraron resultados con preview de audio.');
    if (tracks.length) showToast(`${tracks.length} canciones encontradas`, 'success');
  } catch {
    dom.resultsTab.innerHTML = '<div class="empty-state">Error conectando con iTunes. Usa Demo Synth o audio local.</div>';
    showToast('Error al buscar en iTunes', 'error');
  } finally {
    dom.searchBtn.disabled = false;
    dom.searchBtn.textContent = 'Buscar';
  }
}

async function loadRelated(artist, genre) {
  try {
    const tracks = await fetchRelatedTracks(artist, genre, 16);
    dom.relatedCount.textContent = String(tracks.length);
    renderTracks(tracks, dom.relatedTab, 'Sin recomendaciones relacionadas.');
  } catch {
    dom.relatedCount.textContent = '0';
  }
}

function addLocalFiles(fileList) {
  const audioFiles = Array.from(fileList || []).filter((f) => f.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac)$/i.test(f.name));
  if (!audioFiles.length) {
    showToast('Selecciona archivos de audio válidos (MP3, WAV, OGG, M4A)', 'error');
    return;
  }
  const added = audioFiles.map((file, idx) => ({
    id: `local-${Date.now()}-${idx}-${file.name}`,
    title: file.name.replace(/\.[^.]+$/, ''),
    artist: 'Archivo local',
    preview: URL.createObjectURL(file),
    artwork: '',
    genre: '',
    source: 'local',
  }));
  state.localTracks = [...added, ...state.localTracks];
  dom.localCount.textContent = String(state.localTracks.length);
  renderTracks(state.localTracks, dom.localTab, 'Arrastra archivos MP3/WAV/OGG aquí.');
  switchTab('local');
  state.playlist = state.localTracks;
  playAtIndex(0);
  showToast(`${added.length} archivo(s) local(es) añadido(s)`, 'success');
}

function cycleMode() {
  const idx = VISUALIZER_MODES.indexOf(state.mode);
  state.mode = VISUALIZER_MODES[(idx + 1) % VISUALIZER_MODES.length];
  saveSetting('mode', state.mode);
  updateActiveControls();
  showToast(`Modo: ${state.mode}`);
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    dom.stage.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
}

async function handleTogglePlay() {
  if (engine.sourceMode === 'synth') {
    engine.stopSynth();
    updateActiveControls();
    return;
  }
  if (engine.sourceMode === 'mic') {
    engine.stopMic();
    updateActiveControls();
    return;
  }
  if (engine.isActive()) {
    engine.pauseElement();
  } else if (dom.audio.src) {
    await engine.playElement().catch(() => {});
  } else {
    engine.startSynth();
    dom.trackName.textContent = 'Demo Synth (120 BPM)';
    dom.trackArtist.textContent = 'Generado con Web Audio API (offline)';
    setArtwork(dom.playerArt, '', '');
  }
  updateActiveControls();
}

function updateProgressUi() {
  if (!Number.isFinite(dom.audio.duration) || dom.audio.duration <= 0) {
    dom.progressFill.style.width = '0%';
    dom.currentTime.textContent = '0:00';
    dom.totalTime.textContent = '0:00';
    return;
  }
  const pct = (dom.audio.currentTime / dom.audio.duration) * 100;
  dom.progressFill.style.width = `${pct}%`;
  dom.currentTime.textContent = formatTime(dom.audio.currentTime);
  dom.totalTime.textContent = formatTime(dom.audio.duration);
}

function applySeekFromClientX(clientX) {
  const rect = dom.progressBar.getBoundingClientRect();
  const nextTime = computeSeekTime(clientX, rect.left, rect.width, dom.audio.duration);
  if (nextTime !== null) {
    dom.audio.currentTime = nextTime;
    updateProgressUi();
  }
}

function animate(now) {
  requestAnimationFrame(animate);

  state.fpsSamples += 1;
  if (now - state.fpsAccumAt >= 500) {
    const fps = Math.round((state.fpsSamples * 1000) / (now - state.fpsAccumAt));
    dom.fpsReadout.textContent = `${fps} FPS`;
    state.fpsSamples = 0;
    state.fpsAccumAt = now;
  }

  if (!engine.isActive()) {
    renderer.drawIdle(now, state.palette);
    dom.dbReadout.textContent = '-60 dB';
    dom.hzReadout.textContent = '0 Hz';
    dom.bassBar.style.width = '0%';
    dom.midBar.style.width = '0%';
    dom.trebleBar.style.width = '0%';
    return;
  }

  const freqData = engine.getFrequencyData();
  const timeData = engine.getTimeDomainData();
  const metrics = computeFrequencyMetrics(freqData, engine.getSampleRate(), engine.fftSize);

  renderer.renderFrame({
    mode: state.mode,
    palette: state.palette,
    freqData,
    timeData,
    bass: metrics.bass,
  });

  dom.dbReadout.textContent = `${metrics.peakDb} dB`;
  dom.hzReadout.textContent = `${metrics.dominantHz} Hz`;
  dom.bassBar.style.width = `${metrics.bass}%`;
  dom.midBar.style.width = `${metrics.mid}%`;
  dom.trebleBar.style.width = `${metrics.treble}%`;
}

function bindEvents() {
  window.addEventListener('resize', () => renderer.resize());
  document.addEventListener('fullscreenchange', () => renderer.resize());

  dom.canvas.addEventListener('click', cycleMode);
  dom.modeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.mode = btn.dataset.mode;
      saveSetting('mode', state.mode);
      updateActiveControls();
    });
  });

  dom.paletteButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.palette = btn.dataset.palette;
      saveSetting('palette', state.palette);
      updateActiveControls();
    });
  });

  dom.fftSelect.addEventListener('change', (e) => {
    state.fftSize = Number(e.target.value);
    engine.setFftSize(state.fftSize);
    saveSetting('fftSize', state.fftSize);
    showToast(`FFT: ${state.fftSize} puntos`);
  });

  dom.synthBtn.addEventListener('click', () => {
    if (engine.sourceMode === 'synth') {
      engine.stopSynth();
    } else {
      engine.startSynth();
      dom.trackName.textContent = 'Demo Synth (120 BPM)';
      dom.trackArtist.textContent = 'Generado con Web Audio API (offline)';
      setArtwork(dom.playerArt, '', '');
      showToast('Demo Synth activado', 'success');
    }
    updateActiveControls();
  });

  dom.micBtn.addEventListener('click', async () => {
    if (engine.sourceMode === 'mic') {
      engine.stopMic();
      updateActiveControls();
      return;
    }
    try {
      await engine.startMic();
      dom.trackName.textContent = 'Micrófono en vivo';
      dom.trackArtist.textContent = 'Entrada directa (sin retorno para evitar acople)';
      setArtwork(dom.playerArt, '', '');
      showToast('Micrófono activo', 'success');
    } catch (err) {
      showToast(`Micrófono denegado: ${err.message}`, 'error');
    }
    updateActiveControls();
  });

  dom.localFileInput.addEventListener('change', (e) => {
    addLocalFiles(e.target.files);
    e.target.value = '';
  });

  // Drag & drop anywhere on visualizer stage
  ['dragenter', 'dragover'].forEach((evt) => {
    dom.stage.addEventListener(evt, (e) => {
      e.preventDefault();
      dom.dropOverlay.classList.add('visible');
    });
  });
  ['dragleave', 'drop'].forEach((evt) => {
    dom.stage.addEventListener(evt, (e) => {
      e.preventDefault();
      dom.dropOverlay.classList.remove('visible');
    });
  });
  dom.stage.addEventListener('drop', (e) => addLocalFiles(e.dataTransfer?.files));

  dom.fullscreenBtn.addEventListener('click', toggleFullscreen);
  dom.playPauseBtn.addEventListener('click', handleTogglePlay);
  dom.prevBtn.addEventListener('click', () => {
    if (state.currentIndex > 0) playAtIndex(state.currentIndex - 1);
  });
  dom.nextBtn.addEventListener('click', () => {
    if (state.currentIndex < state.playlist.length - 1) playAtIndex(state.currentIndex + 1);
  });

  dom.muteBtn.addEventListener('click', () => {
    state.muted = !state.muted;
    engine.setMuted(state.muted);
    updateActiveControls();
  });

  dom.volumeSlider.value = String(state.volume);
  dom.volumeValue.textContent = `${state.volume}%`;
  dom.volumeSlider.addEventListener('input', (e) => {
    state.volume = Number(e.target.value);
    state.muted = state.volume === 0;
    dom.volumeValue.textContent = `${state.volume}%`;
    engine.setVolume(state.volume / 100);
    engine.setMuted(state.muted);
    saveSetting('volume', state.volume);
    updateActiveControls();
  });

  dom.speedSelect.addEventListener('change', (e) => engine.setPlaybackRate(e.target.value));

  dom.audio.addEventListener('timeupdate', updateProgressUi);
  dom.audio.addEventListener('loadedmetadata', updateProgressUi);
  dom.audio.addEventListener('ended', () => {
    if (state.currentIndex < state.playlist.length - 1) playAtIndex(state.currentIndex + 1);
    else updateActiveControls();
  });

  dom.progressBar.addEventListener('pointerdown', (e) => {
    state.seeking = true;
    applySeekFromClientX(e.clientX);
  });
  window.addEventListener('pointermove', (e) => {
    if (state.seeking) applySeekFromClientX(e.clientX);
  });
  window.addEventListener('pointerup', () => {
    state.seeking = false;
  });

  dom.searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    runSearch(dom.searchInput.value);
  });

  dom.chips.forEach((chip) => {
    chip.addEventListener('click', () => {
      dom.searchInput.value = chip.dataset.query;
      runSearch(chip.dataset.query);
    });
  });

  dom.tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  document.addEventListener('keydown', (e) => {
    const tag = e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    switch (e.code) {
      case 'Space':
        e.preventDefault();
        handleTogglePlay();
        break;
      case 'ArrowLeft':
        e.preventDefault();
        if (e.shiftKey) {
          dom.audio.currentTime = 0;
          updateProgressUi();
        } else if (state.currentIndex > 0) {
          playAtIndex(state.currentIndex - 1);
        }
        break;
      case 'ArrowRight':
        e.preventDefault();
        if (state.currentIndex < state.playlist.length - 1) playAtIndex(state.currentIndex + 1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        state.volume = Math.min(100, state.volume + 5);
        dom.volumeSlider.value = String(state.volume);
        dom.volumeSlider.dispatchEvent(new Event('input'));
        break;
      case 'ArrowDown':
        e.preventDefault();
        state.volume = Math.max(0, state.volume - 5);
        dom.volumeSlider.value = String(state.volume);
        dom.volumeSlider.dispatchEvent(new Event('input'));
        break;
      case 'KeyM':
        e.preventDefault();
        dom.muteBtn.click();
        break;
      case 'KeyV':
        e.preventDefault();
        cycleMode();
        break;
      case 'KeyF':
        e.preventDefault();
        toggleFullscreen();
        break;
      default:
        break;
    }
  });
}

// Guard invalid stored values
if (!VISUALIZER_MODES.includes(state.mode)) state.mode = 'bars';
if (!PALETTES.includes(state.palette)) state.palette = 'cyberpunk';

renderTracks([], dom.resultsTab, 'Busca un artista o pulsa una sugerencia rápida.');
renderTracks([], dom.relatedTab, 'Reproduce una pista de iTunes para ver canciones relacionadas.');
renderTracks([], dom.localTab, 'Arrastra archivos MP3/WAV/OGG al visualizador o pulsa "Audio local".');
updateActiveControls();
bindEvents();
requestAnimationFrame(animate);
