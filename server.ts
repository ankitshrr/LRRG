import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  alignLinesToVocalEnergy,
  alignLinesToWhisperWords,
  extractSpokenWords,
  normalizeTimestamps,
  type WhisperSegment,
  type WhisperWord,
} from './src/engine/lyricSync.ts';
import {
  buildTimedPhrases,
  convertManualLinesToPythonLines,
  convertTimedSegmentsToPython,
  parseManualLyricsText,
} from './src/engine/lyricConverter.ts';
import type { CodeLine } from './src/engine/videoMath.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '25mb' }));

function extractJsonObject<T>(raw: string): T | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace <= firstBrace) return null;
  try {
    return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
  } catch {
    return null;
  }
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, groqConfigured: Boolean(process.env.GROQ_API_KEY?.trim()) });
});

interface GroqTranscriptionResponse {
  text?: string;
  words?: Array<{ word?: string; start?: number; end?: number }>;
  segments?: Array<{
    text?: string;
    start?: number;
    end?: number;
    no_speech_prob?: number;
    avg_logprob?: number;
    compression_ratio?: number;
    words?: Array<{ word?: string; start?: number; end?: number }>;
  }>;
}

function computeVocalEnvelope50Hz(wavBuffer: Buffer, maxSec: number): Float32Array | null {
  if (wavBuffer.length <= 44 + 3200) return null;
  const sampleRate = 16000;
  const totalSamples = Math.floor((wavBuffer.length - 44) / 2);
  const hop = 320; // 20 ms
  const numFrames = Math.min(Math.floor(totalSamples / hop), Math.ceil(maxSec * 50));
  if (numFrames < 10) return null;

  const dt = 1 / sampleRate;
  const alphaHigh = dt / (1 / (2 * Math.PI * 3500) + dt);
  const alphaLow = dt / (1 / (2 * Math.PI * 250) + dt);

  let lpHigh = 0;
  let lpLow = 0;
  const env = new Float32Array(numFrames);
  for (let f = 0; f < numFrames; f++) {
    const baseByte = 44 + f * hop * 2;
    let acc = 0;
    for (let s = 0; s < hop; s++) {
      const sample = wavBuffer.readInt16LE(baseByte + s * 2) / 32768;
      lpHigh += alphaHigh * (sample - lpHigh);
      lpLow += alphaLow * (lpHigh - lpLow);
      const band = lpHigh - lpLow;
      acc += band * band;
    }
    env[f] = Math.sqrt(acc / hop);
  }
  return env;
}

/**
 * Whisper often stretches a single word's `start` back across a preceding pause
 * (e.g. `And: 6.40..8.62s` when the breath pause ended at 8.20s).
 * Trims over-long words (> 0.65s) to where vocal energy actually rises near `w.end`.
 */
function refineStretchedWhisperWords(wavBuffer: Buffer, words: WhisperWord[], duration: number): void {
  const env = computeVocalEnvelope50Hz(wavBuffer, duration);
  if (!env) return;

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w.end - w.start <= 0.65) continue;
    const next = words[i + 1];
    // Only trim leading silence when word connects straight into the next word or starts clearly quiet
    const fOrigStart = Math.max(0, Math.floor(w.start * 50));
    const winStartT = Math.max(w.start, w.end - 0.65);
    const f0 = Math.max(0, Math.floor(winStartT * 50));
    const f1 = Math.min(env.length - 1, Math.ceil(w.end * 50));
    if (f1 <= f0) continue;

    let earlyPeak = 0;
    for (let f = fOrigStart; f < f0; f++) {
      if (env[f] > earlyPeak) earlyPeak = env[f];
    }
    let latePeak = 0;
    for (let f = f0; f <= f1; f++) {
      if (env[f] > latePeak) latePeak = env[f];
    }
    // If singing was already strong at w.start (held vibrato note), keep true w.start
    const hasImmediateNext = Boolean(next && next.start - w.end <= 0.15);
    if (!hasImmediateNext && earlyPeak >= latePeak * 0.45) continue;
    if (earlyPeak >= latePeak * 0.65) continue;

    let onsetF = f0;
    if (latePeak >= 0.008) {
      const thresh = latePeak * 0.32;
      for (let f = f0; f < f1; f++) {
        if (env[f] >= thresh && env[f + 1] >= thresh * 0.8) {
          onsetF = f;
          break;
        }
      }
    } else {
      onsetF = Math.max(f0, f1 - 20);
    }
    const refinedStart = Number(Math.max(w.start, Math.min(w.end - 0.12, onsetF * 0.02)).toFixed(2));
    words[i] = { ...w, start: refinedStart };
  }
}

/**
 * Refines an approximate first-vocal timestamp using 20ms (50 Hz) 250–3500 Hz energy
 * directly from the 16 kHz mono 16-bit PCM WAV buffer so the first sung beat hits cleanly.
 */
function snapFirstVocalOnsetFromWav(wavBuffer: Buffer, approxStart: number, duration: number): number {
  const ctxEndT = Math.min(duration, approxStart + 2.5);
  const env = computeVocalEnvelope50Hz(wavBuffer, ctxEndT);
  if (!env) return approxStart;
  const ctxEndFrame = env.length;

  const searchMinT = Math.max(0, approxStart - 0.3);
  const searchMaxT = Math.min(duration - 0.2, approxStart + 0.75);
  const startF = Math.max(0, Math.floor(searchMinT * 50));
  const endF = Math.min(ctxEndFrame - 3, Math.ceil(searchMaxT * 50));
  if (endF <= startF) return approxStart;

  let localMax = 0;
  for (let f = startF; f < ctxEndFrame; f++) {
    if (env[f] > localMax) localMax = env[f];
  }
  if (localMax < 0.008) return approxStart;

  // Measure median pre-window energy so an instrumental beat bed doesn't trigger early
  const preEnd = Math.max(0, startF);
  const preSlice = preEnd > 0 ? Array.from(env.slice(Math.max(0, preEnd - 40), preEnd)).sort((a, b) => a - b) : [];
  const preMedian = preSlice.length > 0 ? preSlice[Math.floor(preSlice.length * 0.5)] : 0;
  const threshold = Math.max(preMedian * 1.55, localMax * 0.22);

  for (let f = startF; f <= endF; f++) {
    if (env[f] >= threshold && env[f + 1] >= threshold * 0.85 && env[f + 2] >= threshold * 0.85) {
      const onsetT = Math.max(0, f * 0.02 - 0.03);
      return Number(onsetT.toFixed(2));
    }
  }
  return approxStart;
}

async function formatManualLyricsWithGroq(
  apiKey: string,
  manualLines: string[],
  duration: number,
  drop: number,
): Promise<{ fileName: string; lines: CodeLine[]; matchTexts: string[] } | null> {
  if (manualLines.length === 0) return null;
  const fallback = convertManualLinesToPythonLines(manualLines, duration, drop);
  const nonBlankFallback = fallback.lines.filter((l) => l.code.trim().length > 0);

  const numbered = manualLines.map((txt, idx) => `${idx}: ${txt}`).join('\n');
  const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'openai/gpt-oss-20b',
      temperature: 0.15,
      reasoning_effort: 'low',
      max_completion_tokens: 2400,
      messages: [
        {
          role: 'system',
          content:
            'Convert each manual song lyric line into poetic Python code for a 9:16 video. Output ONLY valid JSON (no markdown): {"fileName":"song_name.py","codes":["line0","line1",...]}. Keep the EXACT same array length and order as the input lines. Do NOT change, invent, or misspell the user words; keep them recognizable and <= 35 chars including indent. Line 0: def <phrase>(<arg>): (no indent). Middle lines: 4 spaces indent (var = "phrase", call("phrase"), if cond:, while state:, or # adlib). Last line: 4 spaces indent return "closing". If a line is already Python code, keep it intact.',
        },
        {
          role: 'user',
          content: `Convert these ${manualLines.length} manual lyric lines to poetic Python:\n${numbered}`,
        },
      ],
    }),
  });

  if (!resp.ok) {
    return {
      fileName: fallback.fileName,
      lines: nonBlankFallback,
      matchTexts: manualLines,
    };
  }
  const payload = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = payload.choices?.[0]?.message?.content;
  const parsed = content
    ? extractJsonObject<{ fileName?: string; codes?: string[] }>(content)
    : null;

  if (!parsed || !Array.isArray(parsed.codes) || parsed.codes.length !== manualLines.length) {
    return {
      fileName: fallback.fileName,
      lines: nonBlankFallback,
      matchTexts: manualLines,
    };
  }

  const rawName = (parsed.fileName || '').replace(/[^a-z0-9_.]/gi, '_').toLowerCase();
  const fileName =
    rawName && rawName !== 'short_snake_case.py' && rawName !== 'song_name.py'
      ? rawName.endsWith('.py')
        ? rawName
        : `${rawName}.py`
      : fallback.fileName;

  const lines: CodeLine[] = manualLines.map((raw, idx) => {
    const fb = nonBlankFallback[idx];
    const code = String(parsed.codes![idx] ?? fb?.code ?? raw).slice(0, 35);
    return {
      id: `manual-${idx}`,
      code,
      start: fb?.start ?? 0,
      end: fb?.end ?? 0.5,
    };
  });

  return { fileName, lines, matchTexts: manualLines };
}

async function alignWithGroqLlmFallback(
  apiKey: string,
  lines: CodeLine[],
  words: WhisperWord[],
  segments: WhisperSegment[],
  duration: number,
): Promise<CodeLine[] | null> {
  const nonBlank = lines
    .map((l, idx) => ({ idx, code: l.code.trim() }))
    .filter((x) => x.code.length > 0);
  if (nonBlank.length === 0) return null;

  const segSummary = segments
    .map((s) => `[${s.start.toFixed(2)} - ${s.end.toFixed(2)}] ${s.text.trim()}`)
    .join('\n');
  const wordSummary = words
    .slice(0, 180)
    .map((w) => `${w.start.toFixed(2)}-${w.end.toFixed(2)}:${w.word}`)
    .join(' ');

  const lineList = nonBlank.map((x) => `${x.idx}: ${x.code}`).join('\n');

  const firstSungHint =
    words.length > 0 ? words[0].start : segments.length > 0 ? segments[0].start : 0;

  const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'openai/gpt-oss-20b',
      temperature: 0.1,
      reasoning_effort: 'low',
      max_completion_tokens: 2400,
      messages: [
        {
          role: 'system',
          content:
            'You align poetic Python lyric lines to audio timestamps from Whisper. Output ONLY valid JSON (no markdown): {"timings":[{"idx":number,"start":number,"end":number}]}. Keep timestamps monotonic inside [0, duration], never start line 0 before the first sung vocal onset, and match when each line is actually sung.',
        },
        {
          role: 'user',
          content: `Clip duration: ${duration.toFixed(2)}s\nFirst sung vocal onset: ${firstSungHint.toFixed(2)}s\n\nWhisper segments:\n${segSummary}\n\nWhisper words:\n${wordSummary}\n\nLines to sync:\n${lineList}`,
        },
      ],
    }),
  });

  if (!resp.ok) return null;
  const payload = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = payload.choices?.[0]?.message?.content;
  if (!content) return null;

  const parsed = extractJsonObject<{
    timings?: Array<{ idx?: number; start?: number; end?: number }>;
  }>(content);
  if (!parsed || !Array.isArray(parsed.timings)) return null;

  const map = new Map<number, { start: number; end: number }>();
  for (const item of parsed.timings) {
    if (
      typeof item.idx === 'number' &&
      typeof item.start === 'number' &&
      typeof item.end === 'number'
    ) {
      map.set(item.idx, { start: item.start, end: item.end });
    }
  }

  const mapped = lines.map((line, idx) => {
    const t = map.get(idx);
    if (!t || !line.code.trim()) return { ...line };
    const start = Math.max(0, Math.min(duration - 0.2, Number(t.start.toFixed(2))));
    const end = Math.max(start + 0.25, Math.min(duration, Number(t.end.toFixed(2))));
    return { ...line, start, end };
  });
  return normalizeTimestamps(mapped, duration);
}

async function formatTranscribedPhrasesWithGroq(
  apiKey: string,
  segments: WhisperSegment[],
  words: WhisperWord[],
  duration: number,
  drop: number,
): Promise<{ fileName: string; lines: CodeLine[] } | null> {
  const phrases = buildTimedPhrases(segments, words, duration, drop);
  if (phrases.length === 0) return null;

  const phraseList = phrases
    .map((p, idx) => `${idx}: [${p.start.toFixed(2)}-${p.end.toFixed(2)}] ${p.text}`)
    .join('\n');

  const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'openai/gpt-oss-20b',
      temperature: 0.2,
      reasoning_effort: 'low',
      max_completion_tokens: 2400,
      messages: [
        {
          role: 'system',
          content:
            'Convert timed song phrases into poetic Python code for a 9:16 video. Output ONLY valid JSON (no markdown): {"fileName":"song_name.py","codes":["line0","line1",...]}. Keep the EXACT same array length and order as the input phrases. Preserve sung words in order. Each line <= 35 chars including indent. Line 0: def <phrase>(<arg>): (no indent). Middle lines: 4 spaces indent (var = "phrase", call("phrase"), if cond:, while state:, or # adlib). Last line: 4 spaces indent return "closing". If non-Latin script, romanize naturally.',
        },
        {
          role: 'user',
          content: `Format these ${phrases.length} timed phrases into poetic Python:\n${phraseList}`,
        },
      ],
    }),
  });

  if (!resp.ok) return null;
  const payload = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = payload.choices?.[0]?.message?.content;
  if (!content) return null;

  const parsed = extractJsonObject<{ fileName?: string; codes?: string[] }>(content);
  if (!parsed || !Array.isArray(parsed.codes) || parsed.codes.length !== phrases.length) {
    return null;
  }

  const rawName = (parsed.fileName || '').replace(/[^a-z0-9_.]/gi, '_').toLowerCase();
  const fallbackName =
    phrases[0].text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 3)
      .join('_') || 'song_lyrics';
  const chosenName =
    !rawName || rawName === 'short_snake_case.py' || rawName === 'title.py' || rawName === '_title_.py'
      ? `${fallbackName}.py`
      : rawName;
  const fileName = chosenName.endsWith('.py') ? chosenName : `${chosenName}.py`;
  const lines: CodeLine[] = [];

  phrases.forEach((p, idx) => {
    if (
      idx > 0 &&
      p.start >= drop &&
      phrases[idx - 1].start < drop &&
      lines[lines.length - 1]?.code !== ''
    ) {
      const gapT = Number(Math.max(0, p.start - 0.1).toFixed(2));
      lines.push({ id: `whisper-gap-${idx}`, code: '', start: gapT, end: gapT });
    }
    const code = String(parsed.codes![idx] ?? p.text).slice(0, 35);
    lines.push({
      id: `whisper-${idx}`,
      code,
      start: p.start,
      end: Math.min(duration, Math.max(p.start + 0.3, p.end)),
    });
  });

  return { fileName, lines };
}

app.post('/api/sync-lyrics', async (req, res) => {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    res.status(503).json({
      error: 'GROQ_API_KEY is not configured in .env.',
      fallbackAllowed: true,
    });
    return;
  }

  try {
    const {
      audioBase64,
      duration = 16,
      drop = 8,
      language,
      lines,
      manualLyrics,
      usePromptHint = true,
      vocalCurve,
    } = (req.body ?? {}) as {
      audioBase64?: string;
      duration?: number;
      drop?: number;
      language?: string;
      lines?: CodeLine[];
      manualLyrics?: string;
      usePromptHint?: boolean;
      vocalCurve?: number[];
    };

    const manualRawLines =
      typeof manualLyrics === 'string' && manualLyrics.trim()
        ? parseManualLyricsText(manualLyrics)
        : [];

    if (typeof audioBase64 !== 'string' || !audioBase64.trim()) {
      res.status(400).json({ error: 'Audio data is required for lyric sync.' });
      return;
    }

    const audioBuffer = Buffer.from(audioBase64, 'base64');
    const runWhisper = async (model: 'whisper-large-v3' | 'whisper-large-v3-turbo') => {
      const form = new FormData();
      form.append('file', new Blob([audioBuffer], { type: 'audio/wav' }), 'clip.wav');
      form.append('model', model);
      form.append('response_format', 'verbose_json');
      form.append('timestamp_granularities[]', 'word');
      form.append('timestamp_granularities[]', 'segment');

      if (typeof language === 'string' && language.trim() && language !== 'auto') {
        form.append('language', language.trim());
      }

      // Hint Whisper with user's exact manual lyrics or provided lines so accented/quiet vocals aren't misread
      if (manualRawLines.length > 0) {
        const manualHint = manualRawLines.join(' ').slice(0, 220);
        if (manualHint) form.append('prompt', manualHint);
      } else if (usePromptHint && Array.isArray(lines) && lines.length > 0) {
        const hintWords = lines
          .flatMap((l) => extractSpokenWords(l.code || ''))
          .slice(0, 80)
          .join(' ');
        if (hintWords) {
          form.append('prompt', hintWords.slice(0, 220));
        }
      }

      return fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
        body: form,
      });
    };

    let groqRes = await runWhisper('whisper-large-v3');
    if (!groqRes.ok) {
      groqRes = await runWhisper('whisper-large-v3-turbo');
    }

    if (!groqRes.ok) {
      const errText = await groqRes.text().catch(() => '');
      res.status(groqRes.status).json({
        error: `Groq Whisper failed (${groqRes.status}): ${errText.slice(0, 200)}`,
        fallbackAllowed: true,
      });
      return;
    }

    const data = (await groqRes.json()) as GroqTranscriptionResponse;

    const HALLUCINATION_PATTERN =
      /^(thank you\.?|thanks for watching\.?|thanks\.?|subtitles? by.*|amara\.org.*|music|\[music\]|\(music\)|♪+|you\.?|bye\.?|oh+\.?|ah+\.?|mm+\.?)$/i;

    const cleanTagText = (raw: string) =>
      raw
        .replace(/\[[^\]]*music[^\]]*\]|\([^)]*music[^)]*\)|♪+/gi, '')
        .trim();

    const hasReadableWords = (text: string) => /[\p{L}\p{N}]/u.test(text);

    const rawSegments = Array.isArray(data.segments) ? data.segments : [];
    const speechSegments = rawSegments.filter((s) => {
      if (typeof s.start !== 'number' || typeof s.end !== 'number' || !s.text) return false;
      const text = cleanTagText(String(s.text));
      if (!text || !hasReadableWords(text)) return false;
      const noSpeech = typeof s.no_speech_prob === 'number' ? s.no_speech_prob : 0;
      const avgLogProb = typeof s.avg_logprob === 'number' ? s.avg_logprob : 0;
      const compRatio = typeof s.compression_ratio === 'number' ? s.compression_ratio : 1;
      if (noSpeech >= 0.6) return false;
      if (compRatio >= 2.6) return false;
      if (noSpeech >= 0.32 && (avgLogProb <= -1.05 || HALLUCINATION_PATTERN.test(text))) {
        return false;
      }
      if (HALLUCINATION_PATTERN.test(text) && s.end - s.start > 4) return false;
      return true;
    });

    const vocalPeak =
      Array.isArray(vocalCurve) && vocalCurve.length > 0 ? Math.max(...vocalCurve) : 1;
    const maxVocalInSpan = (start: number, end: number): number => {
      if (!Array.isArray(vocalCurve) || vocalCurve.length < 10) return 1;
      const b0 = Math.max(0, Math.floor(start * 10) - 2);
      const b1 = Math.min(vocalCurve.length - 1, Math.ceil(end * 10) + 2);
      let maxV = 0;
      for (let b = b0; b <= b1; b++) {
        if (vocalCurve[b] > maxV) maxV = vocalCurve[b];
      }
      return maxV;
    };

    // Keep clear speech segments even in quiet song intros (where chorus later sets a higher peak);
    // only require strong relative vocal energy when Whisper itself flagged possible non-speech.
    let segments: WhisperSegment[] = speechSegments
      .filter((s) => {
        if (!Array.isArray(vocalCurve) || vocalCurve.length < 10) return true;
        if (vocalPeak < 0.04) return false;
        const maxV = maxVocalInSpan(Number(s.start), Number(s.end));
        const noSpeech = typeof s.no_speech_prob === 'number' ? s.no_speech_prob : 0;
        const minThreshold = noSpeech >= 0.35 ? Math.max(0.06, vocalPeak * 0.1) : 0.015;
        return maxV >= minThreshold;
      })
      .map((s) => ({
        text: cleanTagText(String(s.text)),
        start: Number(s.start),
        end: Number(s.end),
      }));

    const topWords = Array.isArray(data.words) ? data.words : [];
    const nestedWords = rawSegments.flatMap((s) => (Array.isArray(s.words) ? s.words : []));
    const wordSource = topWords.length > 0 ? topWords : nestedWords;
    const words: WhisperWord[] = wordSource
      .filter((w) => {
        if (typeof w.start !== 'number' || typeof w.end !== 'number' || !w.word) return false;
        const wStart = w.start;
        const wEnd = w.end;
        const wordText = cleanTagText(String(w.word));
        if (!wordText || !hasReadableWords(wordText)) return false;
        if (rawSegments.length > 0) {
          const inSpeechSeg = segments.some(
            (seg) => wStart >= seg.start - 0.15 && wStart <= seg.end + 0.15,
          );
          if (!inSpeechSeg) return false;
        }
        if (Array.isArray(vocalCurve) && vocalCurve.length >= 10) {
          return maxVocalInSpan(wStart, wEnd) >= 0.015;
        }
        return true;
      })
      .map((w) => ({
        word: cleanTagText(String(w.word)),
        start: Number(w.start),
        end: Number(w.end),
      }));

    if (
      segments.length === 0 &&
      words.length === 0 &&
      rawSegments.length === 0 &&
      typeof data.text === 'string' &&
      hasReadableWords(cleanTagText(data.text)) &&
      !HALLUCINATION_PATTERN.test(cleanTagText(data.text))
    ) {
      segments = [{ text: cleanTagText(data.text), start: 0, end: duration }];
    }

    if (manualRawLines.length > 0) {
      const fb = convertManualLinesToPythonLines(manualRawLines, duration, drop);
      const expandedRaw = fb.matchTexts;
      const converted = await formatManualLyricsWithGroq(apiKey, expandedRaw, duration, drop).catch(
        () => null,
      );
      const targetLines = converted?.lines ?? fb.lines.filter((l) => l.code.trim().length > 0);
      const targetFileName = converted?.fileName ?? fb.fileName;
      const matchTexts = converted?.matchTexts ?? expandedRaw;

      refineStretchedWhisperWords(audioBuffer, words, duration);
      const firstWordT = words.length > 0 ? words[0].start : segments[0]?.start ?? 0;
      const snappedFirst = snapFirstVocalOnsetFromWav(audioBuffer, firstWordT, duration);
      if (words.length > 0 && Math.abs(snappedFirst - words[0].start) <= 0.55) {
        words[0] = {
          ...words[0],
          start: snappedFirst,
          end: Math.max(words[0].end, snappedFirst + 0.15),
        };
      }
      if (segments.length > 0 && Math.abs(snappedFirst - segments[0].start) <= 0.8) {
        segments[0] = {
          ...segments[0],
          start: snappedFirst,
          end: Math.max(segments[0].end, snappedFirst + 0.3),
        };
      }

      let syncedLines = targetLines;
      if (words.length > 0 || segments.length > 0) {
        const lineWords = new Set(matchTexts.flatMap((t) => extractSpokenWords(t)));
        const whisperWordSet = new Set(words.flatMap((w) => extractSpokenWords(w.word)));
        let overlap = 0;
        for (const w of lineWords) {
          if (whisperWordSet.has(w)) overlap++;
        }
        const overlapRatio = lineWords.size > 0 ? overlap / lineWords.size : 0;

        syncedLines = alignLinesToWhisperWords(
          targetLines,
          words,
          segments,
          duration,
          matchTexts,
          vocalCurve,
        );

        if (overlapRatio < 0.45) {
          const llmMatchLines = targetLines.map((l, idx) => ({
            ...l,
            code: `${l.code}  # ${matchTexts[idx] ?? ''}`,
          }));
          const llmSynced = await alignWithGroqLlmFallback(
            apiKey,
            llmMatchLines,
            words,
            segments,
            duration,
          ).catch(() => null);
          if (llmSynced && llmSynced.length === targetLines.length) {
            syncedLines = targetLines.map((l, idx) => ({
              ...l,
              start: llmSynced[idx].start,
              end: llmSynced[idx].end,
            }));
          }
        }
      } else if (Array.isArray(vocalCurve) && vocalCurve.length > 0) {
        syncedLines = alignLinesToVocalEnergy(targetLines, vocalCurve, duration);
      }

      // Insert clean pause blank line when crossing drop
      const finalLines: CodeLine[] = [];
      syncedLines.forEach((line, idx) => {
        if (
          idx > 0 &&
          line.start >= drop &&
          syncedLines[idx - 1].start < drop &&
          finalLines[finalLines.length - 1]?.code !== ''
        ) {
          const gapT = Number(Math.max(0, line.start - 0.1).toFixed(2));
          finalLines.push({
            id: `manual-gap-${idx}`,
            code: '',
            start: gapT,
            end: gapT,
          });
        }
        finalLines.push(line);
      });

      res.json({
        method: 'manual-whisper-sync',
        transcript: data.text ?? '',
        words,
        segments,
        fileName: targetFileName,
        lines: finalLines,
      });
      return;
    }

    if (Array.isArray(lines) && lines.length > 0) {
      if (words.length === 0 && segments.length === 0) {
        res.json({
          method: 'no-speech',
          noSpeech: true,
          transcript: data.text ?? '',
          words: [],
          segments: [],
          lines: [],
        });
        return;
      }
      refineStretchedWhisperWords(audioBuffer, words, duration);
      const firstWordT = words.length > 0 ? words[0].start : segments[0]?.start ?? 0;
      const snappedFirst = snapFirstVocalOnsetFromWav(audioBuffer, firstWordT, duration);
      if (words.length > 0 && Math.abs(snappedFirst - words[0].start) <= 0.55) {
        words[0] = {
          ...words[0],
          start: snappedFirst,
          end: Math.max(words[0].end, snappedFirst + 0.15),
        };
      }
      if (segments.length > 0 && Math.abs(snappedFirst - segments[0].start) <= 0.8) {
        segments[0] = {
          ...segments[0],
          start: snappedFirst,
          end: Math.max(segments[0].end, snappedFirst + 0.3),
        };
      }

      // Check direct word overlap ratio; if lyrics & audio share words, deterministic DP is exact.
      const lineWords = new Set(lines.flatMap((l) => extractSpokenWords(l.code)));
      const whisperWordSet = new Set(words.flatMap((w) => extractSpokenWords(w.word)));
      let overlap = 0;
      for (const w of lineWords) {
        if (whisperWordSet.has(w)) overlap++;
      }
      const overlapRatio = lineWords.size > 0 ? overlap / lineWords.size : 0;

      let syncedLines = alignLinesToWhisperWords(
        lines,
        words,
        segments,
        duration,
        undefined,
        vocalCurve,
      );

      // If overlap is low (e.g. transliterated, non-English, or heavy reverb), use LLM alignment
      if (overlapRatio < 0.45 && (segments.length > 0 || words.length > 0)) {
        const llmLines = await alignWithGroqLlmFallback(
          apiKey,
          lines,
          words,
          segments,
          duration,
        ).catch(() => null);
        if (llmLines && llmLines.length === lines.length) {
          syncedLines = llmLines;
        }
      }

      res.json({
        method: 'groq-whisper',
        transcript: data.text ?? '',
        words,
        segments,
        lines: syncedLines,
      });
      return;
    }

    // No lines provided: snap opening vocal onset to 20ms energy and generate poetic Python lines
    refineStretchedWhisperWords(audioBuffer, words, duration);
    const firstRawT = words.length > 0 ? words[0].start : segments[0]?.start ?? 0;
    const snappedFirstT = snapFirstVocalOnsetFromWav(audioBuffer, firstRawT, duration);
    if (words.length > 0 && Math.abs(snappedFirstT - words[0].start) <= 0.55) {
      words[0] = {
        ...words[0],
        start: snappedFirstT,
        end: Math.max(words[0].end, snappedFirstT + 0.15),
      };
    }
    if (segments.length > 0 && Math.abs(snappedFirstT - segments[0].start) <= 0.8) {
      segments[0] = {
        ...segments[0],
        start: snappedFirstT,
        end: Math.max(segments[0].end, snappedFirstT + 0.3),
      };
    }

    const formatted = await formatTranscribedPhrasesWithGroq(
      apiKey,
      segments,
      words,
      duration,
      drop,
    ).catch(() => null);
    const generated =
      formatted ?? convertTimedSegmentsToPython(segments, duration, drop, words);
    res.json({
      method: 'groq-whisper',
      transcript: data.text ?? '',
      words,
      segments,
      fileName: generated.fileName,
      lines: generated.lines,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to sync lyrics with Groq Whisper.';
    res.status(500).json({ error: message, fallbackAllowed: true });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');
  const httpServer = http.createServer(app);

  if (!isProd || !fs.existsSync(distDir)) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`CodeBeat Studio server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
