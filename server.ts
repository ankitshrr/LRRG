import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  alignLinesToWhisperWords,
  extractSpokenWords,
  normalizeTimestamps,
  type WhisperSegment,
  type WhisperWord,
} from './src/engine/lyricSync.ts';
import {
  buildTimedPhrases,
  convertTimedSegmentsToPython,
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
    words?: Array<{ word?: string; start?: number; end?: number }>;
  }>;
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
      max_completion_tokens: 1400,
      messages: [
        {
          role: 'system',
          content:
            'You align poetic Python lyric lines to audio timestamps from Whisper. Output ONLY valid JSON (no markdown): {"timings":[{"idx":number,"start":number,"end":number}]}. Keep timestamps monotonic inside [0, duration] and match when each line is actually sung.',
        },
        {
          role: 'user',
          content: `Clip duration: ${duration.toFixed(2)}s\n\nWhisper segments:\n${segSummary}\n\nWhisper words:\n${wordSummary}\n\nLines to sync:\n${lineList}`,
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
      max_completion_tokens: 1400,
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
      usePromptHint = true,
    } = (req.body ?? {}) as {
      audioBase64?: string;
      duration?: number;
      drop?: number;
      language?: string;
      lines?: CodeLine[];
      usePromptHint?: boolean;
    };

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

      // Hint Whisper with expected lyric vocabulary when aligning user-provided lyrics
      if (usePromptHint && Array.isArray(lines) && lines.length > 0) {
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

    const rawSegments = Array.isArray(data.segments) ? data.segments : [];
    const speechSegments = rawSegments.filter(
      (s) =>
        typeof s.start === 'number' &&
        typeof s.end === 'number' &&
        s.text &&
        (typeof s.no_speech_prob !== 'number' || s.no_speech_prob < 0.9),
    );
    const activeSegSource = speechSegments.length > 0 ? speechSegments : rawSegments;
    let segments: WhisperSegment[] = activeSegSource
      .filter((s) => typeof s.start === 'number' && typeof s.end === 'number' && s.text)
      .map((s) => ({
        text: String(s.text).trim(),
        start: Number(s.start),
        end: Number(s.end),
      }));

    const topWords = Array.isArray(data.words) ? data.words : [];
    const nestedWords = rawSegments.flatMap((s) => (Array.isArray(s.words) ? s.words : []));
    const wordSource = topWords.length > 0 ? topWords : nestedWords;
    const words: WhisperWord[] = wordSource
      .filter((w) => typeof w.start === 'number' && typeof w.end === 'number' && w.word)
      .map((w) => ({
        word: String(w.word).trim(),
        start: Number(w.start),
        end: Number(w.end),
      }));

    if (segments.length === 0 && words.length === 0 && typeof data.text === 'string' && data.text.trim()) {
      segments = [{ text: data.text.trim(), start: 0, end: duration }];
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
      // Check direct word overlap ratio; if lyrics & audio share words, deterministic DP is exact.
      const lineWords = new Set(lines.flatMap((l) => extractSpokenWords(l.code)));
      const whisperWordSet = new Set(words.flatMap((w) => extractSpokenWords(w.word)));
      let overlap = 0;
      for (const w of lineWords) {
        if (whisperWordSet.has(w)) overlap++;
      }
      const overlapRatio = lineWords.size > 0 ? overlap / lineWords.size : 0;

      let syncedLines = alignLinesToWhisperWords(lines, words, segments, duration);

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

    // No lines provided: generate poetic Python lines from Whisper word/segment timestamps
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
