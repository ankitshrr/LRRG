import React, { useState } from 'react';
import { Check, CheckSquare, Copy, Download, Square, Terminal } from 'lucide-react';
import {
  LYRIC_MAPPING_RULES,
  MOTION_DICTIONARY,
  PROMPT_LIBRARY,
} from '../data/presets';
import { generateRemotionFiles, type RemotionFileBundle, type VideoProject } from '../engine/videoMath';
import { buildZipArchive } from '../engine/zipBuilder';

interface ReferenceViewsProps {
  section: 'export' | 'guide';
  project: VideoProject;
}

const WORKFLOW_STEPS = [
  {
    step: 'Step 1',
    title: 'Pick a song and a reference',
    summary:
      'Choose 15 to 30 seconds with two moods: quiet vocals first, then a clear bass drop that triggers the switch from light to dark.',
  },
  {
    step: 'Step 2',
    title: 'Turn lyrics into poetic Python',
    summary:
      'Keep one sung phrase per line (35 chars max). Use def for the title, variables/functions for actions, if/while for feelings, # for soft ad-libs, and return at the end.',
  },
  {
    step: 'Step 3',
    title: 'Time every word & bass drop',
    summary:
      'Upload your song in the timeline dock and click Detect Bass Drop, or use Tap Sync while listening to align every line start and end.',
  },
  {
    step: 'Step 4',
    title: 'Style the 3D camera & mood',
    summary:
      'Keep camera keyframes at least 1.5 seconds apart with sine easing so zoom, turn, and tilt transitions never shake or jump-cut.',
  },
  {
    step: 'Step 5',
    title: 'Revise one detail at a time',
    summary:
      'Check the Safe Zone toggle on the preview stage so lyrics never sit behind TikTok or Reels buttons at the bottom and right edge.',
  },
  {
    step: 'Step 6',
    title: 'Render and post',
    summary:
      'Click Render Video to export vertical video directly from your browser, or download the Remotion files for local rendering.',
  },
];

const PRE_POST_CHECKS = [
  'Typing matches the vocals from start to finish.',
  'Theme switches from light to dark right on the bass drop.',
  'All text is readable inside the VS Code window on a phone without zooming in.',
  'No important text sits behind app buttons (bottom and right edges).',
  'The very first second shows motion rather than an empty screen.',
];

export const ReferenceViews: React.FC<ReferenceViewsProps> = ({ section, project }) => {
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

  if (section === 'export') {
    const files = generateRemotionFiles(project);
    const fileKeys = Object.keys(files) as Array<keyof RemotionFileBundle>;
    const activeCode = files[selectedFile];

    return (
      <div className="flex-1 min-h-0 overflow-y-auto bg-[#0B0E14] p-6">
        <div className="max-w-6xl mx-auto space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-white/[0.08]">
            <div>
              <h1 className="text-xl font-semibold text-white">Remotion Template Code</h1>
              <p className="text-sm text-slate-400 mt-1">
                Live-synced with your studio edits, VS Code chrome, bass drop, and 3D camera keyframes.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadZip}
              className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download Remotion ZIP</span>
            </button>
          </div>

          {/* Quick Setup Terminal Strip */}
          <div className="rounded-xl bg-[#111622] border border-white/[0.08] p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
              <Terminal className="w-4 h-4 text-blue-400" />
              <span>Local Remotion CLI Commands</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 font-mono text-xs">
              <div className="p-2.5 rounded-lg bg-[#090D14] border border-white/[0.06] text-slate-300">
                <div className="text-[10px] text-slate-500 mb-1">1. Install &amp; preview</div>
                <code>npm install &amp;&amp; npm run preview</code>
              </div>
              <div className="p-2.5 rounded-lg bg-[#090D14] border border-white/[0.06] text-slate-300">
                <div className="text-[10px] text-slate-500 mb-1">2. Time words locally</div>
                <code>python scripts/words.py public/song.mp3 en</code>
              </div>
              <div className="p-2.5 rounded-lg bg-[#090D14] border border-white/[0.06] text-slate-300">
                <div className="text-[10px] text-slate-500 mb-1">3. Render MP4</div>
                <code>npm run render</code>
              </div>
            </div>
          </div>

          {/* File Picker + Code Viewer */}
          <div className="rounded-xl bg-[#111622] border border-white/[0.08] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-white/[0.08] bg-[#0F1420]">
              <div className="flex items-center gap-1 overflow-x-auto">
                {fileKeys.map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedFile(key)}
                    className={`px-3 py-1.5 rounded-md font-mono text-xs transition-colors cursor-pointer whitespace-nowrap ${
                      selectedFile === key
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.05]'
                    }`}
                  >
                    {key}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => handleCopy(selectedFile, activeCode)}
                className="h-8 px-3 rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                {copiedId === selectedFile ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>

            <pre className="p-4 overflow-x-auto font-mono text-xs leading-relaxed text-slate-200 bg-[#090D14] max-h-[540px]">
              {activeCode}
            </pre>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-[#0B0E14] p-6">
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="pb-4 border-b border-white/[0.08]">
          <h1 className="text-xl font-semibold text-white">
            Make Coding Music Videos — Complete Workflow
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Six-step workflow, motion revision vocabulary, lyric mapping rules, and pre-post phone checklist.
          </p>
        </div>

        {/* 6 Steps Grid */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-200">Six-Step Workflow</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {WORKFLOW_STEPS.map((item) => (
              <div
                key={item.step}
                className="p-4 rounded-xl bg-[#111622] border border-white/[0.08] space-y-1.5"
              >
                <div className="text-xs font-mono text-blue-400">{item.step}</div>
                <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{item.summary}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Motion Dictionary + Phone Checklist */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-8 rounded-xl bg-[#111622] border border-white/[0.08] p-4 space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-white">Words for Motion &amp; Look</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Describe visual symptoms precisely when revising camera movement or theme drops.
              </p>
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="text-left font-medium pb-2 pr-4 w-[38%]">What you see</th>
                  <th className="text-left font-medium pb-2">Write this in the prompt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {MOTION_DICTIONARY.map((row) => (
                  <tr key={row.symptom}>
                    <td className="py-2.5 pr-4 text-rose-300 align-top">{row.symptom}</td>
                    <td className="py-2.5 text-slate-200 align-top">{row.phrase}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="lg:col-span-4 rounded-xl bg-[#111622] border border-white/[0.08] p-4 space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-white">Before You Post Checklist</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Watch your exported video on a phone and verify all five points.
              </p>
            </div>
            <div className="space-y-2">
              {PRE_POST_CHECKS.map((item, idx) => {
                const checked = Boolean(checklist[idx]);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setChecklist((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                    className="w-full text-left flex items-start gap-2.5 p-2 rounded-lg hover:bg-white/[0.04] transition-colors cursor-pointer"
                  >
                    {checked ? (
                      <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                    )}
                    <span
                      className={`text-xs leading-relaxed ${
                        checked ? 'text-slate-400 line-through' : 'text-slate-200'
                      }`}
                    >
                      {item}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Lyric Mapping Rules */}
        <section className="rounded-xl bg-[#111622] border border-white/[0.08] p-4 space-y-3">
          <h2 className="text-sm font-semibold text-white">Lyric-to-Python Mapping Rules</h2>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-white/10 text-slate-400">
                <th className="text-left font-medium pb-2 pr-4">Lyric meaning</th>
                <th className="text-left font-medium pb-2">Code shape</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {LYRIC_MAPPING_RULES.map((row, idx) => (
                <tr key={idx}>
                  <td className="py-2 text-slate-300 pr-4">{row.meaning}</td>
                  <td className="py-2 font-mono text-sky-300">{row.example}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* Prompts to Copy */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-200">Prompts to Copy</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {PROMPT_LIBRARY.map((p) => (
              <div
                key={p.id}
                className="p-4 rounded-xl bg-[#111622] border border-white/[0.08] flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-amber-300">{p.title}</h3>
                    <button
                      type="button"
                      onClick={() => handleCopy(p.id, p.prompt)}
                      className="h-7 px-2.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-xs text-slate-200 flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {copiedId === p.id ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-line">
                    {p.prompt}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
