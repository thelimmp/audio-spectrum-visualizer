import { getPaletteColor } from './dsp.js';

export class CanvasRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 0;
    this.height = 0;
    this.peakCaps = new Float32Array(0);
    this.resize();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(1, Math.floor(rect.width));
    this.height = Math.max(1, Math.floor(rect.height));
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  clear(bass = 0, palette = 'cyberpunk') {
    const { ctx, width, height } = this;
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, width, height);

    // Subtle radial ambient glow reacting to bass energy (fast, zero per-bar shadowBlur)
    if (bass > 5) {
      const grad = ctx.createRadialGradient(
        width / 2,
        height / 2,
        12,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.55
      );
      const glowColor = getPaletteColor(palette, 0.35, 0.55);
      grad.addColorStop(0, glowColor.replace('hsl(', 'hsla(').replace(')', `, ${(bass / 100) * 0.22})`));
      grad.addColorStop(1, 'rgba(7, 11, 20, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }
  }

  drawIdle(timestamp, palette = 'cyberpunk') {
    this.clear(18, palette);
    const { ctx, width, height } = this;
    const midY = height / 2;
    const t = timestamp * 0.0018;

    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let x = 0; x <= width; x += 6) {
      const r = x / width;
      const env = Math.sin(r * Math.PI);
      const y = midY + Math.sin(r * 10 + t) * 20 * env + Math.sin(r * 22 - t * 1.4) * 8 * env;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    const grad = ctx.createLinearGradient(0, 0, width, 0);
    grad.addColorStop(0, getPaletteColor(palette, 0.0, 0.6));
    grad.addColorStop(0.5, getPaletteColor(palette, 0.5, 0.75));
    grad.addColorStop(1, getPaletteColor(palette, 1.0, 0.6));
    ctx.strokeStyle = grad;
    ctx.stroke();

    ctx.fillStyle = 'rgba(148, 163, 184, 0.8)';
    ctx.font = '600 14px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Pulsa "Demo Synth", activa el micrófono, busca música o arrastra un MP3', width / 2, midY + 62);
  }

  drawBars(freqData, palette, bass) {
    this.clear(bass, palette);
    const { ctx, width, height } = this;
    const count = Math.min(freqData.length, 96);
    if (this.peakCaps.length !== count) {
      this.peakCaps = new Float32Array(count);
    }

    const gap = Math.max(2, width * 0.003);
    const barW = Math.max(2, (width - gap * (count - 1)) / count);

    for (let i = 0; i < count; i += 1) {
      // Slightly compress bin sampling to emphasize audible spectrum
      const srcIdx = Math.floor((i / count) * freqData.length * 0.82);
      const val = freqData[srcIdx] / 255;
      const barH = Math.max(2, val * height * 0.86);
      const x = i * (barW + gap);
      const y = height - barH;
      const ratio = i / Math.max(1, count - 1);

      const grad = ctx.createLinearGradient(0, y, 0, height);
      grad.addColorStop(0, getPaletteColor(palette, ratio, 0.95));
      grad.addColorStop(1, getPaletteColor(palette, ratio, 0.25));
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, barW, barH);

      // Peak-hold cap with smooth gravity decay
      if (barH >= this.peakCaps[i]) {
        this.peakCaps[i] = barH;
      } else {
        this.peakCaps[i] = Math.max(2, this.peakCaps[i] - Math.max(1.2, height * 0.006));
      }
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(x, height - this.peakCaps[i] - 3, barW, 3);
    }
  }

  drawMirror(freqData, palette, bass) {
    this.clear(bass, palette);
    const { ctx, width, height } = this;
    const count = Math.min(freqData.length, 88);
    const midY = height / 2;
    const gap = 2;
    const barW = Math.max(2, (width - gap * (count - 1)) / count);

    ctx.fillStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.fillRect(0, midY - 0.5, width, 1);

    for (let i = 0; i < count; i += 1) {
      const srcIdx = Math.floor((i / count) * freqData.length * 0.8);
      const val = freqData[srcIdx] / 255;
      const halfH = Math.max(2, val * height * 0.44);
      const x = i * (barW + gap);
      const ratio = i / Math.max(1, count - 1);

      ctx.fillStyle = getPaletteColor(palette, ratio, 0.9);
      ctx.fillRect(x, midY - halfH, barW, halfH);
      ctx.fillStyle = getPaletteColor(palette, ratio, 0.35);
      ctx.fillRect(x, midY + 1, barW, halfH * 0.85);
    }
  }

  drawWave(timeData, palette, bass) {
    this.clear(bass, palette);
    const { ctx, width, height } = this;
    const midY = height / 2;
    const grad = ctx.createLinearGradient(0, 0, width, 0);
    grad.addColorStop(0, getPaletteColor(palette, 0.0, 0.9));
    grad.addColorStop(0.5, getPaletteColor(palette, 0.5, 0.95));
    grad.addColorStop(1, getPaletteColor(palette, 1.0, 0.9));

    const sliceW = width / Math.max(1, timeData.length - 1);
    ctx.beginPath();
    for (let i = 0; i < timeData.length; i += 1) {
      const v = (timeData[i] - 128) / 128;
      const y = midY + v * height * 0.42;
      const x = i * sliceW;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = grad;
    ctx.stroke();

    // Subtle soft echo line
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  drawCircle(freqData, palette, bass) {
    this.clear(bass, palette);
    const { ctx, width, height } = this;
    const cx = width / 2;
    const cy = height / 2;
    const baseRadius = Math.min(cx, cy) * 0.42 + (bass / 100) * 14;
    const count = Math.min(freqData.length, 128);
    const maxSpike = Math.min(cx, cy) * 0.48;

    // Inner bass ring
    ctx.beginPath();
    ctx.arc(cx, cy, baseRadius - 6, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = getPaletteColor(palette, 0.5, 0.55);
    ctx.stroke();

    ctx.lineWidth = Math.max(2, (2 * Math.PI * baseRadius) / count - 2);
    for (let i = 0; i < count; i += 1) {
      const srcIdx = Math.floor((i / count) * freqData.length * 0.8);
      const val = freqData[srcIdx] / 255;
      const spike = Math.max(3, val * maxSpike);
      const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
      const x1 = cx + Math.cos(angle) * baseRadius;
      const y1 = cy + Math.sin(angle) * baseRadius;
      const x2 = cx + Math.cos(angle) * (baseRadius + spike);
      const y2 = cy + Math.sin(angle) * (baseRadius + spike);

      ctx.strokeStyle = getPaletteColor(palette, i / count, 0.85);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  }

  renderFrame({ mode, palette, freqData, timeData, bass }) {
    switch (mode) {
      case 'wave':
        this.drawWave(timeData, palette, bass);
        break;
      case 'circle':
        this.drawCircle(freqData, palette, bass);
        break;
      case 'mirror':
        this.drawMirror(freqData, palette, bass);
        break;
      case 'bars':
      default:
        this.drawBars(freqData, palette, bass);
        break;
    }
  }
}
