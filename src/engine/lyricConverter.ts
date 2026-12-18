import type { CodeLine } from './videoMath';

export interface ConvertedOption {
  label: string;
  description: string;
  fileName: string;
  lines: CodeLine[];
}

export function parseManualLyricsText(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/^\[(?:ar|ti|al|by|offset|length):.*\]$/i, '')
        .replace(/\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]/g, '')
        .trim(),
    )
    .filter((line) => line.length > 0);
}

/**
 * Splits a long plain lyric line into balanced <= ~28-char sung sub-phrases
 * so no lyrics are chopped or dropped when formatting as Python code.
 */
export function splitBalancedLyricLine(raw: string, maxChars = 28): string[] {
  const clean = raw.trim();
  if (!clean) return [];
  // Keep already-formatted Python lines untouched
  if (/^(def |if |elif |else:|while |for |return |#)/.test(clean) || /^[a-z0-9_]+\s*=\s*["']/i.test(clean)) {
    return [clean];
  }
  if (clean.length <= maxChars) return [clean];

  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length <= 2) return [clean];

  const numParts = Math.max(2, Math.ceil(clean.length / maxChars));
  const targetChars = Math.ceil(clean.length / numParts);
  const parts: string[] = [];
  let buf: string[] = [];

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const remaining = words.length - i;
    const candidate = [...buf, w].join(' ');
    const wouldLeaveTinyTail = remaining === 2 && candidate.length <= maxChars + 4;
    if (
      buf.length >= 2 &&
      !wouldLeaveTinyTail &&
      (candidate.length > maxChars || (buf.join(' ').length >= targetChars && remaining >= 2))
    ) {
      parts.push(buf.join(' '));
      buf = [w];
    } else {
      buf.push(w);
    }
  }
  if (buf.length > 0) parts.push(buf.join(' '));
  return parts;
}

export function convertManualLinesToPythonLines(
  rawLines: string[],
  duration: number,
  drop: number,
): { fileName: string; lines: CodeLine[]; matchTexts: string[] } {
  const expanded = rawLines.flatMap((l) => splitBalancedLyricLine(l));
  const cleanRaw = expanded.map((l) => l.trim()).filter(Boolean);
  if (cleanRaw.length === 0) {
    return { fileName: 'song_lyrics.py', lines: [], matchTexts: [] };
  }
  const baseName = sanitizeIdentifier(cleanRaw[0], 'song_lyrics') + '.py';
  const total = cleanRaw.length;
  const usableDuration = Math.max(4, duration - 0.6);
  const weights = cleanRaw.map((l) => Math.max(6, l.length));
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);

  const lines: CodeLine[] = [];
  let cursor = 0;
  let prevStart = 0;
  cleanRaw.forEach((raw, idx) => {
    const slice = (weights[idx] / totalWeight) * usableDuration;
    const start = Number(cursor.toFixed(2));
    const end = Number(Math.min(duration - 0.1, start + Math.max(0.35, slice * 0.85)).toFixed(2));
    const isAlreadyPy =
      /^(def |if |elif |else:|while |for |return |#)/.test(raw) ||
      /^[a-z0-9_]+\s*=\s*["']/i.test(raw);
    const code = isAlreadyPy ? raw.slice(0, 35) : transformPhrase(raw, idx, total, 'expressive');

    if (idx > 0 && start >= drop && prevStart < drop && lines[lines.length - 1]?.code !== '') {
      const gapT = Number(Math.max(0, start - 0.1).toFixed(2));
      lines.push({
        id: `manual-gap-${idx}`,
        code: '',
        start: gapT,
        end: gapT,
      });
    }

    lines.push({
      id: `manual-${idx}`,
      code,
      start,
      end: Math.max(start + 0.25, end),
    });
    prevStart = start;
    cursor += slice;
  });

  return { fileName: baseName, lines, matchTexts: cleanRaw };
}

function sanitizeIdentifier(raw: string, fallback = 'feeling'): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .join('_');
  if (!cleaned || /^\d/.test(cleaned)) return fallback;
  return cleaned;
}

function trimAtWordBoundary(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  const slice = text.slice(0, maxLen).trimEnd();
  const lastSpace = slice.lastIndexOf(' ');
  if (lastSpace > Math.floor(maxLen * 0.45)) {
    return slice.slice(0, lastSpace).trimEnd();
  }
  return slice;
}

function truncateLine(text: string, maxLen = 35): string {
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen).trimEnd();
}

function stripQuotes(text: string): string {
  return text.replace(/["']/g, '').trim();
}

function transformPhrase(
  raw: string,
  index: number,
  total: number,
  variant: 'expressive' | 'minimal',
): string {
  const line = stripQuotes(raw);
  const lower = line.toLowerCase();

  if (index === 0) {
    const fnName = sanitizeIdentifier(line, '__fallback__');
    if (fnName === '__fallback__') {
      const shortVal = line.length > 26 ? line.slice(0, 25).trimEnd() : line;
      return truncateLine(`sing("${shortVal}")`, 35);
    }
    const param = lower.includes('you') ? 'you' : lower.includes('me') ? 'me' : 'night';
    return truncateLine(`def ${fnName}(${param}):`, 35);
  }

  if (index === total - 1) {
    const shortVal = trimAtWordBoundary(line, 21);
    return truncateLine(`    return "${shortVal}"`, 35);
  }

  if (
    /^(oh+|ah+|ooh+|yeah+|mm+|hmm+|uh+|la+|na+)\b/i.test(lower) ||
    line.endsWith('...') ||
    line.startsWith('(')
  ) {
    return truncateLine(`    # ${line.replace(/[()]/g, '')}`, 35);
  }

  if (/^(if|when|whenever|even if|cause if)\b/i.test(lower)) {
    const rest = line.replace(/^(if|when|whenever|even if|cause if)\s+/i, '');
    const fn = sanitizeIdentifier(rest, 'feel');
    const arg = rest.toLowerCase().includes('you') ? 'you' : '';
    if (variant === 'expressive') {
      return truncateLine(`    if ${fn}(${arg}):`, 35);
    }
    return truncateLine(`    if ${fn}:`, 35);
  }

  if (/^(while|still|keep|always|every|until|all night)\b/i.test(lower)) {
    const rest = line.replace(/^(while|still|always|until)\s+/i, '');
    const state = sanitizeIdentifier(rest, 'awake');
    return truncateLine(`    while ${state}:`, 35);
  }

  const words = line.split(/\s+/).filter(Boolean);
  const firstWord = sanitizeIdentifier(words[0] || 'hold', 'hold');
  const restWords = words.slice(1).join(' ');

  if (variant === 'expressive' && words.length >= 2) {
    const maxQuoted = Math.max(8, 35 - 4 - firstWord.length - 4);
    const quoted = trimAtWordBoundary(restWords, maxQuoted);
    return truncateLine(`    ${firstWord}("${quoted}")`, 35);
  }

  if (words.length >= 3) {
    const val = words.slice(1).join(' ');
    const maxQuoted = Math.max(8, 35 - 4 - firstWord.length - 5);
    const trimmedVal = trimAtWordBoundary(val, maxQuoted);
    return truncateLine(`    ${firstWord} = "${trimmedVal}"`, 35);
  }

  return truncateLine(`    remember("${line}")`, 35);
}

export interface TimedPhrase {
  text: string;
  start: number;
  end: number;
}

/**
 * Splits Whisper word/segment output into balanced sung phrases (<= ~30 chars)
 * aligned to segment boundaries and word-level start/end timestamps.
 */
export function buildTimedPhrases(
  segments: Array<{ text: string; start: number; end: number }>,
  words: Array<{ word: string; start: number; end: number }> | undefined,
  duration: number,
  drop: number,
): TimedPhrase[] {
  const phrases: TimedPhrase[] = [];

  const sortedWords = Array.isArray(words)
    ? [...words]
        .filter((w) => w.word && w.word.trim().length > 0 && w.start >= 0 && w.start < duration)
        .sort((a, b) => a.start - b.start)
    : [];

  const chunkWordGroup = (group: typeof sortedWords) => {
    if (group.length === 0) return;

    let buf: typeof sortedWords = [];
    const flush = () => {
      if (buf.length === 0) return;
      const text = buf.map((w) => w.word.trim()).join(' ').trim();
      if (text) {
        const firstW = buf[0];
        const lastW = buf[buf.length - 1];
        // Cap held final vowel/vibrato (> 0.55s) so typing finishes right as the final word is sung
        const rawEnd =
          lastW.end - lastW.start > 0.55
            ? Math.min(lastW.end, lastW.start + 0.45)
            : lastW.end;
        phrases.push({
          text,
          start: Math.max(0, Number(firstW.start.toFixed(2))),
          end: Math.min(
            duration,
            Math.max(firstW.start + 0.28, Number(rawEnd.toFixed(2))),
          ),
        });
      }
      buf = [];
    };

    for (let i = 0; i < group.length; i++) {
      const w = group[i];
      const prev = buf[buf.length - 1];
      const remaining = group.length - i;
      const nextText = [...buf, w].map((x) => x.word.trim()).join(' ');
      const gap = prev ? w.start - prev.end : 0;
      const crossedDrop = prev ? prev.start < drop && w.start >= drop : false;
      const endsSentence = prev ? /[.!?,;]$/.test(prev.word.trim()) && buf.length >= 2 : false;
      const tooLong = buf.length >= 2 && (nextText.length > 30 || buf.length >= 6);
      // Avoid leaving a single orphan word at the end of a segment unless gap/drop forces a break
      const wouldLeaveOrphan = remaining === 1 && nextText.length <= 36 && gap < 0.45 && !crossedDrop;

      if (
        buf.length > 0 &&
        !wouldLeaveOrphan &&
        (gap >= 0.42 || crossedDrop || endsSentence || tooLong)
      ) {
        flush();
      }
      buf.push(w);
    }
    flush();
  };

  if (sortedWords.length > 0) {
    const validSegs = segments
      .filter((s) => s.text && s.text.trim().length > 0 && s.start < duration)
      .sort((a, b) => a.start - b.start);

    if (validSegs.length > 1) {
      let wIdx = 0;
      for (let sIdx = 0; sIdx < validSegs.length; sIdx++) {
        const seg = validSegs[sIdx];
        const nextSegStart = sIdx + 1 < validSegs.length ? validSegs[sIdx + 1].start : Infinity;
        const boundary = Math.min(seg.end + 0.12, (seg.end + nextSegStart) / 2);
        const segWords: typeof sortedWords = [];
        while (wIdx < sortedWords.length && sortedWords[wIdx].start <= boundary) {
          segWords.push(sortedWords[wIdx]);
          wIdx++;
        }
        chunkWordGroup(segWords);
      }
      if (wIdx < sortedWords.length) {
        chunkWordGroup(sortedWords.slice(wIdx));
      }
    } else {
      chunkWordGroup(sortedWords);
    }
  }

  if (phrases.length === 0) {
    for (const s of segments) {
      const text = s.text.trim();
      if (!text || s.start >= duration) continue;
      // Split long fallback segments without word timestamps into balanced chunks
      const segWords = text.split(/\s+/).filter(Boolean);
      const start = Math.max(0, s.start);
      const end = Math.min(duration, Math.max(start + 0.4, s.end));
      if (segWords.length <= 6 && text.length <= 32) {
        phrases.push({
          text,
          start: Number(start.toFixed(2)),
          end: Number(end.toFixed(2)),
        });
      } else {
        const numChunks = Math.max(2, Math.ceil(segWords.length / 5));
        const chunkLen = Math.ceil(segWords.length / numChunks);
        const span = end - start;
        for (let c = 0; c < numChunks; c++) {
          const part = segWords.slice(c * chunkLen, (c + 1) * chunkLen).join(' ');
          if (!part) continue;
          const pStart = start + (c / numChunks) * span;
          const pEnd = start + ((c + 1) / numChunks) * span;
          phrases.push({
            text: part,
            start: Number(pStart.toFixed(2)),
            end: Number(Math.max(pStart + 0.3, pEnd - 0.05).toFixed(2)),
          });
        }
      }
    }
  }

  // Enforce non-overlapping monotonic boundaries
  const clean = phrases.filter((s) => s.start < duration && s.text.length > 0);
  for (let i = 1; i < clean.length; i++) {
    if (clean[i].start < clean[i - 1].start + 0.1) {
      clean[i].start = Number(Math.min(duration - 0.2, clean[i - 1].start + 0.1).toFixed(2));
    }
    if (clean[i - 1].end > clean[i].start - 0.04) {
      clean[i - 1].end = Number(
        Math.max(clean[i - 1].start + 0.2, clean[i].start - 0.04).toFixed(2),
      );
    }
    clean[i].end = Number(
      Math.min(duration, Math.max(clean[i].start + 0.25, clean[i].end)).toFixed(2),
    );
  }
  return clean;
}

export function convertTimedPhrasesToPython(
  phrases: TimedPhrase[],
  duration: number,
  drop: number,
): { fileName: string; lines: CodeLine[] } {
  const clean = phrases.filter((s) => s.start < duration && s.text.trim().length > 0);
  if (clean.length === 0) {
    return { fileName: 'song_lyrics.py', lines: [] };
  }

  const fileName = sanitizeIdentifier(clean[0].text, 'song_lyrics') + '.py';
  const lines: CodeLine[] = [];

  clean.forEach((seg, idx) => {
    if (
      idx > 0 &&
      seg.start >= drop &&
      clean[idx - 1].start < drop &&
      lines[lines.length - 1]?.code !== ''
    ) {
      const gapT = Number(Math.max(0, seg.start - 0.1).toFixed(2));
      lines.push({
        id: `whisper-gap-${idx}`,
        code: '',
        start: gapT,
        end: gapT,
      });
    }

    lines.push({
      id: `whisper-${idx}`,
      code: transformPhrase(seg.text, idx, clean.length, 'expressive'),
      start: seg.start,
      end: Math.min(duration, Math.max(seg.start + 0.3, seg.end)),
    });
  });

  return { fileName, lines };
}

export function convertTimedSegmentsToPython(
  segments: Array<{ text: string; start: number; end: number }>,
  duration: number,
  drop: number,
  words?: Array<{ word: string; start: number; end: number }>,
): { fileName: string; lines: CodeLine[] } {
  const clean = buildTimedPhrases(segments, words, duration, drop);
  return convertTimedPhrasesToPython(clean, duration, drop);
}

/**
 * Generates 2 poetic Python options from raw lyrics:
 * <= 35 characters per line, def/if/while/#/return mapping, weighted by line length across duration.
 */
export function convertLyricsToPythonOptions(
  rawLyrics: string,
  duration: number,
  drop: number,
): ConvertedOption[] {
  const rawLines = rawLyrics
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (rawLines.length === 0) {
    return [];
  }

  const baseName = sanitizeIdentifier(rawLines[0], 'song_lyrics') + '.py';

  const buildOption = (
    variant: 'expressive' | 'minimal',
    label: string,
    description: string,
  ): ConvertedOption => {
    const total = rawLines.length;
    const usableDuration = Math.max(4, duration - 0.6);
    const weights = rawLines.map((l) => Math.max(6, l.length));
    const totalWeight = weights.reduce((sum, w) => sum + w, 0);

    const lines: CodeLine[] = [];
    let cursor = 0;
    let prevStart = 0;
    rawLines.forEach((raw, idx) => {
      const slice = (weights[idx] / totalWeight) * usableDuration;
      const start = Number(cursor.toFixed(2));
      const end = Number(Math.min(duration - 0.1, start + Math.max(0.35, slice * 0.85)).toFixed(2));
      const code = transformPhrase(raw, idx, total, variant);

      if (idx > 0 && start >= drop && prevStart < drop && lines[lines.length - 1]?.code !== '') {
        const gapT = Number(Math.max(0, start - 0.1).toFixed(2));
        lines.push({
          id: `conv-${variant}-gap-${idx}`,
          code: '',
          start: gapT,
          end: gapT,
        });
      }

      lines.push({
        id: `conv-${variant}-${idx}`,
        code,
        start,
        end: Math.max(start + 0.25, end),
      });
      prevStart = start;
      cursor += slice;
    });

    return {
      label,
      description,
      fileName: baseName,
      lines,
    };
  };

  return [
    buildOption(
      'expressive',
      'Option 1 · Poetic Functions',
      'Uses function calls and active verbs for sung phrases, keeping word order intact.',
    ),
    buildOption(
      'minimal',
      'Option 2 · Variable State',
      'Balances variable assignments with conditions for slower, atmospheric vocals.',
    ),
  ];
}
