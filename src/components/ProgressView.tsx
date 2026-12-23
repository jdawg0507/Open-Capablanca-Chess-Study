import { useMemo, useState } from 'react';
import { Check, Bookmark, Trash2, RotateCcw, ArrowRight } from 'lucide-react';
import { ALL_LESSONS, CHAPTERS, MASTER_GAMES, PART_1_LESSONS, getLessonById } from '../data/curriculum';
import type { LessonEntry, UserProgress, WorkspaceMode } from '../types/chess';

interface ProgressViewProps {
  progress: UserProgress;
  onOpenLesson: (lesson: LessonEntry, mode?: WorkspaceMode, ply?: number) => void;
  onRemoveBookmark: (lessonId: string, ply: number) => void;
  onResetAll: () => void;
}

export function ProgressView({
  progress,
  onOpenLesson,
  onRemoveBookmark,
  onResetAll,
}: ProgressViewProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  const completedSet = useMemo(() => new Set(progress.completedIds), [progress.completedIds]);

  const quizStats = useMemo(() => {
    const entries = Object.values(progress.quizResults);
    const solved = entries.filter((e) => e.solved).length;
    const totalAttempts = entries.reduce((sum, e) => sum + e.attempts, 0);
    const totalAvailable = ALL_LESSONS.reduce((sum, l) => sum + l.quizCheckpoints.length, 0);
    const firstTry = entries.filter((e) => e.solved && e.attempts === 1).length;
    return { solved, totalAttempts, totalAvailable, firstTry };
  }, [progress.quizResults]);

  const overallPct = Math.round((completedSet.size / ALL_LESSONS.length) * 100);

  return (
    <main className="max-w-[1120px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#DDD2BE]">
        <div>
          <p className="text-xs text-[#625445] mb-1">Local Study Record · No Account Required</p>
          <h1 className="font-display text-4xl font-bold text-[#221B15]">Your Progress</h1>
        </div>

        <div className="shrink-0">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#625445] hover:text-[#7B2D26] border border-[#DDD2BE] hover:border-[#7B2D26]/40 rounded-[4px] bg-[#FCF9F2] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset progress
            </button>
          ) : (
            <div className="flex items-center gap-2 bg-[#FCF9F2] border border-[#7B2D26]/40 rounded-[4px] px-3 py-1.5">
              <span className="text-xs text-[#221B15]">Clear all saved data?</span>
              <button
                type="button"
                onClick={() => {
                  onResetAll();
                  setConfirmReset(false);
                }}
                className="px-2.5 py-1 text-xs font-medium bg-[#7B2D26] text-[#FCF9F2] rounded-[3px] cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 text-xs text-[#625445] hover:text-[#221B15] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Summary metrics */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-6">
        <div className="p-5 bg-[#FCF9F2] border border-[#DDD2BE] rounded-[4px]">
          <p className="text-xs text-[#625445]">Overall Book Mastery</p>
          <p className="font-notation text-3xl font-semibold text-[#221B15] mt-1">{overallPct}%</p>
          <p className="text-xs text-[#625445] mt-1 font-notation">
            {completedSet.size} of {ALL_LESSONS.length} items
          </p>
        </div>
        <div className="p-5 bg-[#FCF9F2] border border-[#DDD2BE] rounded-[4px]">
          <p className="text-xs text-[#625445]">Part I Sections</p>
          <p className="font-notation text-3xl font-semibold text-[#221B15] mt-1">
            {PART_1_LESSONS.filter((l) => completedSet.has(l.id)).length}
            <span className="text-base text-[#625445]"> / {PART_1_LESSONS.length}</span>
          </p>
        </div>
        <div className="p-5 bg-[#FCF9F2] border border-[#DDD2BE] rounded-[4px]">
          <p className="text-xs text-[#625445]">Master Games</p>
          <p className="font-notation text-3xl font-semibold text-[#221B15] mt-1">
            {MASTER_GAMES.filter((g) => completedSet.has(g.id)).length}
            <span className="text-base text-[#625445]"> / {MASTER_GAMES.length}</span>
          </p>
        </div>
        <div className="p-5 bg-[#FCF9F2] border border-[#DDD2BE] rounded-[4px]">
          <p className="text-xs text-[#625445]">Quiz Checkpoints</p>
          <p className="font-notation text-3xl font-semibold text-[#221B15] mt-1">
            {quizStats.solved}
            <span className="text-base text-[#625445]"> / {quizStats.totalAvailable}</span>
          </p>
          <p className="text-xs text-[#625445] mt-1">
            {quizStats.firstTry} solved on first try
          </p>
        </div>
      </section>

      {/* Chapter-by-chapter progress */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold text-[#221B15]">
          Part I — Chapter Breakdown
        </h2>
        <div className="bg-[#FCF9F2] border border-[#DDD2BE] rounded-[4px] divide-y divide-[#ECE3D2]">
          {CHAPTERS.map((ch) => {
            const items = PART_1_LESSONS.filter((l) => l.chapterNumber === ch.number);
            const doneCount = items.filter((l) => completedSet.has(l.id)).length;
            const pct = Math.round((doneCount / items.length) * 100);
            return (
              <div key={ch.number} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="flex-1 min-w-0">
                  <p className="font-display text-xl font-semibold text-[#221B15]">
                    {ch.roman}: {ch.title}
                  </p>
                  <p className="text-xs text-[#625445]">{ch.subtitle}</p>
                </div>
                <div className="w-full sm:w-52 shrink-0">
                  <div className="flex items-center justify-between text-xs font-notation text-[#625445] mb-1.5">
                    <span>{doneCount} / {items.length} sections</span>
                    <span>{pct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-[#ECE3D2] overflow-hidden">
                    <div
                      className="h-full bg-[#2F5D50] transition-[width] duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextItem = items.find((i) => !completedSet.has(i.id)) ?? items[0];
                    if (nextItem) onOpenLesson(nextItem, 'study', 0);
                  }}
                  className="text-xs font-medium text-[#7B2D26] hover:text-[#5F211C] whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1"
                >
                  <span>{doneCount === items.length ? 'Review' : 'Continue'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Bookmarked Positions */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold text-[#221B15] flex items-center gap-2">
          <Bookmark className="w-5 h-5 text-[#A67C2E]" />
          Saved Bookmarks ({progress.bookmarks.length})
        </h2>
        {progress.bookmarks.length === 0 ? (
          <div className="p-8 bg-[#FCF9F2] border border-[#DDD2BE] rounded-[4px] text-center text-[#625445]">
            <p className="text-sm">
              No positions bookmarked yet. Click the bookmark icon in any lesson or master game to save a key moment here.
            </p>
          </div>
        ) : (
          <div className="bg-[#FCF9F2] border border-[#DDD2BE] rounded-[4px] divide-y divide-[#ECE3D2]">
            {progress.bookmarks.map((bm) => {
              const lesson = getLessonById(bm.lessonId);
              if (!lesson) return null;
              return (
                <div
                  key={`${bm.lessonId}:${bm.ply}`}
                  className="px-5 py-3.5 flex items-center justify-between gap-4"
                >
                  <button
                    type="button"
                    onClick={() => onOpenLesson(lesson, 'study', bm.ply)}
                    className="text-left min-w-0 flex-1 cursor-pointer group"
                  >
                    <p className="font-display text-lg font-semibold text-[#221B15] group-hover:text-[#7B2D26] truncate">
                      {lesson.title}
                    </p>
                    <p className="text-xs text-[#625445] font-notation">{bm.label}</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveBookmark(bm.lessonId, bm.ply)}
                    className="p-2 text-[#625445] hover:text-[#7B2D26] transition-colors cursor-pointer"
                    aria-label="Remove bookmark"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Master Games quick checklist */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold text-[#221B15]">
          Part II — Illustrative Games
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {MASTER_GAMES.map((game) => {
            const done = completedSet.has(game.id);
            return (
              <button
                key={game.id}
                type="button"
                onClick={() => onOpenLesson(game, 'study', 0)}
                className="text-left p-3.5 bg-[#FCF9F2] border border-[#DDD2BE] hover:border-[#8A6242] rounded-[4px] flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-xs text-[#625445] font-notation">
                    Game {game.number} · {game.year}
                  </p>
                  <p className="font-display text-lg font-semibold text-[#221B15] truncate">
                    {game.shortTitle}
                  </p>
                </div>
                {done ? (
                  <Check className="w-4 h-4 text-[#2F5D50] shrink-0" />
                ) : (
                  <span className="font-notation text-xs text-[#625445] shrink-0">
                    {game.result}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>
    </main>
  );
}
