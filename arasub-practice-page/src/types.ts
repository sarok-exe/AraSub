export interface VocabWord {
  word: string;
  added: number;
}

export interface WordMasteryState {
  correct: number;
  wrong: number;
  level: number;
}

export interface TrainingState {
  xp: number;
  hearts: number;
  streak: number;
  words: Record<string, WordMasteryState>;
}

export interface ProgressiveExample {
  difficulty: number;
  tense: string;
  context: string;
  correctSentence: string;
  wrongSentences: string[];
  explanation: string;
}

export interface QuizPayload {
  word: string;
  meaning: string;
  phonetic?: string;
  partOfSpeech?: string;
  examples: ProgressiveExample[];
}

export interface AuthUser {
  email: string;
  token: string;
}

export type Screen = 'home' | 'practice' | 'vocabulary' | 'quiz' | 'progress' | 'settings';

export interface LanguagePack {
  appName: string;
  tagline: string;
  practice: string;
  vocabulary: string;
  progress: string;
  settings: string;
  chooseWord: string;
  noWords: string;
  noWordsHint: string;
  quizPrompt: string;
  loading: string;
  backToWords: string;
  nextWord: string;
  correct: string;
  streakBonus: string;
  wrong: string;
  noHearts: string;
  levelUp: string;
  mastered: string;
  levelOf: string;
  of: string;
  levelXpBonus: string;
  error: string;
  hearts: string;
  xp: string;
  streak: string;
  login: string;
  register: string;
  email: string;
  password: string;
  loginTitle: string;
  registerTitle: string;
  startPractice: string;
  examples: string;
  difficulty: string;
  tense: string;
  context: string;
  explanation: string;
  step: string;
  continue_: string;
  finish: string;
  totalXp: string;
  wordsLearned: string;
  currentLevel: string;
}
