import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  PALETTES,
  VISUALIZER_MODES,
  clamp,
  computeFrequencyMetrics,
  computeSeekTime,
  dedupeTracks,
  formatTime,
  getPaletteColor,
  upgradeArtworkUrl,
} from '../src/dsp.js';

describe('DSP utilities', () => {
  test('clamp restricts numbers and handles non-finite values', () => {
    assert.equal(clamp(5, 0, 10), 5);
    assert.equal(clamp(-3, 0, 10), 0);
    assert.equal(clamp(20, 0, 10), 10);
    assert.equal(clamp(Number.NaN, 0, 10), 0);
  });

  test('formatTime formats valid durations and guards invalid values', () => {
    assert.equal(formatTime(0), '0:00');
    assert.equal(formatTime(9), '0:09');
    assert.equal(formatTime(75.8), '1:15');
    assert.equal(formatTime(-5), '0:00');
    assert.equal(formatTime(Number.NaN), '0:00');
    assert.equal(formatTime(Number.POSITIVE_INFINITY), '0:00');
  });

  test('computeSeekTime calculates clamped seek positions safely', () => {
    assert.equal(computeSeekTime(150, 100, 100, 30), 15);
    assert.equal(computeSeekTime(50, 100, 100, 30), 0);
    assert.equal(computeSeekTime(260, 100, 100, 30), 30);
    assert.equal(computeSeekTime(150, 100, 100, Number.NaN), null);
    assert.equal(computeSeekTime(150, 100, 100, 0), null);
    assert.equal(computeSeekTime(150, 100, 0, 30), null);
  });

  test('computeFrequencyMetrics returns silence floor on all-zero bins', () => {
    const bins = new Uint8Array(256);
    const m = computeFrequencyMetrics(bins, 44100, 512);
    assert.equal(m.bass, 0);
    assert.equal(m.mid, 0);
    assert.equal(m.treble, 0);
    assert.equal(m.peakDb, -60);
    assert.equal(m.dominantHz, 0);
  });

  test('computeFrequencyMetrics detects bass-heavy signal accurately', () => {
    const bins = new Uint8Array(256);
    bins[1] = 255; // ~86 Hz
    bins[2] = 220; // ~172 Hz
    const m = computeFrequencyMetrics(bins, 44100, 512);
    assert.ok(m.bass > 60);
    assert.equal(m.treble, 0);
    assert.equal(m.peakDb, 0);
    assert.equal(m.dominantHz, 86);
  });

  test('computeFrequencyMetrics detects treble-heavy signal accurately', () => {
    const bins = new Uint8Array(256);
    bins[50] = 200; // ~4307 Hz
    bins[60] = 180; // ~5168 Hz
    const m = computeFrequencyMetrics(bins, 44100, 512);
    assert.ok(m.treble > m.bass);
    assert.equal(m.bass, 0);
    assert.equal(m.dominantHz, 4307);
  });

  test('getPaletteColor returns valid hsl strings for all palettes and edge ratios', () => {
    assert.equal(VISUALIZER_MODES.length, 4);
    for (const p of PALETTES) {
      assert.match(getPaletteColor(p, -0.5, 0.5), /^hsl\(\d+, \d+%, \d+%\)$/);
      assert.match(getPaletteColor(p, 0.5, 0.8), /^hsl\(\d+, \d+%, \d+%\)$/);
      assert.match(getPaletteColor(p, 1.5, 1.2), /^hsl\(\d+, \d+%, \d+%\)$/);
    }
  });

  test('dedupeTracks preserves order and drops duplicate IDs', () => {
    const out = dedupeTracks([
      { id: 'a', title: '1' },
      { id: 'b', title: '2' },
      { id: 'a', title: 'dup' },
    ]);
    assert.equal(out.length, 2);
    assert.equal(out[0].title, '1');
    assert.equal(out[1].id, 'b');
  });

  test('upgradeArtworkUrl upgrades 100x100bb artwork to 300x300bb', () => {
    assert.equal(
      upgradeArtworkUrl('https://is1.mzstatic.com/image/thumb/100x100bb.jpg'),
      'https://is1.mzstatic.com/image/thumb/300x300bb.jpg'
    );
    assert.equal(upgradeArtworkUrl(''), '');
  });
});

describe('Static project integrity', () => {
  test('index.html loads ./src/main.js as ES module', () => {
    const html = fs.readFileSync(path.resolve('index.html'), 'utf8');
    assert.match(html, /type="module"\s+src="\.\/src\/main\.js"/);
  });

  test('No source module shadows global window.Audio', () => {
    const srcDir = path.resolve('src');
    for (const file of fs.readdirSync(srcDir)) {
      if (!file.endsWith('.js')) continue;
      const content = fs.readFileSync(path.join(srcDir, file), 'utf8');
      assert.doesNotMatch(content, /\b(const|let|var)\s+Audio\s*=/);
    }
  });
});
