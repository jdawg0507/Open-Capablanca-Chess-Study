export type LessonKind = 'concept' | 'example' | 'game';

export type LessonCategory = 'endgames' | 'middlegame' | 'openings' | 'theory' | 'master-games';

export type WorkspaceMode = 'study' | 'quiz' | 'engine';

export type AppView = 'library' | 'workspace' | 'progress';

export interface MoveNode {
  san: string;
  uci: string;
  desc?: string;
  fen: string;
  from: string;
  to: string;
  nag?: string;
  annotation?: string;
  figNums?: number[];
  variations?: MoveNode[][];
}

export interface QuizCheckpoint {
  ply: number; // Index into moves array (0 = before move 1, i.e., startingFen)
  prompt: string;
  acceptedMoves: string[]; // SAN strings
  pieceHint: string;
  squareHint: string;
  explanation: string;
}

export interface LessonEntry {
  id: string;
  part: 1 | 2;
  chapterNumber: number; // 1-6 for Part I, 0 for Part II
  number: number; // 1-33 for Part I, 1-14 for Part II
  kind: LessonKind;
  title: string;
  shortTitle: string;
  category: LessonCategory;
  opening?: string;
  event?: string;
  year?: number;
  white?: string;
  black?: string;
  result?: string;
  resultNote?: string;
  startingFen: string;
  orientation: 'w' | 'b';
  intro: string;
  bookExcerpt?: string[];
  diagramFig?: number;
  allFigs?: number[];
  moves: MoveNode[];
  quizCheckpoints: QuizCheckpoint[];
}

export interface ChapterMeta {
  number: number;
  roman: string;
  title: string;
  subtitle: string;
  summary: string;
  sectionNumbers: number[];
}

export interface BoardArrow {
  from: string;
  to: string;
  color: string;
  opacity?: number;
}

export interface EngineLine {
  multipv: number;
  scoreCp: number | null; // From White's perspective
  mate: number | null; // From White's perspective (+ = White mates)
  depth: number;
  pvUci: string[];
  pvSan: string[];
}

export type EngineStatus = 'initializing' | 'ready' | 'thinking' | 'error';

export type EngineStrength = 'club' | 'strong' | 'master' | 'full';

export interface BookmarkEntry {
  lessonId: string;
  ply: number;
  label: string;
  createdAt: number;
}

export interface QuizResult {
  attempts: number;
  solved: boolean;
  usedHint: boolean;
  lastUpdated: number;
}

export interface UserPreferences {
  soundEnabled: boolean;
  showCoordinates: boolean;
  showEngineArrows: boolean;
  analysisEnabled: boolean;
  engineStrength: EngineStrength;
  engineDepth: number;
}

export interface UserProgress {
  version: number;
  completedIds: string[];
  quizResults: Record<string, QuizResult>; // key: `${lessonId}:${ply}`
  bookmarks: BookmarkEntry[];
  lastVisited: { lessonId: string; ply: number } | null;
  preferences: UserPreferences;
}
