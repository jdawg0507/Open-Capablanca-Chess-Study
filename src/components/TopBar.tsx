import type { AppView } from '../types/chess';

interface TopBarProps {
  activeView: AppView;
  activeLibrarySection?: 'all' | 'chapters' | 'games';
  onNavigate: (view: AppView, section?: 'all' | 'chapters' | 'games') => void;
  onResume: () => void;
  hasResume: boolean;
}

export function TopBar({
  activeView,
  activeLibrarySection = 'all',
  onNavigate,
  onResume,
  hasResume,
}: TopBarProps) {
  const linkClass = (isActive: boolean) =>
    `text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 ${
      isActive
        ? 'text-[#221B15] font-semibold border-b border-[#7B2D26]'
        : 'text-[#625445] hover:text-[#221B15] border-b border-transparent'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-[#F5EFE3]/95 backdrop-blur-sm border-b border-[#DDD2BE]">
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('library', 'all')}
          className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#221B15] whitespace-nowrap shrink-0 cursor-pointer"
        >
          Chess Fundamentals
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-6" aria-label="Primary navigation">
          <button
            type="button"
            onClick={() => onNavigate('library', 'all')}
            className={linkClass(activeView === 'library' && activeLibrarySection === 'all')}
          >
            Library
          </button>
          <button
            type="button"
            onClick={() => onNavigate('library', 'chapters')}
            className={linkClass(activeView === 'library' && activeLibrarySection === 'chapters')}
          >
            Chapters
          </button>
          <button
            type="button"
            onClick={() => onNavigate('library', 'games')}
            className={linkClass(activeView === 'library' && activeLibrarySection === 'games')}
          >
            Master Games
          </button>
          <button
            type="button"
            onClick={() => onNavigate('progress')}
            className={linkClass(activeView === 'progress')}
          >
            Progress
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <button
          type="button"
          onClick={onResume}
          className="px-4 py-2 rounded-[4px] bg-[#7B2D26] hover:bg-[#5F211C] text-[#FCF9F2] text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {hasResume ? 'Resume Study' : 'Start Chapter I'}
        </button>
      </div>
    </header>
  );
}
