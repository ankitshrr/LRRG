import type { CodeLine } from './videoMath';

export interface WhisperWord {
  word: string;
  start: number;
  end: number;
}

export interface WhisperSegment {
  text: string;
  start: number;
  end: number;
}

const PYTHON_WRAPPER_WORDS = new Set(['def', 'return', 'pass', 'none', 'true', 'false']);

/**
 * Extracts normalized spoken words from either raw lyrics or poetic Python code.
 */
export function extractSpokenWords(text: string): string[] {
  const cleaned = text
    .replace(/["'`]/g, '')
    .replace(/([a-z0-9])_([a-z0-9])/gi, '$1 $2')
    .replace(/_/g, ' ')
    .replace(/[(){}[\]:.,!?#=+*/\\-]/g, ' ')
    .toLowerCase()
    .trim();

  if (!cleaned) return [];
  const rawTokens = cleaned.split(/\s+/).filter(Boolean);
  if (rawTokens.length > 1 && PYTHON_WRAPPER_WORDS.has(rawTokens[0])) {
    rawTokens.shift();
  }
  return rawTokens;
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) dp[j] = j;
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = tmp;
    }
  }
  return dp[n];
}

const LYRIC_EQUIVALENTS: Record<string, string[]> = {
  cause: ['because', 'cos', 'cuz'],
  cos: ['because', 'cause'],
  gonna: ['going', 'gona'],
  wanna: ['want', 'wana'],
  gotta: ['got', 'gota'],
  til: ['until', 'till'],
  till: ['until', 'til'],
  ya: ['you'],
  em: ['them'],
  im: ['i', 'am', 'iam'],
  ive: ['i', 'have', 'ihave'],
  ill: ['i', 'will'],
  id: ['i', 'would'],
  youre: ['you', 'are'],
  youd: ['you', 'would'],
  youve: ['you', 'have'],
  aint: ['is', 'are', 'am', 'not'],
};

function wordSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (LYRIC_EQUIVALENTS[a]?.includes(b) || LYRIC_EQUIVALENTS[b]?.includes(a)) {
    return 0.88;
  }
  if (a.length >= 3 && b.length >= 3 && (a.startsWith(b) || b.startsWith(a))) {
    return 0.82;
  }
  const maxLen = Math.max(a.length, b.length);
  const dist = levenshtein(a, b);
  return 1 - dist / maxLen;
}

function wordMatchScore(query: string, target: string): number {
  const sim = wordSimilarity(query, target);
  if (sim >= 0.99) return 3.0;
  if (sim >= 0.72) return 2.2 * sim;
  if (sim >= 0.55 && query.length >= 4 && target.length >= 4) return 1.0 * sim;
  return -1.6;
}

export function normalizeTimestamps(lines: CodeLine[], duration: number): CodeLine[] {
  const maxDur = Math.max(1, duration);
  const result = lines.map((l) => ({ ...l }));

  // First pass: clamp non-blank lines into [0, maxDur] and ensure min width
  let prevStart = -0.05;
  let prevNonBlankIdx = -1;

  for (let i = 0; i < result.length; i++) {
    const line = result[i];
    if (!line.code.trim()) continue;

    let start = Math.max(0, Math.min(maxDur - 0.25, line.start));
    if (start <= prevStart) {
      start = Math.min(maxDur - 0.25, prevStart + 0.08);
    }

    const minLen = Math.min(0.45, Math.max(0.2, line.code.trim().length * 0.03));
    let end = Math.max(start + minLen, Math.min(maxDur, line.end));

    if (prevNonBlankIdx >= 0 && result[prevNonBlankIdx].end > start - 0.04) {
      const prev = result[prevNonBlankIdx];
      prev.end = Number(Math.max(prev.start + 0.2, start - 0.05).toFixed(2));
    }

    line.start = Number(start.toFixed(2));
    line.end = Number(end.toFixed(2));
    prevStart = line.start;
    prevNonBlankIdx = i;
  }

  // Second pass: snap blank pause lines right before the following non-blank line
  for (let i = 0; i < result.length; i++) {
    if (result[i].code.trim()) continue;
    const nextNonBlank = result.slice(i + 1).find((l) => l.code.trim().length > 0);
    const prevNonBlank = [...result.slice(0, i)].reverse().find((l) => l.code.trim().length > 0);
    const anchor = nextNonBlank
      ? Math.max(prevNonBlank ? prevNonBlank.end + 0.02 : 0, nextNonBlank.start - 0.08)
      : prevNonBlank
        ? Math.min(maxDur, prevNonBlank.end + 0.05)
        : 0;
    const t = Number(Math.max(0, Math.min(maxDur, anchor)).toFixed(2));
    result[i].start = t;
    result[i].end = t;
  }

  return result;
}

/**
 * Aligns CodeLine entries to Whisper word-level (and segment-level) timestamps using
 * monotonic dynamic programming, falling back to segment-span interpolation for
 * unmatched lines.
 */
export function alignLinesToWhisperWords(
  lines: CodeLine[],
  words: WhisperWord[],
  segments: WhisperSegment[],
  duration: number,
  matchTextOverrides?: string[],
  vocalCurve?: number[],
): CodeLine[] {
  const nonBlankEntries = lines
    .map((line, index) => {
      const matchSrc =
        matchTextOverrides && typeof matchTextOverrides[index] === 'string' && matchTextOverrides[index].trim()
          ? matchTextOverrides[index]
          : line.code;
      return {
        index,
        line,
        tokens: extractSpokenWords(matchSrc),
        charWeight: Math.max(3, line.code.trim().length),
      };
    })
    .filter((entry) => entry.line.code.trim().length > 0);

  if (nonBlankEntries.length === 0) {
    return lines.map((l) => ({ ...l }));
  }

  const rawSorted = words
    .map((w) => ({
      norm: extractSpokenWords(w.word)[0] ?? '',
      start: Math.max(0, w.start),
      end: Math.max(w.start, w.end),
    }))
    .filter((w) => w.norm.length > 0)
    .sort((a, b) => a.start - b.start);

  const cleanWords = rawSorted.map((w, idx) => {
    const next = rawSorted[idx + 1];
    const hasImmediateNextWord = Boolean(next && next.start - w.end <= 0.15);
    // Only trim over-long leading pauses on words leading directly into the next word (e.g. "And: 6.40..8.62 -> I'm: 8.62");
    // keep true start of held final notes (e.g. "stay: 2.90..4.50" before a break).
    const trimmedStart =
      hasImmediateNextWord && w.end - w.start > 0.85
        ? Math.max(w.start, w.end - 0.5)
        : w.start;
    return {
      norm: w.norm,
      start: trimmedStart,
      end: w.end,
    };
  });

  // Build flat query token list
  const flatTokens: Array<{ entryPos: number; token: string }> = [];
  nonBlankEntries.forEach((entry, entryPos) => {
    entry.tokens.forEach((token) => {
      flatTokens.push({ entryPos, token });
    });
  });

  const M = flatTokens.length;
  const N = cleanWords.length;

  // Map each non-blank entry to matched Whisper word indices
  const matchedWordsPerEntry: number[][] = nonBlankEntries.map(() => []);

  if (M > 0 && N > 0) {
    const GAP_QUERY = -0.48; // skip a query token (e.g. Python keyword not sung)
    const GAP_WORD = -0.35; // avoid jumping far across pauses to steal common words

    const cols = N + 1;
    const dp = new Float32Array((M + 1) * cols);
    const trace = new Uint8Array((M + 1) * cols); // 1=diag, 2=up(skip query), 3=left(skip word)

    for (let i = 1; i <= M; i++) {
      dp[i * cols] = dp[(i - 1) * cols] + GAP_QUERY;
      trace[i * cols] = 2;
    }
    for (let j = 1; j <= N; j++) {
      dp[j] = 0; // free leading skip in audio before lyrics begin
      trace[j] = 3;
    }

    for (let i = 1; i <= M; i++) {
      const qTok = flatTokens[i - 1].token;
      for (let j = 1; j <= N; j++) {
        const wTok = cleanWords[j - 1].norm;
        const diag = dp[(i - 1) * cols + (j - 1)] + wordMatchScore(qTok, wTok);
        const up = dp[(i - 1) * cols + j] + GAP_QUERY;
        // Free trailing skip on last row
        const left = dp[i * cols + (j - 1)] + (i === M ? 0 : GAP_WORD);

        let best = diag;
        let dir = 1;
        if (up > best) {
          best = up;
          dir = 2;
        }
        if (left > best) {
          best = left;
          dir = 3;
        }
        dp[i * cols + j] = best;
        trace[i * cols + j] = dir;
      }
    }

    let i = M;
    let j = N;
    while (i > 0 && j > 0) {
      const dir = trace[i * cols + j];
      if (dir === 1) {
        const sim = wordSimilarity(flatTokens[i - 1].token, cleanWords[j - 1].norm);
        if (sim >= 0.55) {
          matchedWordsPerEntry[flatTokens[i - 1].entryPos].push(j - 1);
        }
        i--;
        j--;
      } else if (dir === 2) {
        i--;
      } else {
        j--;
      }
    }
  }

  // Convert matched word clusters into anchor spans (picking densest cluster to reject stray outliers)
  type Anchor = { start: number; end: number } | null;
  const anchors: Anchor[] = matchedWordsPerEntry.map((indices, entryPos) => {
    if (indices.length === 0) return null;
    const sorted = [...indices].sort((a, b) => a - b);

    // Reject single-word accidental match when line has 4+ tokens unless high-confidence content word
    const tokenCount = nonBlankEntries[entryPos].tokens.length;
    if (sorted.length === 1 && tokenCount >= 4) {
      const only = cleanWords[sorted[0]];
      const sim = Math.max(
        ...nonBlankEntries[entryPos].tokens.map((t) => wordSimilarity(t, only.norm)),
      );
      if (sim < 0.85 || only.norm.length <= 2) return null;
    }

    const maxExpectedSpan = Math.max(2.6, tokenCount * 0.72);
    let bestLeft = 0;
    let bestRight = sorted.length - 1;

    if (cleanWords[sorted[bestRight]].end - cleanWords[sorted[bestLeft]].start > maxExpectedSpan) {
      let bestCount = -1;
      let bestSpan = Infinity;
      for (let l = 0; l < sorted.length; l++) {
        for (let r = l; r < sorted.length; r++) {
          const span = cleanWords[sorted[r]].end - cleanWords[sorted[l]].start;
          if (span > maxExpectedSpan) break;
          const count = r - l + 1;
          if (count > bestCount || (count === bestCount && span < bestSpan)) {
            bestCount = count;
            bestSpan = span;
            bestLeft = l;
            bestRight = r;
          }
        }
      }
    }

    const first = cleanWords[sorted[bestLeft]];
    const last = cleanWords[sorted[bestRight]];
    // Lead slightly (-0.05s) on acoustic onset so the first visible letter appears on the sung syllable
    const start = Math.max(0, first.start - 0.05);
    // Cap held final vowel/vibrato (> 0.55s) so typing completes on the word rather than trailing 1.5s late
    const effectiveLastEnd =
      last.end - last.start > 0.55
        ? Math.min(last.end, last.start + 0.45)
        : last.end;
    const minVisibleDur = Math.min(1.4, Math.max(0.45, nonBlankEntries[entryPos].charWeight * 0.04));
    const end = Math.max(effectiveLastEnd, start + minVisibleDur);
    return { start, end };
  });

  // Determine overall active vocal window — prefer exact first word onset over Whisper segment padding
  const segStart =
    cleanWords.length > 0
      ? Math.max(
          0,
          (segments.length > 0 ? Math.max(segments[0].start, cleanWords[0].start) : cleanWords[0].start) -
            0.05,
        )
      : segments.length > 0
        ? Math.max(0, segments[0].start)
        : 0;
  const segEnd =
    cleanWords.length > 0
      ? Math.min(duration, cleanWords[cleanWords.length - 1].end)
      : segments.length > 0
        ? Math.min(duration, segments[segments.length - 1].end)
        : duration;
  const windowStart = Math.min(duration - 0.5, Math.max(0, segStart));
  const windowEnd = Math.max(windowStart + 1, Math.min(duration, segEnd || duration));

  // Ensure line 0 locks cleanly onto the first real sung word onset when unanchored
  if (anchors[0] === null && cleanWords.length > 0) {
    const firstWordStart = Math.max(0, cleanWords[0].start - 0.05);
    const nextAnchorStart = anchors.find((a, i) => i > 0 && a !== null)?.start;
    const estEnd = nextAnchorStart
      ? Math.min(nextAnchorStart - 0.08, firstWordStart + 2.4)
      : Math.min(duration, firstWordStart + 1.8);
    if (estEnd > firstWordStart + 0.3) {
      anchors[0] = { start: firstWordStart, end: estEnd };
    }
  }

  // Fill any unanchored runs smoothly between nearest anchors (or active vocal window)
  const resolved: Array<{ start: number; end: number }> = anchors.map((a) =>
    a ? { ...a } : { start: 0, end: 0 },
  );

  let idx = 0;
  while (idx < nonBlankEntries.length) {
    if (anchors[idx] !== null) {
      idx++;
      continue;
    }
    const runStart = idx;
    while (idx < nonBlankEntries.length && anchors[idx] === null) {
      idx++;
    }
    const runEnd = idx; // exclusive

    const leftBound =
      runStart > 0 ? Math.min(duration - 0.5, resolved[runStart - 1].end + 0.08) : windowStart;
    const rightBound =
      runEnd < nonBlankEntries.length && anchors[runEnd] !== null
        ? Math.max(leftBound + 0.4, anchors[runEnd]!.start - 0.08)
        : Math.max(leftBound + 0.5, windowEnd);

    const totalWeight = nonBlankEntries
      .slice(runStart, runEnd)
      .reduce((sum, e) => sum + e.charWeight, 0);

    // If vocalCurve is provided, skip leading instrumental silence in [leftBound, rightBound]
    let activeStart = leftBound;
    if (Array.isArray(vocalCurve) && vocalCurve.length >= 10) {
      const sortedV = [...vocalCurve].sort((a, b) => a - b);
      const floor = sortedV[Math.floor(sortedV.length * 0.2)];
      const p75 = sortedV[Math.floor(sortedV.length * 0.75)] ?? sortedV[sortedV.length - 1] ?? 1;
      const vThresh = Math.max(0.12, floor * 1.4, p75 * 0.3);
      const bin0 = Math.max(0, Math.floor(leftBound * 10));
      const bin1 = Math.min(vocalCurve.length - 1, Math.floor((rightBound - 0.3) * 10));
      for (let b = bin0; b <= bin1; b++) {
        if (vocalCurve[b] >= vThresh) {
          activeStart = Math.max(leftBound, b * 0.1);
          break;
        }
      }
    }

    let cursor = activeStart;
    const span = Math.max(0.4, rightBound - activeStart);
    for (let k = runStart; k < runEnd; k++) {
      const share = (nonBlankEntries[k].charWeight / Math.max(1, totalWeight)) * span;
      const lineStart = cursor;
      const lineEnd = cursor + Math.max(0.28, share * 0.86);
      resolved[k] = { start: lineStart, end: lineEnd };
      cursor += share;
    }
  }

  const updated = lines.map((l) => ({ ...l }));
  nonBlankEntries.forEach((entry, entryPos) => {
    updated[entry.index].start = resolved[entryPos].start;
    updated[entry.index].end = resolved[entryPos].end;
  });

  return normalizeTimestamps(updated, duration);
}

/**
 * Local fallback when speech-to-text is unavailable: detects active vocal islands
 * from the vocal energy curve (0.1s per sample) and distributes lines strictly inside
 * active singing windows so instrumental breaks stay paused.
 */
export function alignLinesToVocalEnergy(
  lines: CodeLine[],
  vocalCurve: number[],
  duration: number,
): CodeLine[] {
  const nonBlankEntries = lines
    .map((line, index) => ({
      index,
      line,
      weight: Math.max(4, line.code.trim().length),
    }))
    .filter((entry) => entry.line.code.trim().length > 0);

  if (nonBlankEntries.length === 0) {
    return lines.map((l) => ({ ...l }));
  }

  // Build active vocal islands from vocalCurve (10 Hz -> 0.1s per bin)
  const islands: Array<{ start: number; end: number }> = [];
  if (vocalCurve.length >= 10) {
    const sorted = [...vocalCurve].sort((a, b) => a - b);
    const floor = sorted[Math.floor(sorted.length * 0.2)];
    const p75 = sorted[Math.floor(sorted.length * 0.75)] ?? sorted[sorted.length - 1] ?? 1;
    const threshold = Math.max(0.14, floor * 1.45, p75 * 0.35);

    let inIsland = false;
    let islandStart = 0;
    for (let i = 0; i < vocalCurve.length; i++) {
      const active = vocalCurve[i] >= threshold;
      if (active && !inIsland) {
        inIsland = true;
        islandStart = i * 0.1;
      } else if (!active && inIsland) {
        inIsland = false;
        islands.push({ start: islandStart, end: i * 0.1 });
      }
    }
    if (inIsland) {
      islands.push({ start: islandStart, end: Math.min(duration - 0.1, vocalCurve.length * 0.1) });
    }
  }

  // Merge islands separated by short breaths (< 0.7s) and drop tiny spikes (< 0.35s)
  const merged: Array<{ start: number; end: number }> = [];
  for (const isl of islands) {
    const prev = merged[merged.length - 1];
    if (prev && isl.start - prev.end < 0.7) {
      prev.end = isl.end;
    } else {
      merged.push({ ...isl });
    }
  }
  const activeRegions = merged.filter((r) => r.end - r.start >= 0.35);

  if (activeRegions.length === 0) {
    activeRegions.push({ start: 0, end: Math.max(1, duration - 0.3) });
  }

  const totalSpan = activeRegions.reduce((sum, r) => sum + (r.end - r.start), 0);
  const totalWeight = nonBlankEntries.reduce((sum, e) => sum + e.weight, 0);

  const updated = lines.map((l) => ({ ...l }));
  let regionIdx = 0;
  let cursor = activeRegions[0].start;

  for (const entry of nonBlankEntries) {
    const targetDur = Math.max(0.32, (entry.weight / totalWeight) * totalSpan);
    while (
      regionIdx < activeRegions.length - 1 &&
      activeRegions[regionIdx].end - cursor < Math.min(0.35, targetDur * 0.5)
    ) {
      regionIdx++;
      cursor = activeRegions[regionIdx].start;
    }
    const region = activeRegions[regionIdx];
    const avail = Math.max(0.3, region.end - cursor);
    const slice = Math.min(avail, targetDur);
    updated[entry.index].start = cursor;
    updated[entry.index].end = cursor + Math.max(0.28, slice * 0.85);
    cursor += slice;
  }

  return normalizeTimestamps(updated, duration);
}
