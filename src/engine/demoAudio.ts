// Synthesizes a clean 16-second demo track (quiet verse 0-8s, bass drop at 8.0s) as a playable WAV Blob.

export interface GeneratedAudioAsset {
  blobUrl: string;
  samples: Float32Array;
  sampleRate: number;
  duration: number;
}

function encodeWavFromMono(samples: Float32Array, sampleRate: number): Blob {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export function createDemoTrack(duration = 16, dropTime = 8): GeneratedAudioAsset {
  const sampleRate = 22050;
  const length = Math.floor(duration * sampleRate);
  const samples = new Float32Array(length);

  // Soft chords (Am - F - C - G) in Hz
  const chords = [
    [220.0, 261.63, 329.63],
    [174.61, 220.0, 261.63],
    [130.81, 196.0, 261.63],
    [196.0, 246.94, 293.66],
  ];

  // Pseudo-random deterministic noise for soft hi-hats
  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    const barPos = (t % 2) / 2; // 2-second chord bar (120 BPM)
    const chordIdx = Math.floor(t / 2) % chords.length;
    const chord = chords[chordIdx];

    // Warm electric piano / pad
    let pad = 0;
    const padEnv = Math.min(1, barPos * 12) * Math.exp(-barPos * 1.4);
    for (const freq of chord) {
      pad += Math.sin(2 * Math.PI * freq * t) * 0.09;
      pad += Math.sin(2 * Math.PI * freq * 2 * t) * 0.025;
    }
    pad *= padEnv;

    // Gentle pre-drop riser between (dropTime - 1.2) and dropTime
    let riser = 0;
    if (t >= dropTime - 1.2 && t < dropTime) {
      const p = (t - (dropTime - 1.2)) / 1.2;
      const freq = 220 + p * 660;
      riser = Math.sin(2 * Math.PI * freq * t) * 0.06 * p;
    }

    // Post-drop 808 sub-bass + kick + synth pluck + hats
    let dropMix = 0;
    if (t >= dropTime) {
      const dt = t - dropTime;
      const beatLen = 0.5; // 120 BPM quarter note
      const beatPhase = dt % beatLen;
      const beatNum = Math.floor(dt / beatLen);

      // Punchy kick + 808 sub on every 1st and 3rd beat (and syncopation)
      if (beatNum % 2 === 0 || beatNum % 4 === 3) {
        const kickPitch = 52 + 120 * Math.exp(-beatPhase * 32);
        const kickEnv = Math.exp(-beatPhase * 5.5);
        dropMix += Math.sin(2 * Math.PI * kickPitch * beatPhase) * 0.42 * kickEnv;
      }

      // Continuous deep sub root
      const rootFreq = chord[0] / 2;
      dropMix += Math.sin(2 * Math.PI * rootFreq * t) * 0.24;

      // Crisp synth arpeggio every 0.25s
      const arpPhase = dt % 0.25;
      const arpNote = chord[Math.floor(dt / 0.25) % chord.length] * 2;
      const arpEnv = Math.exp(-arpPhase * 12);
      dropMix += Math.sin(2 * Math.PI * arpNote * t) * 0.1 * arpEnv;

      // Crisp hi-hat on off-beats
      const hatPhase = (dt + 0.25) % 0.5;
      if (hatPhase < 0.04) {
        const hatEnv = Math.exp(-hatPhase * 90);
        dropMix += (nextRand() * 2 - 1) * 0.09 * hatEnv;
      }
    }

    // Fade in/out edges cleanly
    const edgeFade =
      Math.min(1, t / 0.05) * Math.min(1, Math.max(0, (duration - t) / 0.25));

    samples[i] = Math.tanh((pad + riser + dropMix) * edgeFade);
  }

  const blob = encodeWavFromMono(samples, sampleRate);
  const blobUrl = URL.createObjectURL(blob);
  return { blobUrl, samples, sampleRate, duration };
}

export function extractPeaksFromSamples(samples: Float32Array, buckets = 120): number[] {
  const step = Math.max(1, Math.floor(samples.length / buckets));
  const peaks: number[] = [];
  let maxPeak = 0.001;
  for (let i = 0; i < buckets; i++) {
    const start = i * step;
    const end = Math.min(samples.length, start + step);
    let peak = 0;
    for (let j = start; j < end; j++) {
      const abs = Math.abs(samples[j]);
      if (abs > peak) peak = abs;
    }
    if (peak > maxPeak) maxPeak = peak;
    peaks.push(peak);
  }
  return peaks.map((p) => Number((p / maxPeak).toFixed(3)));
}
