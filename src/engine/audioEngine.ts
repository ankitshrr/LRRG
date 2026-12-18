/**
 * Audio synthesis, waveform extraction, and < 150 Hz bass drop detection.
 */

export interface AudioAnalysis {
  peaks: number[];
  bassCurve: number[];
  vocalCurve: number[];
  detectedDrop: number;
}

/**
 * Synthesizes a 16-second stereo lo-fi demo track with:
 * - 0.0s to 8.0s: Warm electric piano chords & soft atmosphere (quiet intro)
 * - 8.0s to 16.0s: Deep sub-bass drop (<120Hz), kick, snare, hats, and rich synth chords
 */
export function synthesizeDemoAudio(ctx: AudioContext, duration = 16): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const totalSamples = Math.floor(duration * sampleRate);
  const buffer = ctx.createBuffer(2, totalSamples, sampleRate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);

  const chords = [
    [174.61, 220.0, 261.63, 329.63], // Fmaj7
    [196.0, 246.94, 293.66, 329.63], // G6
    [164.81, 196.0, 246.94, 293.66], // Em7
    [220.0, 261.63, 329.63, 392.0], // Am7
  ];
  const bassNotes = [87.31, 98.0, 82.41, 110.0]; // F2, G2, E2, A2

  const dropTime = 8.0;
  const beatLen = 0.5; // 120 BPM

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const barIndex = Math.floor(t / 2.0) % chords.length;
    const barLocal = t % 2.0;
    const beatLocal = t % beatLen;
    const beatIndex = Math.floor(t / beatLen);
    const isDrop = t >= dropTime;

    const chord = chords[barIndex];
    const chordEnv = Math.min(1, barLocal / 0.06) * Math.exp(-barLocal * (isDrop ? 0.55 : 0.9));

    let padL = 0;
    let padR = 0;
    for (let c = 0; c < chord.length; c++) {
      const freq = chord[c];
      const detune = (c % 2 === 0 ? 1 : -1) * 0.0025;
      const osc1 = Math.sin(2 * Math.PI * freq * t);
      const osc2 = isDrop ? Math.sin(2 * Math.PI * freq * (1 + detune) * t) * 0.5 : 0;
      const overtone =
        Math.sin(2 * Math.PI * freq * 2 * t) *
        (isDrop ? 0.16 : 0.08) *
        Math.exp(-barLocal * 2.2);
      const pan = 0.5 + (c - 1.5) * 0.16;
      const voice = (osc1 + osc2 + overtone) * chordEnv * 0.11;
      padL += voice * (1 - pan * 0.5);
      padR += voice * (0.5 + pan * 0.5);
    }

    const arpStep = Math.floor((t % 2.0) / 0.25);
    const arpLocal = t % 0.25;
    const arpFreq = chord[arpStep % chord.length] * 2;
    const arpEnv = Math.exp(-arpLocal * 12) * (isDrop ? 0.075 : 0.045);
    const arp = Math.sin(2 * Math.PI * arpFreq * t) * arpEnv;

    const rainNoise = ((Math.sin(i * 12.9898) * 43758.5453) % 1) * 0.008;

    let bass = 0;
    let kick = 0;
    let snare = 0;
    let hat = 0;

    if (isDrop) {
      const bassFreq = bassNotes[barIndex];
      const subEnv =
        Math.min(1, (t - dropTime) / 0.03) *
        Math.min(1, barLocal / 0.03) *
        (0.75 + 0.25 * Math.exp(-beatLocal * 3));
      bass =
        (Math.sin(2 * Math.PI * bassFreq * t) * 0.42 +
          Math.sin(2 * Math.PI * (bassFreq * 0.5) * t) * 0.26) *
        subEnv;

      const kickPattern = beatIndex % 4 === 0 || beatIndex % 4 === 2;
      if (kickPattern && beatLocal < 0.22) {
        const pitchSweep = 135 * Math.exp(-beatLocal * 26) + 46;
        kick =
          Math.sin(2 * Math.PI * pitchSweep * beatLocal) * Math.exp(-beatLocal * 14) * 0.48;
      }

      if ((beatIndex % 4 === 1 || beatIndex % 4 === 3) && beatLocal < 0.18) {
        const pseudoRand = Math.sin(i * 78.233) * 43758.5453;
        const white = (pseudoRand - Math.floor(pseudoRand)) * 2 - 1;
        const body = Math.sin(2 * Math.PI * 185 * beatLocal) * Math.exp(-beatLocal * 22);
        snare = white * Math.exp(-beatLocal * 20) * 0.16 + body * 0.14;
      }

      const eighthLocal = t % 0.25;
      if (eighthLocal < 0.05) {
        const pseudoRand = Math.cos(i * 45.164) * 29432.12;
        const white = (pseudoRand - Math.floor(pseudoRand)) * 2 - 1;
        hat = white * Math.exp(-eighthLocal * 65) * 0.05;
      }
    }

    const masterFade =
      t > duration - 0.5 ? Math.max(0, (duration - t) / 0.5) : Math.min(1, t / 0.04);

    left[i] = Math.tanh((padL + arp + rainNoise + bass + kick + snare + hat) * masterFade);
    right[i] = Math.tanh((padR + arp * 0.9 - rainNoise + bass + kick + snare + hat) * masterFade);
  }

  return buffer;
}

/**
 * Extracts normalized amplitude peaks, < 150 Hz bass energy curve, and
 * 250–3500 Hz vocal-band energy curve for the active clip window
 * [clipOffset, clipOffset + clipDuration], and estimates the bass drop timestamp
 * relative to clip start.
 */
export function analyzeAudioBuffer(
  buffer: AudioBuffer,
  bars = 160,
  clipOffset = 0,
  clipDuration?: number,
): AudioAnalysis {
  const sampleRate = buffer.sampleRate;
  const numChannels = buffer.numberOfChannels;
  const ch0 = buffer.getChannelData(0);
  const ch1 = numChannels > 1 ? buffer.getChannelData(1) : null;

  const startSample = Math.max(
    0,
    Math.min(buffer.length - 1, Math.floor(clipOffset * sampleRate)),
  );
  const requestedLen =
    clipDuration !== undefined
      ? Math.floor(clipDuration * sampleRate)
      : buffer.length - startSample;
  const endSample = Math.max(
    startSample + 1,
    Math.min(buffer.length, startSample + requestedLen),
  );
  const totalSamples = endSample - startSample;

  const readMono = (idx: number) =>
    ch1 ? (ch0[idx] + ch1[idx]) * 0.5 : ch0[idx];

  const blockSize = Math.max(1, Math.floor(totalSamples / bars));
  const peaks: number[] = [];
  let maxPeak = 0.0001;
  for (let b = 0; b < bars; b++) {
    const start = startSample + b * blockSize;
    const end = Math.min(endSample, start + blockSize);
    let peak = 0;
    const step = Math.max(1, Math.floor((end - start) / 64));
    for (let i = start; i < end; i += step) {
      const abs = Math.abs(readMono(i));
      if (abs > peak) peak = abs;
    }
    peaks.push(peak);
    if (peak > maxPeak) maxPeak = peak;
  }
  const normalizedPeaks = peaks.map((p) => p / maxPeak);

  const downsample = Math.max(1, Math.floor(sampleRate / 1600));
  const dsRate = sampleRate / downsample;
  const dt = 1 / dsRate;

  // < 150 Hz 2-pole low-pass for bass energy
  const rcBass = 1 / (2 * Math.PI * 150);
  const alphaBass = dt / (rcBass + dt);

  // 250 Hz – 3500 Hz band approximation for vocal presence
  const rcVocLow = 1 / (2 * Math.PI * 250);
  const alphaVocLow = dt / (rcVocLow + dt);
  const rcVocHigh = 1 / (2 * Math.PI * 3500);
  const alphaVocHigh = dt / (rcVocHigh + dt);

  const chunkSamples = Math.max(1, Math.floor(0.1 * dsRate));
  const bassEnergy: number[] = [];
  const vocalEnergy: number[] = [];
  let lp1 = 0;
  let lp2 = 0;
  let vocLpLow = 0;
  let vocLpHigh = 0;
  let accBass = 0;
  let accVocal = 0;
  let countInChunk = 0;

  for (let i = startSample; i < endSample; i += downsample) {
    const x = readMono(i);
    lp1 += alphaBass * (x - lp1);
    lp2 += alphaBass * (lp1 - lp2);
    accBass += lp2 * lp2;

    vocLpHigh += alphaVocHigh * (x - vocLpHigh);
    vocLpLow += alphaVocLow * (vocLpHigh - vocLpLow);
    const band = vocLpHigh - vocLpLow;
    accVocal += band * band;

    countInChunk++;
    if (countInChunk >= chunkSamples) {
      bassEnergy.push(accBass / countInChunk);
      vocalEnergy.push(accVocal / countInChunk);
      accBass = 0;
      accVocal = 0;
      countInChunk = 0;
    }
  }

  let bestIdx = Math.floor(bassEnergy.length / 2);
  let bestRise = -Infinity;
  const win = 20;
  const meanRange = (a: number, b: number) => {
    const s = Math.max(0, a);
    const e = Math.min(bassEnergy.length, b);
    if (e <= s) return 0;
    let sum = 0;
    for (let k = s; k < e; k++) sum += bassEnergy[k];
    return sum / (e - s);
  };

  if (bassEnergy.length > 20) {
    for (let i = 10; i < bassEnergy.length - 10; i++) {
      const rise = meanRange(i, i + win) - meanRange(i - win, i);
      if (rise > bestRise) {
        bestRise = rise;
        bestIdx = i;
      }
    }
  }

  const maxBass = Math.max(0.00001, ...bassEnergy);
  const bassCurve = bassEnergy.map((v) => Math.sqrt(v / maxBass));
  const maxVocal = Math.max(0.00001, ...vocalEnergy);
  const vocalCurve = vocalEnergy.map((v) => Math.sqrt(v / maxVocal));
  const detectedDrop = Number((bestIdx / 10).toFixed(1));

  return {
    peaks: normalizedPeaks,
    bassCurve,
    vocalCurve,
    detectedDrop,
  };
}

/**
 * Finds a good starting offset (in 0.5s steps) when a song is longer than clipDuration:
 * keeps 0s if vocals are already active in the first clip window, otherwise jumps
 * ~1.5s before the first strong vocal onset so intro-heavy tracks still detect lyrics.
 */
export function findBestVocalClipStart(buffer: AudioBuffer, clipDuration: number): number {
  const maxOffset = Math.max(0, buffer.duration - clipDuration);
  if (maxOffset < 2) return 0;

  const analysis = analyzeAudioBuffer(buffer, 160, 0, buffer.duration);
  const vc = analysis.vocalCurve;
  if (vc.length < 10) return 0;

  const binSec = buffer.duration / vc.length;
  const clipBins = Math.max(1, Math.floor(clipDuration / binSec));
  const avg = (arr: number[], a: number, b: number) => {
    const s = Math.max(0, a);
    const e = Math.min(arr.length, b);
    if (e <= s) return 0;
    let sum = 0;
    for (let i = s; i < e; i++) sum += arr[i];
    return sum / (e - s);
  };

  const firstWindowMean = avg(vc, 0, clipBins);
  const overallPeak = Math.max(...vc);
  const activeThresh = Math.max(0.24, overallPeak * 0.35);

  // Check if at least 25% of the initial window already has active vocals
  let activeInFirst = 0;
  for (let i = 0; i < Math.min(vc.length, clipBins); i++) {
    if (vc[i] >= activeThresh) activeInFirst++;
  }
  if (activeInFirst >= Math.max(3, clipBins * 0.2) && firstWindowMean >= activeThresh * 0.6) {
    return 0;
  }

  // Otherwise locate the first sustained vocal onset and back up 1.5s
  for (let i = 0; i < vc.length - 3; i++) {
    if (vc[i] >= activeThresh && vc[i + 1] >= activeThresh && vc[i + 2] >= activeThresh) {
      const onsetSec = Math.max(0, i * binSec - 1.5);
      const snapped = Math.round(onsetSec * 2) / 2;
      return Math.min(Number(maxOffset.toFixed(1)), Math.max(0, snapped));
    }
  }
  return 0;
}

/**
 * Encodes the active audio clip [clipOffset, clipOffset + clipDuration] as a
 * compact 16 kHz mono 16-bit PCM WAV base64 string for fast speech transcription,
 * with gentle 100 Hz high-pass filtering and peak normalization for singing clarity.
 */
export function encodeAudioClipToWavBase64(
  buffer: AudioBuffer,
  clipOffset = 0,
  clipDuration?: number,
): string {
  const srcRate = buffer.sampleRate;
  const targetRate = 16000;
  const numChannels = buffer.numberOfChannels;
  const ch0 = buffer.getChannelData(0);
  const ch1 = numChannels > 1 ? buffer.getChannelData(1) : null;

  const startSample = Math.max(
    0,
    Math.min(buffer.length - 1, Math.floor(clipOffset * srcRate)),
  );
  const requestedLen =
    clipDuration !== undefined
      ? Math.floor(clipDuration * srcRate)
      : buffer.length - startSample;
  const endSample = Math.max(
    startSample + 1,
    Math.min(buffer.length, startSample + requestedLen),
  );
  const srcLength = endSample - startSample;

  const outLength = Math.max(1, Math.floor((srcLength * targetRate) / srcRate));
  const monoOut = new Float32Array(outLength);

  // 100 Hz 1-pole high-pass at 16 kHz to reduce heavy sub-bass masking vocals
  const rcHp = 1 / (2 * Math.PI * 100);
  const dtHp = 1 / targetRate;
  const alphaHp = rcHp / (rcHp + dtHp);
  let prevX = 0;
  let prevY = 0;
  let peak = 0.0001;

  const ratio = srcRate / targetRate;
  for (let i = 0; i < outLength; i++) {
    const srcPos = startSample + i * ratio;
    const idx0 = Math.min(endSample - 1, Math.floor(srcPos));
    const idx1 = Math.min(endSample - 1, idx0 + 1);
    const frac = srcPos - idx0;

    const s0 = ch1 ? (ch0[idx0] + ch1[idx0]) * 0.5 : ch0[idx0];
    const s1 = ch1 ? (ch0[idx1] + ch1[idx1]) * 0.5 : ch0[idx1];
    const x = s0 + (s1 - s0) * frac;
    const y = alphaHp * (prevY + x - prevX);
    prevX = x;
    prevY = y;
    monoOut[i] = y;
    const abs = Math.abs(y);
    if (abs > peak) peak = abs;
  }

  // Gentle per-0.5s envelope leveling so quiet opening vocals stay loud enough for Whisper
  const winSamples = Math.floor(targetRate * 0.5);
  const numWins = Math.max(1, Math.ceil(outLength / winSamples));
  const winGains = new Float32Array(numWins);
  const globalGain = peak > 0.02 ? Math.min(4, 0.9 / peak) : 1;
  for (let w = 0; w < numWins; w++) {
    const ws = w * winSamples;
    const we = Math.min(outLength, ws + winSamples);
    let wPeak = 0.0001;
    for (let i = ws; i < we; i++) {
      const a = Math.abs(monoOut[i]);
      if (a > wPeak) wPeak = a;
    }
    winGains[w] = wPeak > 0.015 ? Math.min(5.5, Math.max(globalGain, 0.72 / wPeak)) : globalGain;
  }

  const dataBytes = outLength * 2;
  const wavBuffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(wavBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  for (let i = 0; i < outLength; i++) {
    const wPos = i / winSamples;
    const w0 = Math.min(numWins - 1, Math.floor(wPos));
    const w1 = Math.min(numWins - 1, w0 + 1);
    const localGain = winGains[w0] + (winGains[w1] - winGains[w0]) * (wPos - w0);
    const sample = Math.max(-1, Math.min(1, monoOut[i] * localGain));
    view.setInt16(44 + i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
  }

  const bytes = new Uint8Array(wavBuffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}
