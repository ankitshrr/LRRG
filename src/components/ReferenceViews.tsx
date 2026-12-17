import React, { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import {
  LYRIC_MAPPING_RULES,
  MOTION_DICTIONARY,
  PROMPT_LIBRARY,
} from '../data/presets';
import { generateRemotionFiles, type RemotionFileBundle, type VideoProject } from '../engine/videoMath';
import { buildZipArchive } from '../engine/zipBuilder';

interface ReferenceViewsProps {
  section: 'prompts' | 'template' | 'workflow';
  project: VideoProject;
}

const WORKFLOW_STEPS = [
  {
    num: '01',
    title: 'Pick a song & reference',
    desc: 'Trim a 15–30 second clip with two clear moods: quiet first, then the bass drop.',
  },
  {
    num: '02',
    title: 'Turn lyrics into Python code',
    desc: 'Keep one sung phrase per line (max 35 chars). Use def, if/while, # comments, and return.',
  },
  {
    num: '03',
    title: 'Time every word',
    desc: 'Use faster-whisper (scripts/words.py), AI audio timing, or Tap-Sync right inside the Studio.',
  },
  {
    num: '04',
    title: 'Pick a VS Code scene & camera preset',
    desc: 'Choose an authentic VS Code window, backdrop, and viral camera preset with smooth ease in-out curves.',
  },
  {
    num: '05',
    title: 'Revise one issue at a time',
    desc: 'State the exact seconds, what went wrong, and what to keep unchanged.',
  },
  {
    num: '06',
    title: 'Render & verify on mobile',
    desc: 'Check Phone Safe Zones so TikTok or Reels buttons never cover your closing lines.',
  },
];

const PRE_POST_CHECKS = [
  'Typing matches the vocals from start to finish.',
  'Theme switches from light to dark right on the bass drop.',
  'All text is readable inside the VS Code window on a phone without zooming in.',
  'No important text sits behind app buttons (bottom and right edges).',
  'The very first second shows motion rather than an empty screen.',
];

export const ReferenceViews: React.FC<ReferenceViewsProps> = ({
  section,
  project,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<keyof RemotionFileBundle>('src/lyrics.ts');
  const [checklist, setChecklist] = useState<Record<number, boolean>>({});

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadZip = () => {
    const files = generateRemotionFiles(project);
    const rootFolder = 'coding-music';
    const entries = (Object.keys(files) as Array<keyof RemotionFileBundle>).map((key) => ({
      path: `${rootFolder}/${key}`,
      content: files[key],
    }));
    const bytes = buildZipArchive(entries);
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${rootFolder}-template.zip`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (section === 'prompts') {
    return (
      <div className="max-w-5xl mx-auto flex flex-col gap-8">
        <div>
          <h1 className="text-2xl font-bold text-[#0B2A5B] tracking-tight">
            Prompt Library &amp; Motion Dictionary
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Copy-ready prompts and visual revision phrases for creating and refining Remotion coding music videos.
          </p>
        </div>

        {/* Prompt Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {PROMPT_LIBRARY.map((item) => {
            const isCopied = copiedId === item.id;
            return (
              <div
                key={item.id}
                className="bg-[#0D1533] text-slate-100 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h2 className="text-sm font-semibold font-mono text-amber-200">
                      {item.title}
                    </h2>
                    <button
                      type="button"
                      onClick={() => handleCopy(item.id, item.prompt)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-white/10 hover:bg-white/20 text-white rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-200">{item.prompt}</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Lyric Mapping + Motion Dictionary */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="text-base font-bold text-[#0B2A5B] mb-3">
              Lyric-to-Python Mapping Rules
            </h2>
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b-2 border-[#0062E6] text-xs font-mono text-[#0B2A5B]">
                  <th className="py-2 text-left">Lyric meaning</th>
                  <th className="py-2 text-left">Code shape</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {LYRIC_MAPPING_RULES.map((row, idx) => (
                  <tr key={idx}>
                    <td className="py-2.5 pr-3 text-slate-700">{row.meaning}</td>
                    <td className="py-2.5 font-mono text-xs text-[#123C86]">
                      <code className="bg-[#EAF1FD] px-1.5 py-0.5 rounded">{row.example}</code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="text-base font-bold text-[#0B2A5B] mb-3">
              Motion &amp; Look Revision Dictionary
            </h2>
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b-2 border-[#0062E6] text-xs font-mono text-[#0B2A5B]">
                  <th className="py-2 text-left">What you see</th>
                  <th className="py-2 text-left">Write this in prompt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {MOTION_DICTIONARY.map((row, idx) => (
                  <tr key={idx}>
                    <td className="py-2.5 pr-3 font-medium text-slate-800">{row.symptom}</td>
                    <td className="py-2.5 text-slate-600 text-xs leading-relaxed">
                      {row.phrase}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (section === 'template') {
    const files = generateRemotionFiles(project);
    const fileKeys = Object.keys(files) as Array<keyof RemotionFileBundle>;
    const activeCode = files[selectedFile];

    return (
      <div className="max-w-5xl mx-auto flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#0B2A5B] tracking-tight">
              Live Remotion Template Bundle
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Synced with your active Studio lyrics, timestamps, VS Code chrome, bass drop, and 3D camera keyframes.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadZip}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0062E6] hover:bg-[#0050BD] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Download Remotion ZIP</span>
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-50 border-b border-slate-200">
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Template files">
              {fileKeys.map((key) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={selectedFile === key}
                  onClick={() => setSelectedFile(key)}
                  className={`px-3 py-1.5 text-xs font-mono rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    selectedFile === key
                      ? 'bg-[#0B2A5B] text-white font-semibold'
                      : 'text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  {key}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => handleCopy(selectedFile, activeCode)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {copiedId === selectedFile ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copy File</span>
                </>
              )}
            </button>
          </div>

          <pre className="p-5 text-xs font-mono leading-relaxed text-slate-800 bg-[#F1F5FC] overflow-x-auto max-h-[520px]">
            <code>{activeCode}</code>
          </pre>
        </div>

        <div className="bg-[#0D1533] text-slate-100 rounded-xl p-5 text-xs font-mono">
          <div className="text-amber-200 font-semibold mb-2">
            Run locally with Remotion (Path B)
          </div>
          <div className="space-y-1 text-slate-200">
            <div>1. Unzip &amp; put your clipped song at public/song.mp3 + JetBrainsMono-Medium.ttf in public/fonts/</div>
            <div>2. npm install</div>
            <div>3. npm run preview (or npm run render for 1080x1920 MP4)</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-bold text-[#0B2A5B] tracking-tight">
          6-Step Workflow &amp; Pre-Post Checklist
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Complete workflow guide from picking a 15–30s clip to rendering and checking mobile safe zones.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {WORKFLOW_STEPS.map((s) => (
          <div key={s.num} className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs font-mono font-semibold text-[#0062E6] mb-1.5">
              {s.num}.
            </div>
            <h2 className="text-base font-bold text-[#0B2A5B] mb-1.5">{s.title}</h2>
            <p className="text-sm text-slate-600 leading-relaxed">{s.desc}</p>
          </div>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-base font-bold text-[#0B2A5B] mb-3">
          Phone Check Before Posting
        </h2>
        <div className="space-y-2.5">
          {PRE_POST_CHECKS.map((item, idx) => (
            <label
              key={idx}
              className="flex items-start gap-3 text-sm text-slate-700 cursor-pointer"
            >
              <input
                type="checkbox"
                checked={Boolean(checklist[idx])}
                onChange={(e) =>
                  setChecklist((prev) => ({ ...prev, [idx]: e.target.checked }))
                }
                className="mt-0.5 w-4 h-4 accent-[#0062E6] rounded cursor-pointer"
              />
              <span className={checklist[idx] ? 'line-through text-slate-400' : ''}>
                {item}
              </span>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
};
