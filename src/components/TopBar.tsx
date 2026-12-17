import React from 'react';
import { Download } from 'lucide-react';

export type MainSection = 'studio' | 'prompts' | 'template' | 'workflow';

interface TopBarProps {
  activeSection: MainSection;
  onSelectSection: (section: MainSection) => void;
  onOpenExport: () => void;
}

const NAV_ITEMS: Array<{ id: MainSection; label: string }> = [
  { id: 'studio', label: 'Studio' },
  { id: 'prompts', label: 'Prompts' },
  { id: 'template', label: 'Template' },
  { id: 'workflow', label: 'Workflow' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeSection,
  onSelectSection,
  onOpenExport,
}) => {
  return (
    <header className="bg-white border-b border-slate-200 px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
      <a
        href="#studio"
        onClick={(e) => {
          e.preventDefault();
          onSelectSection('studio');
        }}
        className="text-lg font-bold tracking-tight text-[#0B2A5B] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0062E6] rounded"
      >
        CodeBeat Studio
      </a>

      <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
        {NAV_ITEMS.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              className={`py-1 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0062E6] ${
                isActive
                  ? 'border-[#0062E6] text-[#0B2A5B]'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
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
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0062E6] hover:bg-[#0050BD] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0062E6]"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          <span>Export Video</span>
        </button>
      </div>
    </header>
  );
};
