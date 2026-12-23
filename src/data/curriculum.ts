import type { ChapterMeta, LessonEntry } from '../types/chess';
import { CHAPTERS, PART_1_LESSONS } from './part1Lessons';
import masterGamesJson from './masterGames.json';

export { CHAPTERS, PART_1_LESSONS };

export const MASTER_GAMES: LessonEntry[] = masterGamesJson as LessonEntry[];

export const ALL_LESSONS: LessonEntry[] = [...PART_1_LESSONS, ...MASTER_GAMES];

export function getLessonById(id: string): LessonEntry | undefined {
  return ALL_LESSONS.find((lesson) => lesson.id === id);
}

export function getChapterLessons(chapterNumber: number): LessonEntry[] {
  return PART_1_LESSONS.filter((lesson) => lesson.chapterNumber === chapterNumber);
}

export function getChapterMeta(chapterNumber: number): ChapterMeta | undefined {
  return CHAPTERS.find((c) => c.number === chapterNumber);
}

export function getAdjacentLessons(id: string): { prev: LessonEntry | null; next: LessonEntry | null } {
  const idx = ALL_LESSONS.findIndex((l) => l.id === id);
  if (idx === -1) return { prev: null, next: null };
  return {
    prev: idx > 0 ? ALL_LESSONS[idx - 1] : null,
    next: idx < ALL_LESSONS.length - 1 ? ALL_LESSONS[idx + 1] : null,
  };
}
