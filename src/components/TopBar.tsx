import React from 'react';
import { Film } from 'lucide-react';

export type MainSection = 'editor' | 'lyrics' | 'export' | 'guide';

interface TopBarProps {
  activeSection: MainSection;
  onSelectSection: (section: MainSection) => void;
  onOpenExport: () => void;
}

const NAV_ITEMS: Array<{ id: MainSection; label: string }> = [
  { id: 'editor', label: 'Editor' },
  { id: 'lyrics', label: 'Lyrics Converter' },
  { id: 'export', label: 'Remotion Code' },
  { id: 'guide', label: 'Guide' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeSection,
  onSelectSection,
  onOpenExport,
}) => {
  return (
    <header className="shrink-0 h-14 px-6 border-b border-white/[0.08] bg-[#0F1420] flex items-center justify-between gap-8">
      <button
        type="button"
        onClick={() => onSelectSection('editor')}
        className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
      >
        CodeBeat Studio
      </button>

      <nav aria-label="Primary navigation" className="flex items-center gap-6 text-sm font-medium overflow-x-auto">
        {NAV_ITEMS.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                isActive
                  ? 'text-white border-blue-500'
                  : 'text-slate-400 border-transparent hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onOpenExport}
          className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Film className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Render Video</span>
        </button>
      </div>
    </header>
  );
};
