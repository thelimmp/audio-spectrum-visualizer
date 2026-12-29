import { clamp, VALID_FFT_SIZES } from './dsp.js';

export class AudioEngine {
  constructor(audioElement) {
    this.audioEl = audioElement;
    this.ctx = null;
    this.analyser = null;
    this.masterGain = null;
    this.elementSource = null;
    this.micStream = null;
    this.micSource = null;
    this.synthTimer = null;
    this.synthStep = 0;

    this.freqData = new Uint8Array(256);
    this.timeData = new Uint8Array(256);

    this.fftSize = 512;
    this.volume = 0.7;
    this.muted = false;
    this.fadeToken = 0;
    this.sourceMode = 'idle'; // 'idle' | 'element' | 'mic' | 'synth'
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = this.fftSize;
      this.analyser.smoothingTimeConstant = 0.8;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;

      // Output branch: masterGain -> analyser -> destination
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      this.elementSource = this.ctx.createMediaElementSource(this.audioEl);
      this.elementSource.connect(this.masterGain);

      this.allocateBuffers();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  allocateBuffers() {
    const bins = this.analyser ? this.analyser.frequencyBinCount : this.fftSize / 2;
    this.freqData = new Uint8Array(bins);
    this.timeData = new Uint8Array(bins);
  }

  setFftSize(size) {
    const next = VALID_FFT_SIZES.includes(Number(size)) ? Number(size) : 512;
    this.fftSize = next;
    if (this.analyser) {
      this.analyser.fftSize = next;
      this.allocateBuffers();
    }
  }

  setVolume(value) {
    this.volume = clamp(value, 0, 1);
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
    if (!this.ctx) {
      this.audioEl.volume = this.muted ? 0 : this.volume;
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    } else {
      this.audioEl.volume = this.muted ? 0 : this.volume;
    }
  }

  setPlaybackRate(rate) {
    this.audioEl.playbackRate = clamp(Number(rate) || 1, 0.5, 2);
  }

  getSampleRate() {
    return this.ctx?.sampleRate || 44100;
  }

  async playTrackUrl(url) {
    this.stopMic();
    this.stopSynth();
    this.ensureContext();
    this.sourceMode = 'element';

    const token = ++this.fadeToken;
    const targetGain = this.muted ? 0 : this.volume;
    const now = this.ctx.currentTime;

    if (!this.audioEl.paused && this.audioEl.src) {
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(0, now + 0.14);
      await new Promise((resolve) => setTimeout(resolve, 150));
      if (token !== this.fadeToken) return false;
    }

    this.audioEl.src = url;
    this.audioEl.volume = 1; // Volume controlled by masterGain
    this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.masterGain.gain.setValueAtTime(0, this.ctx.currentTime);

    await this.audioEl.play();
    if (token !== this.fadeToken) return false;

    this.masterGain.gain.linearRampToValueAtTime(targetGain, this.ctx.currentTime + 0.18);
    return true;
  }

  async playElement() {
    this.stopMic();
    this.stopSynth();
    this.ensureContext();
    if (!this.audioEl.src) return false;
    this.sourceMode = 'element';
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
    await this.audioEl.play();
    return true;
  }

  pauseElement() {
    this.fadeToken += 1;
    this.audioEl.pause();
    if (this.sourceMode === 'element') {
      this.sourceMode = 'idle';
    }
  }

  async startMic() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Tu navegador no soporta acceso al micrófono');
    }
    this.pauseElement();
    this.stopSynth();
    this.ensureContext();

    // Ensure speakers don't emit mic audio (prevents acoustic feedback)
    this.analyser.disconnect();
    this.micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.micSource = this.ctx.createMediaStreamSource(this.micStream);
    this.micSource.connect(this.analyser);
    this.sourceMode = 'mic';
  }

  stopMic() {
    if (this.micSource) {
      this.micSource.disconnect();
      this.micSource = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((track) => track.stop());
      this.micStream = null;
    }
    if (this.analyser && this.ctx && this.sourceMode === 'mic') {
      this.analyser.connect(this.ctx.destination);
      this.sourceMode = 'idle';
    }
  }

  startSynth() {
    this.pauseElement();
    this.stopMic();
    this.ensureContext();
    this.analyser.connect(this.ctx.destination);
    this.sourceMode = 'synth';
    this.synthStep = 0;

    // 120 BPM synthwave loop (16th notes = 125 ms)
    const bassNotes = [55, 55, 65.41, 55, 49, 49, 61.74, 49]; // A1, C2, G1, B1
    const arpNotes = [220, 261.63, 329.63, 392, 329.63, 261.63, 440, 392];

    const triggerStep = () => {
      if (this.sourceMode !== 'synth' || !this.ctx) return;
      const now = this.ctx.currentTime;
      const step = this.synthStep;

      // Kick every 4 steps
      if (step % 4 === 0) {
        const kick = this.ctx.createOscillator();
        const kGain = this.ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(145, now);
        kick.frequency.exponentialRampToValueAtTime(42, now + 0.14);
        kGain.gain.setValueAtTime(0.65, now);
        kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        kick.connect(kGain);
        kGain.connect(this.masterGain);
        kick.start(now);
        kick.stop(now + 0.24);
      }

      // Bassline every 2 steps
      if (step % 2 === 0) {
        const bFreq = bassNotes[Math.floor(step / 2) % bassNotes.length];
        const bass = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const bGain = this.ctx.createGain();
        bass.type = 'sawtooth';
        bass.frequency.setValueAtTime(bFreq, now);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(460, now);
        filter.frequency.exponentialRampToValueAtTime(120, now + 0.18);
        bGain.gain.setValueAtTime(0.24, now);
        bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        bass.connect(filter);
        filter.connect(bGain);
        bGain.connect(this.masterGain);
        bass.start(now);
        bass.stop(now + 0.22);
      }

      // Arpeggio shimmer
      const aFreq = arpNotes[step % arpNotes.length] * (step % 16 >= 8 ? 1.5 : 1);
      const osc = this.ctx.createOscillator();
      const aGain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(aFreq, now);
      aGain.gain.setValueAtTime(0.11, now);
      aGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(aGain);
      aGain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.13);

      this.synthStep += 1;
    };

    triggerStep();
    this.synthTimer = setInterval(triggerStep, 125);
  }

  stopSynth() {
    if (this.synthTimer) {
      clearInterval(this.synthTimer);
      this.synthTimer = null;
    }
    if (this.sourceMode === 'synth') {
      this.sourceMode = 'idle';
    }
  }

  stopAll() {
    this.stopMic();
    this.stopSynth();
    this.pauseElement();
  }

  isActive() {
    if (this.sourceMode === 'mic' || this.sourceMode === 'synth') return true;
    return this.sourceMode === 'element' && !this.audioEl.paused;
  }

  getFrequencyData() {
    if (this.analyser) {
      this.analyser.getByteFrequencyData(this.freqData);
    } else {
      this.freqData.fill(0);
    }
    return this.freqData;
  }

  getTimeDomainData() {
    if (this.analyser) {
      this.analyser.getByteTimeDomainData(this.timeData);
    } else {
      this.timeData.fill(128);
    }
    return this.timeData;
  }
}
