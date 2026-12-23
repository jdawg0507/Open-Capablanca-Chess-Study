import { useEffect, useMemo, useState } from 'react';
import { Search, Check, ArrowRight, BookOpen } from 'lucide-react';
import { CHAPTERS, MASTER_GAMES, PART_1_LESSONS } from '../data/curriculum';
import { CAPABLANCA_PORTRAIT } from '../data/figMap';
import type { LessonCategory, LessonEntry, UserProgress, WorkspaceMode } from '../types/chess';

interface LibraryViewProps {
  progress: UserProgress;
  sectionFocus: 'all' | 'chapters' | 'games';
  onOpenLesson: (lesson: LessonEntry, mode?: WorkspaceMode, ply?: number) => void;
  onViewProgress: () => void;
}

const FILTER_TABS: { id: 'all' | LessonCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'endgames', label: 'Endgames' },
  { id: 'middlegame', label: 'Middle-game' },
  { id: 'openings', label: 'Openings' },
  { id: 'theory', label: 'Theory' },
  { id: 'master-games', label: 'Master Games' },
];

export function LibraryView({
  progress,
  sectionFocus,
  onOpenLesson,
  onViewProgress,
}: LibraryViewProps) {
  const [filter, setFilter] = useState<'all' | LessonCategory>(
    sectionFocus === 'games' ? 'master-games' : 'all'
  );
  const [query, setQuery] = useState('');
  const [portraitFailed, setPortraitFailed] = useState(false);

  useEffect(() => {
    if (sectionFocus === 'games') setFilter('master-games');
    else setFilter('all');
  }, [sectionFocus]);

  const completedSet = useMemo(() => new Set(progress.completedIds), [progress.completedIds]);

  const quizStats = useMemo(() => {
    const entries = Object.values(progress.quizResults);
    const solved = entries.filter((e) => e.solved).length;
    const total = entries.length;
    return { solved, total };
  }, [progress.quizResults]);

  const part1Completed = useMemo(
    () => PART_1_LESSONS.filter((l) => completedSet.has(l.id)).length,
    [completedSet]
  );
  const part2Completed = useMemo(
    () => MASTER_GAMES.filter((g) => completedSet.has(g.id)).length,
    [completedSet]
  );

  const effectiveFilter = sectionFocus === 'games' && filter === 'all' ? 'master-games' : filter;

  const matchesQuery = (lesson: LessonEntry) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      lesson.title.toLowerCase().includes(q) ||
      lesson.intro.toLowerCase().includes(q) ||
      (lesson.opening?.toLowerCase().includes(q) ?? false) ||
      (lesson.white?.toLowerCase().includes(q) ?? false) ||
      (lesson.black?.toLowerCase().includes(q) ?? false) ||
      (lesson.event?.toLowerCase().includes(q) ?? false)
    );
  };

  const showPart1 =
    sectionFocus !== 'games' && effectiveFilter !== 'master-games';
  const showPart2 =
    sectionFocus !== 'chapters' &&
    (effectiveFilter === 'all' || effectiveFilter === 'master-games');

  const filteredGames = useMemo(
    () => MASTER_GAMES.filter(matchesQuery),
    [query]
  );

  const lastVisitedLesson = useMemo(() => {
    if (!progress.lastVisited) return PART_1_LESSONS[0];
    return (
      [...PART_1_LESSONS, ...MASTER_GAMES].find((l) => l.id === progress.lastVisited?.lessonId) ??
      PART_1_LESSONS[0]
    );
  }, [progress.lastVisited]);

  return (
    <main className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      {/* Editorial Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch pb-10 border-b border-[#DDD2BE]">
        <div className="lg:col-span-8 flex flex-col justify-between">
          <div>
            <p className="text-xs tracking-[0.08em] text-[#625445] mb-3">
              José Raúl Capablanca · World Chess Champion · 1921 Edition
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-bold leading-[1.08] tracking-tight text-[#221B15] text-balance max-w-2xl">
              Study the game from its enduring foundations.
            </h1>
            <p className="mt-5 text-base sm:text-[17px] leading-[1.68] text-[#4C4035] max-w-[62ch]">
              Every chapter, principle, and annotated master game from <em>Chess Fundamentals</em>—rebuilt on an interactive walnut board with synced book commentary, guess-the-move quizzes, and live Stockfish 19 analysis.
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() =>
                onOpenLesson(
                  lastVisitedLesson,
                  'study',
                  progress.lastVisited?.lessonId === lastVisitedLesson.id
                    ? progress.lastVisited.ply
                    : 0
                )
              }
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[4px] bg-[#7B2D26] hover:bg-[#5F211C] text-[#FCF9F2] text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{progress.lastVisited ? 'Continue Study' : 'Begin Chapter I'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => onOpenLesson(lastVisitedLesson, 'quiz', 0)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[4px] border border-[#C9BCA4] hover:border-[#8A6242] bg-[#FCF9F2] text-[#221B15] text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Practice Move Quiz
            </button>
          </div>
        </div>

        {/* Capablanca Frontispiece Portrait */}
        <div className="lg:col-span-4 flex flex-col">
          <div className="relative h-full min-h-[260px] max-h-[360px] lg:max-h-none rounded-[4px] overflow-hidden border border-[#DDD2BE] bg-[#ECE3D2]">
            {!portraitFailed ? (
              <img
                src={CAPABLANCA_PORTRAIT}
                alt="Portrait of José Raúl Capablanca, author of Chess Fundamentals"
                referrerPolicy="no-referrer"
                onError={() => setPortraitFailed(true)}
                className="w-full h-full object-cover object-top sepia-[.18] contrast-[1.04]"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-[#625445]">
                <BookOpen className="w-10 h-10 mb-2 opacity-60" />
                <p className="font-display text-2xl font-semibold text-[#221B15]">
                  J. R. Capablanca
                </p>
                <p className="text-xs mt-1">Harcourt, Brace &amp; World · 1921</p>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#221B15]/85 via-[#221B15]/40 to-transparent px-4 py-3">
              <p className="font-display text-base font-semibold text-[#FCF9F2] leading-tight">
                José R. Capablanca
              </p>
              <p className="text-[11px] text-[#EAD8BA]">
                World Champion 1921–1927 · Original Frontispiece
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Progress Strip (Zero-pill, unboxed tabular metadata) */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-6 py-6 border-b border-[#DDD2BE]">
        <div>
          <p className="text-xs text-[#625445]">Part I Sections</p>
          <p className="font-notation text-2xl font-semibold text-[#221B15] mt-1">
            {part1Completed} / {PART_1_LESSONS.length}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#625445]">Master Games</p>
          <p className="font-notation text-2xl font-semibold text-[#221B15] mt-1">
            {part2Completed} / {MASTER_GAMES.length}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#625445]">Quiz Checkpoints Solved</p>
          <p className="font-notation text-2xl font-semibold text-[#221B15] mt-1">
            {quizStats.solved}
            <span className="text-sm font-normal text-[#625445]">
              {quizStats.total > 0 ? ` / ${quizStats.total} tried` : ''}
            </span>
          </p>
        </div>
        <div className="flex flex-col justify-between items-start">
          <p className="text-xs text-[#625445]">Saved Locally</p>
          <button
            type="button"
            onClick={onViewProgress}
            className="text-sm font-medium text-[#7B2D26] hover:text-[#5F211C] underline underline-offset-4 cursor-pointer mt-2"
          >
            View study log
          </button>
        </div>
      </section>

      {/* Filter & Search Toolbar */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-4 py-6">
        <div className="flex items-center gap-1 p-1 bg-[#ECE3D2] rounded-[4px] overflow-x-auto max-w-full">
          {FILTER_TABS.map((tab) => {
            const active = effectiveFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs sm:text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#FCF9F2] text-[#221B15] shadow-sm'
                    : 'text-[#625445] hover:text-[#221B15]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-72 shrink-0">
          <Search className="w-4 h-4 text-[#625445] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chapters, openings, opponents..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-[#FCF9F2] border border-[#DDD2BE] focus:border-[#8A6242] focus:outline-none rounded-[4px] text-[#221B15] placeholder:text-[#8C7D6B]"
          />
        </div>
      </section>

      {/* PART I: CHAPTERS I–VI (All 33 Sections) */}
      {showPart1 && (
        <section className="mt-2 space-y-10" id="chapters">
          <div className="border-b border-[#DDD2BE] pb-2">
            <h2 className="font-display text-3xl font-bold text-[#221B15]">
              Part I — Principles &amp; Strategy
            </h2>
            <p className="text-sm text-[#625445] mt-1">
              Six chapters · Thirty-three interactive sections with original 1921 plates and Stockfish analysis
            </p>
          </div>

          {CHAPTERS.map((chapter) => {
            const lessons = PART_1_LESSONS.filter(
              (l) =>
                l.chapterNumber === chapter.number &&
                (effectiveFilter === 'all' || l.category === effectiveFilter) &&
                matchesQuery(l)
            );
            if (lessons.length === 0) return null;
            const chDone = PART_1_LESSONS.filter(
              (l) => l.chapterNumber === chapter.number && completedSet.has(l.id)
            ).length;

            return (
              <div key={chapter.number} className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                  <div>
                    <h3 className="font-display text-2xl font-bold text-[#221B15]">
                      {chapter.roman}: {chapter.title}
                    </h3>
                    <p className="text-sm text-[#625445] mt-0.5 max-w-3xl">
                      {chapter.summary}
                    </p>
                  </div>
                  <span className="font-notation text-xs text-[#625445] whitespace-nowrap shrink-0">
                    {chDone} / {chapter.sectionNumbers.length} studied
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {lessons.map((lesson) => {
                    const done = completedSet.has(lesson.id);
                    return (
                      <button
                        key={lesson.id}
                        type="button"
                        onClick={() => onOpenLesson(lesson, 'study', 0)}
                        className="group text-left p-4 bg-[#FCF9F2] border border-[#DDD2BE] hover:border-[#8A6242] rounded-[4px] transition-colors flex flex-col justify-between gap-3 cursor-pointer"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 text-xs text-[#625445] mb-1.5">
                            <span className="capitalize">
                              {lesson.category}
                              {lesson.diagramFig ? ` · Fig. ${lesson.diagramFig}` : ''}
                            </span>
                            {done && (
                              <span className="inline-flex items-center gap-1 text-[#2F5D50] font-medium">
                                <Check className="w-3.5 h-3.5" />
                                Done
                              </span>
                            )}
                          </div>
                          <h4 className="font-display text-xl font-semibold text-[#221B15] group-hover:text-[#7B2D26] transition-colors leading-snug">
                            {lesson.title}
                          </h4>
                          <p className="text-xs leading-relaxed text-[#625445] mt-1.5 line-clamp-2">
                            {lesson.intro}
                          </p>
                        </div>

                        <div className="flex items-center justify-between text-xs text-[#625445] pt-2 border-t border-[#ECE3D2] font-notation">
                          <span>{lesson.moves.length} moves</span>
                          <span className="text-[#7B2D26] font-sans font-medium group-hover:translate-x-0.5 transition-transform">
                            Open →
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* PART II: ALL 14 ILLUSTRATIVE MASTER GAMES */}
      {showPart2 && filteredGames.length > 0 && (
        <section className="mt-14 space-y-6" id="master-games">
          <div className="border-b border-[#DDD2BE] pb-2">
            <h2 className="font-display text-3xl font-bold text-[#221B15]">
              Part II — Illustrative Master Games
            </h2>
            <p className="text-sm text-[#625445] mt-1">
              All fourteen complete tournament and match games annotated by Capablanca (1909–1918)
            </p>
          </div>

          <div className="bg-[#FCF9F2] border border-[#DDD2BE] rounded-[4px] divide-y divide-[#ECE3D2] overflow-hidden">
            {filteredGames.map((game) => {
              const done = completedSet.has(game.id);
              const noteCount = game.moves.filter((m) => Boolean(m.annotation)).length;
              return (
                <button
                  key={game.id}
                  type="button"
                  onClick={() => onOpenLesson(game, 'study', 0)}
                  className="w-full text-left px-4 sm:px-6 py-4 hover:bg-[#F5EFE3] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#625445]">
                      <span className="font-notation font-semibold text-[#7B2D26]">
                        Game {game.number}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{game.opening}</span>
                      <span aria-hidden="true">·</span>
                      <span>{game.event}</span>
                      {done && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-[#2F5D50] font-medium">
                            <Check className="w-3.5 h-3.5" />
                            Studied
                          </span>
                        </>
                      )}
                    </div>
                    <p className="font-display text-xl font-semibold text-[#221B15] mt-0.5 truncate">
                      {game.white} <span className="text-[#625445] font-normal">vs.</span> {game.black}
                    </p>
                  </div>

                  <div className="flex items-center gap-5 shrink-0 text-xs font-notation text-[#625445]">
                    <span>{Math.ceil(game.moves.length / 2)} moves</span>
                    <span>{noteCount} notes</span>
                    <span className="w-14 text-right font-semibold text-[#221B15]">
                      {game.result}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Empty search state */}
      {!showPart1 && !showPart2 && (
        <div className="py-16 text-center text-[#625445]">
          <p className="font-display text-2xl text-[#221B15]">No lessons match your filter.</p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setFilter('all');
            }}
            className="mt-3 text-sm text-[#7B2D26] underline cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      )}
    </main>
  );
}
