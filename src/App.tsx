import { useCallback, useEffect, useState } from 'react';
import type { AppView, LessonEntry, UserPreferences, UserProgress, WorkspaceMode } from './types/chess';
import { PART_1_LESSONS, getLessonById } from './data/curriculum';
import { clearProgress, loadProgress, saveProgress } from './utils/storage';
import { TopBar } from './components/TopBar';
import { LibraryView } from './components/LibraryView';
import { StudyWorkspace } from './components/StudyWorkspace';
import { ProgressView } from './components/ProgressView';

export default function App() {
  const [progress, setProgress] = useState<UserProgress>(() => loadProgress());
  const [view, setView] = useState<AppView>('library');
  const [librarySection, setLibrarySection] = useState<'all' | 'chapters' | 'games'>('all');
  const [activeLessonId, setActiveLessonId] = useState<string>(PART_1_LESSONS[0].id);
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('study');
  const [workspaceInitialPly, setWorkspaceInitialPly] = useState<number>(0);

  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  const handleNavigate = useCallback((nextView: AppView, section?: 'all' | 'chapters' | 'games') => {
    setView(nextView);
    if (section) {
      setLibrarySection(section);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenLesson = useCallback(
    (lesson: LessonEntry, mode: WorkspaceMode = 'study', ply = 0) => {
      setActiveLessonId(lesson.id);
      setWorkspaceMode(mode);
      setWorkspaceInitialPly(ply);
      setView('workspace');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const handleResume = useCallback(() => {
    const resumeLesson =
      (progress.lastVisited && getLessonById(progress.lastVisited.lessonId)) || PART_1_LESSONS[0];
    const resumePly =
      progress.lastVisited?.lessonId === resumeLesson.id ? progress.lastVisited.ply : 0;
    handleOpenLesson(resumeLesson, 'study', resumePly);
  }, [progress.lastVisited, handleOpenLesson]);

  const handleUpdateLastVisited = useCallback((lessonId: string, ply: number) => {
    setProgress((prev) => {
      if (prev.lastVisited?.lessonId === lessonId && prev.lastVisited?.ply === ply) return prev;
      return {
        ...prev,
        lastVisited: { lessonId, ply },
      };
    });
  }, []);

  const handleToggleComplete = useCallback((lessonId: string) => {
    setProgress((prev) => {
      const exists = prev.completedIds.includes(lessonId);
      const completedIds = exists
        ? prev.completedIds.filter((id) => id !== lessonId)
        : [...prev.completedIds, lessonId];
      return { ...prev, completedIds };
    });
  }, []);

  const handleToggleBookmark = useCallback((lessonId: string, ply: number, label: string) => {
    setProgress((prev) => {
      const exists = prev.bookmarks.some((b) => b.lessonId === lessonId && b.ply === ply);
      const bookmarks = exists
        ? prev.bookmarks.filter((b) => !(b.lessonId === lessonId && b.ply === ply))
        : [{ lessonId, ply, label, createdAt: Date.now() }, ...prev.bookmarks];
      return { ...prev, bookmarks };
    });
  }, []);

  const handleRemoveBookmark = useCallback((lessonId: string, ply: number) => {
    setProgress((prev) => ({
      ...prev,
      bookmarks: prev.bookmarks.filter((b) => !(b.lessonId === lessonId && b.ply === ply)),
    }));
  }, []);

  const handleRecordQuizResult = useCallback(
    (lessonId: string, ply: number, solved: boolean, usedHint: boolean) => {
      const key = `${lessonId}:${ply}`;
      setProgress((prev) => {
        const existing = prev.quizResults[key];
        return {
          ...prev,
          quizResults: {
            ...prev.quizResults,
            [key]: {
              attempts: (existing?.attempts ?? 0) + 1,
              solved: existing?.solved || solved,
              usedHint: existing?.usedHint || usedHint,
              lastUpdated: Date.now(),
            },
          },
        };
      });
    },
    []
  );

  const handleUpdatePreferences = useCallback((patch: Partial<UserPreferences>) => {
    setProgress((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        ...patch,
      },
    }));
  }, []);

  const handleResetAll = useCallback(() => {
    setProgress(clearProgress());
  }, []);

  const activeLesson = getLessonById(activeLessonId) ?? PART_1_LESSONS[0];

  return (
    <div className="min-h-screen bg-[#F5EFE3] text-[#221B15] flex flex-col">
      <TopBar
        activeView={view}
        activeLibrarySection={librarySection}
        onNavigate={handleNavigate}
        onResume={handleResume}
        hasResume={Boolean(progress.lastVisited)}
      />

      <div className="flex-1">
        {view === 'library' && (
          <LibraryView
            progress={progress}
            sectionFocus={librarySection}
            onOpenLesson={handleOpenLesson}
            onViewProgress={() => handleNavigate('progress')}
          />
        )}

        {view === 'workspace' && (
          <StudyWorkspace
            lesson={activeLesson}
            initialMode={workspaceMode}
            initialPly={workspaceInitialPly}
            progress={progress}
            onBackToLibrary={() => handleNavigate('library', librarySection)}
            onOpenLesson={handleOpenLesson}
            onUpdateLastVisited={handleUpdateLastVisited}
            onToggleComplete={handleToggleComplete}
            onToggleBookmark={handleToggleBookmark}
            onRecordQuizResult={handleRecordQuizResult}
            onUpdatePreferences={handleUpdatePreferences}
          />
        )}

        {view === 'progress' && (
          <ProgressView
            progress={progress}
            onOpenLesson={handleOpenLesson}
            onRemoveBookmark={handleRemoveBookmark}
            onResetAll={handleResetAll}
          />
        )}
      </div>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[#DDD2BE] mt-12">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#625445]">
          <p>
            Based on <em>Chess Fundamentals</em> by José Raúl Capablanca (1921, Public Domain)
          </p>
          <p>
            33 interactive chapter sections · 14 annotated master games · Local Stockfish 19 analysis
          </p>
        </div>
      </footer>
    </div>
  );
}
