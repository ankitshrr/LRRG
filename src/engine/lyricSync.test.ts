import test from 'node:test';
import assert from 'node:assert/strict';
import {
  alignLinesToVocalEnergy,
  alignLinesToWhisperWords,
  extractSpokenWords,
} from './lyricSync.ts';
import { convertTimedSegmentsToPython } from './lyricConverter.ts';
import type { CodeLine } from './videoMath.ts';

test('extractSpokenWords strips Python syntax and preserves lyric words', () => {
  assert.deepEqual(extractSpokenWords('def come_home(you):'), ['come', 'home', 'you']);
  assert.deepEqual(extractSpokenWords('    rain = "on my window"'), [
    'rain',
    'on',
    'my',
    'window',
  ]);
  assert.deepEqual(extractSpokenWords('    if missing(you):'), ['if', 'missing', 'you']);
  assert.deepEqual(extractSpokenWords('    return "come home"'), ['come', 'home']);
});

test('alignLinesToWhisperWords aligns poetic Python lines to exact vocal timestamps', () => {
  const lines: CodeLine[] = [
    { id: '1', code: 'def come_home(you):', start: 0, end: 1 },
    { id: '2', code: '    rain = "on my window"', start: 1, end: 2 },
    { id: 'gap', code: '', start: 2, end: 2 },
    { id: '3', code: '    if missing(you):', start: 3, end: 4 },
    { id: '4', code: '    return "come home"', start: 4, end: 5 },
  ];

  // Whisper words with realistic intro silence (0..1.4s) and extra sung filler words
  const words = [
    { word: 'Come', start: 1.4, end: 1.7 },
    { word: 'home', start: 1.75, end: 2.1 },
    { word: 'to', start: 2.15, end: 2.3 },
    { word: 'me', start: 2.35, end: 2.6 },
    { word: 'Rain', start: 3.1, end: 3.5 },
    { word: 'is', start: 3.55, end: 3.7 },
    { word: 'falling', start: 3.75, end: 4.1 },
    { word: 'on', start: 4.15, end: 4.3 },
    { word: 'my', start: 4.35, end: 4.5 },
    { word: 'window', start: 4.55, end: 5.1 },
    { word: 'If', start: 8.1, end: 8.3 },
    { word: 'Im', start: 8.35, end: 8.6 },
    { word: 'missing', start: 8.65, end: 9.1 },
    { word: 'you', start: 9.15, end: 9.5 },
    { word: 'Come', start: 12.2, end: 12.6 },
    { word: 'home', start: 12.65, end: 13.3 },
  ];

  const synced = alignLinesToWhisperWords(lines, words, [], 16);

  assert.ok(Math.abs(synced[0].start - 1.4) <= 0.1, `line 1 start=${synced[0].start}`);
  assert.ok(Math.abs(synced[1].start - 3.1) <= 0.1, `line 2 start=${synced[1].start}`);
  assert.ok(Math.abs(synced[3].start - 8.1) <= 0.1, `line 3 start=${synced[3].start}`);
  assert.ok(Math.abs(synced[4].start - 12.2) <= 0.1, `line 4 start=${synced[4].start}`);

  // Blank pause line placed right before line 3
  assert.ok(synced[2].start >= synced[1].end && synced[2].start <= synced[3].start);

  // Monotonic ordering preserved
  for (let i = 1; i < synced.length; i++) {
    assert.ok(synced[i].start >= synced[i - 1].start);
  }
});

test('alignLinesToVocalEnergy shifts lines into active vocal window when intro is silent', () => {
  const lines: CodeLine[] = [
    { id: '1', code: 'def intro(night):', start: 0, end: 5 },
    { id: '2', code: '    stay("with me")', start: 5, end: 10 },
  ];
  // 10s clip: first 3s silent, vocals from 3.0s to 8.0s, last 2s silent
  const vocalCurve = new Array(100).fill(0.05);
  for (let i = 30; i < 80; i++) vocalCurve[i] = 0.85;

  const synced = alignLinesToVocalEnergy(lines, vocalCurve, 10);
  assert.ok(synced[0].start >= 2.9 && synced[0].start <= 3.2, `start=${synced[0].start}`);
  assert.ok(synced[1].end <= 8.1, `end=${synced[1].end}`);
});

test('alignLinesToWhisperWords picks densest cluster and ignores stray early stopword', () => {
  const lines: CodeLine[] = [
    { id: '1', code: '    if missing(you):', start: 0, end: 2 },
  ];
  const words = [
    { word: 'you', start: 0.4, end: 0.6 },
    { word: 'if', start: 8.0, end: 8.2 },
    { word: 'missing', start: 8.3, end: 8.8 },
    { word: 'you', start: 8.85, end: 9.2 },
  ];
  const synced = alignLinesToWhisperWords(lines, words, [], 16);
  assert.ok(synced[0].start >= 7.9 && synced[0].start <= 8.2, `start=${synced[0].start}`);
});

test('convertTimedSegmentsToPython splits long Whisper segment using word timestamps', () => {
  const words = [
    { word: 'Come', start: 1.0, end: 1.3 },
    { word: 'home', start: 1.35, end: 1.7 },
    { word: 'to', start: 1.75, end: 1.9 },
    { word: 'me', start: 1.95, end: 2.2 },
    { word: 'Rain', start: 3.1, end: 3.4 },
    { word: 'on', start: 3.45, end: 3.6 },
    { word: 'my', start: 3.65, end: 3.8 },
    { word: 'window', start: 3.85, end: 4.4 },
  ];
  const out = convertTimedSegmentsToPython(
    [{ text: 'Come home to me Rain on my window', start: 1.0, end: 4.4 }],
    16,
    8,
    words,
  );
  assert.equal(out.lines.length, 2);
  assert.equal(out.lines[0].start, 1.0);
  assert.equal(out.lines[1].start, 3.1);
});
