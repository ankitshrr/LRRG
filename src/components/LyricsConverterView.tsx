import React, { useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Copy, Loader2, Sparkles, Upload } from 'lucide-react';
import type { CodeLine } from '../engine/videoMath';
import { convertLyricsToPythonOptions } from '../engine/lyricConverter';

function parseUploadedLyricsFile(raw: string): string {
  // Strip LRC timestamps like [00:12.34] and metadata tags like [ar:...]
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^\[(?:ar|ti|al|by|offset|length):.*\]$/i, '').replace(/\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]/g, '').trim())
    .filter(Boolean)
    .join('\n');
}

interface LyricsConverterViewProps {
  duration: number;
  drop: number;
  hasAudio?: boolean;
  isAutoSyncing?: boolean;
  initialLyrics?: string;
  onApplyToEditor: (fileName: string, lines: CodeLine[], autoSync?: boolean) => void;
}

const SAMPLE_RAW_LYRICS = `Come home to me
Rain is falling on my window
I still wait by the front door
And tonight...
If I'm missing you
I'll call one more time
While I'm wide awake
I remember you
Please come home`;

const CODE_SHAPES = [
  { meaning: 'Song title', shape: 'def come_home(you):' },
  { meaning: 'A situation', shape: 'rain = "on my window"' },
  { meaning: 'An action', shape: 'wait("by the front door")' },
  { meaning: 'A feeling or condition', shape: 'if missing(you):' },
  { meaning: 'Something that goes on', shape: 'while wide_awake:' },
  { meaning: 'Soft words, like "oh"', shape: '# and tonight...' },
  { meaning: 'The closing line', shape: 'return "come home"' },
];

export const LyricsConverterView: React.FC<LyricsConverterViewProps> = ({
  duration,
  drop,
  hasAudio = false,
  isAutoSyncing = false,
  initialLyrics,
  onApplyToEditor,
}) => {
  const [rawLyrics, setRawLyrics] = useState(initialLyrics || SAMPLE_RAW_LYRICS);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleUploadLyricFile = async (file: File) => {
    const text = await file.text();
    const cleaned = parseUploadedLyricsFile(text);
    if (cleaned) {
      setRawLyrics(cleaned);
    }
  };

  const options = useMemo(
    () => convertLyricsToPythonOptions(rawLyrics, duration, drop),
    [rawLyrics, duration, drop],
  );

  const handleCopyCode = async (idx: number, lines: CodeLine[]) => {
    const text = lines.map((l) => l.code).join('\n');
    await navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1500);
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-[#0B0E14] p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-white/[0.08]">
          <div>
            <h1 className="text-xl font-semibold text-white">Turn Lyrics into Poetic Python</h1>
            <p className="text-sm text-slate-400 mt-1">
              One sung phrase per line, kept to 35 characters or fewer so it stays readable on a phone screen.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.lrc,text/plain"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleUploadLyricFile(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-8 px-3 rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload .txt / .lrc</span>
            </button>
            <button
              type="button"
              onClick={() => setRawLyrics(SAMPLE_RAW_LYRICS)}
              className="h-8 px-3 rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs text-slate-200 cursor-pointer whitespace-nowrap"
            >
              Load Sample Lyrics
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left column: Input + Code Shapes Reference */}
          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-xl bg-[#111622] border border-white/[0.08] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <label htmlFor="raw-lyrics-input" className="text-sm font-medium text-slate-200">
                  Paste Song Lyrics
                </label>
                <span className="text-xs font-mono tabular-nums text-slate-400">
                  {rawLyrics.split(/\r?\n/).filter((l) => l.trim()).length} lines
                </span>
              </div>
              <textarea
                id="raw-lyrics-input"
                rows={10}
                value={rawLyrics}
                onChange={(e) => setRawLyrics(e.target.value)}
                placeholder="Paste one sung phrase per line..."
                className="w-full p-3 rounded-lg bg-[#0B0E14] border border-white/10 text-sm text-slate-100 leading-relaxed focus:outline-none focus:border-blue-500 resize-y"
              />
            </div>

            <div className="rounded-xl bg-[#111622] border border-white/[0.08] p-4">
              <h2 className="text-sm font-medium text-slate-200 mb-3">Lyric-to-Code Shapes</h2>
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-slate-400">
                    <th className="text-left font-medium pb-2">Lyric meaning</th>
                    <th className="text-left font-medium pb-2">Code shape</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {CODE_SHAPES.map((row) => (
                    <tr key={row.meaning}>
                      <td className="py-2 text-slate-300 pr-3">{row.meaning}</td>
                      <td className="py-2 font-mono text-sky-300">{row.shape}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right column: 2 Generated Options */}
          <div className="lg:col-span-7 space-y-4">
            {options.length === 0 ? (
              <div className="rounded-xl bg-[#111622] border border-white/[0.08] p-8 text-center text-sm text-slate-400">
                Paste at least one lyric line on the left to generate Python code options.
              </div>
            ) : (
              options.map((opt, idx) => (
                <div
                  key={opt.label}
                  className="rounded-xl bg-[#111622] border border-white/[0.08] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold text-white">{opt.label}</h2>
                      <p className="text-xs text-slate-400 mt-0.5">{opt.description}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyCode(idx, opt.lines)}
                        className="h-8 px-3 rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        {copiedIdx === idx ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy Code</span>
                          </>
                        )}
                      </button>
                      {hasAudio && (
                        <button
                          type="button"
                          disabled={isAutoSyncing}
                          onClick={() => onApplyToEditor(opt.fileName, opt.lines, true)}
                          className="h-8 px-3 rounded-md bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          {isAutoSyncing ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5" />
                          )}
                          <span>{isAutoSyncing ? 'Syncing...' : 'Auto-Sync & Use'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onApplyToEditor(opt.fileName, opt.lines, false)}
                        className={`h-8 px-3 rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                          hasAudio
                            ? 'bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-slate-100'
                            : 'bg-blue-600 hover:bg-blue-500 text-white'
                        }`}
                      >
                        <span>Use in Editor</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="rounded-lg bg-[#090D14] border border-white/[0.06] p-3 overflow-x-auto">
                    <div className="space-y-1 font-mono text-xs">
                      {opt.lines.map((line, lineIdx) => (
                        <div key={line.id} className="flex items-center justify-between gap-4">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-5 text-right text-slate-600 tabular-nums shrink-0">
                              {lineIdx + 1}
                            </span>
                            <span className="text-slate-200 whitespace-pre">
                              {line.code || ' '}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                            {line.start.toFixed(1)}s – {line.end.toFixed(1)}s
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
