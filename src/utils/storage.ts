import type { UserProgress, UserPreferences } from '../types/chess';

const STORAGE_KEY = 'capablanca-fundamentals-progress-v1';

export const DEFAULT_PREFERENCES: UserPreferences = {
  soundEnabled: true,
  showCoordinates: true,
  showEngineArrows: true,
  analysisEnabled: true,
  engineStrength: 'strong',
  engineDepth: 12,
};

export const DEFAULT_PROGRESS: UserProgress = {
  version: 1,
  completedIds: [],
  quizResults: {},
  bookmarks: [],
  lastVisited: null,
  preferences: DEFAULT_PREFERENCES,
};

export function loadProgress(): UserProgress {
  if (typeof window === 'undefined') return DEFAULT_PROGRESS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<UserProgress>;
    return {
      version: 1,
      completedIds: Array.isArray(parsed.completedIds) ? parsed.completedIds : [],
      quizResults: parsed.quizResults && typeof parsed.quizResults === 'object' ? parsed.quizResults : {},
      bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
      lastVisited: parsed.lastVisited ?? null,
      preferences: {
        ...DEFAULT_PREFERENCES,
        ...(parsed.preferences ?? {}),
      },
    };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

export function saveProgress(progress: UserProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearProgress(): UserProgress {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }
  return {
    ...DEFAULT_PROGRESS,
    preferences: { ...DEFAULT_PREFERENCES },
  };
}
