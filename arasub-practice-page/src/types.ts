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

export interface QuizPayload {
  correctSentence: string;
  wrongSentence1: string;
  wrongSentence2: string;
  meaning: string;
  usageNote: string;
}

export interface LanguagePack {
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
}
