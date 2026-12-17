import React, { useState } from 'react';
import { IndentDecrease, IndentIncrease, Play, Plus, Sparkles, Timer, Trash2 } from 'lucide-react';
import type { CodeLine } from '../engine/videoMath';

interface CodeTimingPanelProps {
  lines: CodeLine[];
  rawLyrics: string;
  activeLineIndex: number;
  isTapSyncing: boolean;
  tapSyncIndex: number;
  isConvertingAi: boolean;
  aiError: string | null;
  onRawLyricsChange: (val: string) => void;
  onConvertLyricsAi: () => Promise<void>;
  onUpdateLine: (id: string, patch: Partial<CodeLine>) => void;
  onAddLine: () => void;
  onDeleteLine: (id: string) => void;
  onSeekAndPlay: (time: number) => void;
  onToggleTapSync: () => void;
  onStampTapSync: () => void;
}

export const CodeTimingPanel: React.FC<CodeTimingPanelProps> = ({
  lines,
  rawLyrics,
  activeLineIndex,
  isTapSyncing,
  tapSyncIndex,
  isConvertingAi,
  aiError,
  onRawLyricsChange,
  onConvertLyricsAi,
  onUpdateLine,
  onAddLine,
  onDeleteLine,
  onSeekAndPlay,
  onToggleTapSync,
  onStampTapSync,
}) => {
  const [showLyricsBox, setShowLyricsBox] = useState(true);

  const adjustIndent = (line: CodeLine, delta: number) => {
    if (delta > 0) {
      onUpdateLine(line.id, { code: '    ' + line.code });
    } else if (line.code.startsWith('    ')) {
      onUpdateLine(line.id, { code: line.code.slice(4) });
    } else {
      onUpdateLine(line.id, { code: line.code.trimStart() });
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Step 2: Lyrics to Poetic Python via Gemini */}
      <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/60">
        <div className="flex items-center justify-between gap-3 mb-2">
          <label
            htmlFor="raw-lyrics-input"
            className="text-sm font-semibold text-[#0B2A5B]"
          >
            Paste song lyrics (15–30s clip)
          </label>
          <button
            type="button"
            onClick={() => setShowLyricsBox((v) => !v)}
            className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            {showLyricsBox ? 'Hide' : 'Show'}
          </button>
        </div>

        {showLyricsBox && (
          <>
            <textarea
              id="raw-lyrics-input"
              rows={3}
              value={rawLyrics}
              onChange={(e) => onRawLyricsChange(e.target.value)}
              placeholder="Paste 15–30 seconds of song lyrics here..."
              className="w-full p-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0062E6] resize-y"
            />
            <div className="flex flex-wrap items-center justify-between gap-3 mt-3">
              <span className="text-xs text-slate-500">
                Rule: 1 phrase = 1 line · max 35 chars · def, if, while, #, return
              </span>
              <button
                type="button"
                disabled={isConvertingAi}
                onClick={onConvertLyricsAi}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0062E6] hover:bg-[#0050BD] disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isConvertingAi ? 'Generating Python...' : 'Turn Lyrics into Python'}</span>
              </button>
            </div>
          </>
        )}

        {aiError && (
          <div
            role="alert"
            className="mt-3 p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg"
          >
            {aiError}
          </div>
        )}
      </div>

      {/* Tap-to-Sync Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div>
          <h3 className="text-sm font-semibold text-[#0B2A5B]">Code Lines &amp; Vocal Timestamps</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {isTapSyncing
              ? `Press Spacebar as each sung phrase starts (${Math.min(tapSyncIndex + 1, lines.length)}/${lines.length})`
              : 'Lines over 35 chars are flagged so lyrics stay crisp inside VS Code on phones.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleTapSync}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              isTapSyncing
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Timer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isTapSyncing ? 'Stop Tap-Sync' : 'Tap-Sync (Spacebar)'}</span>
          </button>

          {isTapSyncing && (
            <button
              type="button"
              onClick={onStampTapSync}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0062E6] hover:bg-[#0050BD] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Stamp Next Line
            </button>
          )}

          <button
            type="button"
            onClick={onAddLine}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0B2A5B] hover:bg-[#133C7E] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Line</span>
          </button>
        </div>
      </div>

      {/* Lines Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
              <th className="py-2 pr-2 w-8">#</th>
              <th className="py-2 pr-3">Python Line</th>
              <th className="py-2 pr-2 w-24">Start (s)</th>
              <th className="py-2 pr-2 w-24">End (s)</th>
              <th className="py-2 text-right w-28">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {lines.map((line, idx) => {
              const isCurrent = idx === activeLineIndex;
              const isTapTarget = isTapSyncing && idx === tapSyncIndex;
              const tooLong = line.code.length > 35;

              return (
                <tr
                  key={line.id}
                  className={
                    isTapTarget
                      ? 'bg-amber-50/70'
                      : isCurrent
                        ? 'bg-blue-50/50'
                        : 'hover:bg-slate-50/70'
                  }
                >
                  <td className="py-2 pr-2 text-xs font-mono text-slate-400 tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="py-2 pr-3">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        aria-label={`Line ${idx + 1} code`}
                        value={line.code}
                        onChange={(e) => onUpdateLine(line.id, { code: e.target.value })}
                        placeholder="(blank line)"
                        className={`w-full min-w-[200px] px-2.5 py-1.5 text-xs font-mono bg-white border rounded-md focus:outline-none focus:border-[#0062E6] ${
                          tooLong ? 'border-amber-400' : 'border-slate-200'
                        }`}
                      />
                      <span
                        title="Character count (35 max recommended)"
                        className={`text-[11px] font-mono tabular-nums w-7 text-right shrink-0 ${
                          tooLong ? 'text-amber-700 font-semibold' : 'text-slate-400'
                        }`}
                      >
                        {line.code.length}
                      </span>
                    </div>
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      type="number"
                      aria-label={`Line ${idx + 1} start seconds`}
                      step={0.1}
                      min={0}
                      value={line.start}
                      onChange={(e) =>
                        onUpdateLine(line.id, { start: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="w-20 px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#0062E6]"
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      type="number"
                      aria-label={`Line ${idx + 1} end seconds`}
                      step={0.1}
                      min={0}
                      value={line.end}
                      onChange={(e) =>
                        onUpdateLine(line.id, { end: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="w-20 px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#0062E6]"
                    />
                  </td>
                  <td className="py-2 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Decrease indent on line ${idx + 1}`}
                        onClick={() => adjustIndent(line, -1)}
                        className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100 cursor-pointer"
                      >
                        <IndentDecrease className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Increase indent on line ${idx + 1}`}
                        onClick={() => adjustIndent(line, 1)}
                        className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100 cursor-pointer"
                      >
                        <IndentIncrease className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Play from line ${idx + 1}`}
                        onClick={() => onSeekAndPlay(line.start)}
                        className="p-1.5 text-[#0062E6] hover:text-[#0050BD] rounded hover:bg-blue-50 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete line ${idx + 1}`}
                        disabled={lines.length <= 1}
                        onClick={() => onDeleteLine(line.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30 rounded hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
