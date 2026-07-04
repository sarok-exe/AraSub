import { VocabWord, LanguagePack } from "./types";

export const SEED_VOCABULARY: VocabWord[] = [
  { word: "ubiquitous", added: 1781256701000 },
  { word: "diligent", added: 1781256702000 },
  { word: "ephemeral", added: 1781256703000 },
  { word: "pristine", added: 1781256704000 },
  { word: "adversity", added: 1781256705000 }
];

export const LANG_MESSAGES_DOCK: Record<string, LanguagePack> = {
  en: {
    chooseWord: "Choose a word to practice",
    noWords: "No saved words found!",
    noWordsHint: "Watch YouTube with bilingual subtitles to save words.",
    quizPrompt: "Which sentence uses the word correctly?",
    loading: "Loading AI-generated quiz...",
    backToWords: "Back to Words",
    nextWord: "Continue",
    correct: "Correct!",
    streakBonus: "Streak Bonus!",
    wrong: "Incorrect",
    noHearts: "Out of Hearts! Game Over.",
    levelUp: "Level Up!",
    mastered: "Mastered!",
    levelOf: "Level",
    of: "of",
    levelXpBonus: "Level Up Bonus",
    error: "Error generating quiz. Please retry.",
    hearts: "Hearts",
    xp: "XP",
    streak: "Streak"
  },
  ar: {
    chooseWord: "اختر كلمة للتمرّن عليها",
    noWords: "لم يتم العثور على كلمات محفوظة!",
    noWordsHint: "شاهد يوتيوب مع AraSub لحفظ المفردات الجديدة.",
    quizPrompt: "أيّ جملة تستخدم الكلمة بشكل صحيح؟",
    loading: "جاري تحميل التدريب بالذكاء الاصطناعي...",
    backToWords: "العودة إلى الكلمات",
    nextWord: "متابعة",
    correct: "صحيح!",
    streakBonus: "مكافأة السلسلة المتتالية!",
    wrong: "إجابة خاطئة",
    noHearts: "نفدت القلوب! انتهت اللعبة.",
    levelUp: "ارتفع المستوى!",
    mastered: "مُتقنة!",
    levelOf: "المستوى",
    of: "من",
    levelXpBonus: "مكافأة ترقية المستوى",
    error: "عذراً، حدث خطأ في إنشاء السؤال. أعد المحاولة.",
    hearts: "القلوب",
    xp: "النقاط",
    streak: "السلسلة"
  },
  // English fallback translations for other user languages as requested
  de: { chooseWord: "Wähle ein Wort zum Üben", noWords: "Keine Wörter gefunden!", noWordsHint: "Schaue YouTube mit zweisprachigen Untertiteln.", quizPrompt: "Welcher Satz verwendet das Wort richtig?", loading: "Lade KI-generiertes Quiz...", backToWords: "Zurück zu Wörtern", nextWord: "Weiter", correct: "Richtig!", streakBonus: "Serienbonus!", wrong: "Falsch", noHearts: "Keine Herzen mehr! Spiel vorbei.", levelUp: "Level Up!", mastered: "Meisterhaft!", levelOf: "Level", of: "von", levelXpBonus: "Aufstiegsbonus", error: "Fehler beim Laden. Erneut versuchen.", hearts: "Herzen", xp: "XP", streak: "Serie" },
  es: { chooseWord: "Elige una palabra para practicar", noWords: "¡No se encontraron palabras guardadas!", noWordsHint: "Mira YouTube con subtítulos bilingües para guardar palabras.", quizPrompt: "¿Qué oración usa la palabra correctamente?", loading: "Cargando juego interactivo...", backToWords: "Volver a palabras", nextWord: "Continuar", correct: "¡Correcto!", streakBonus: "¡Bono de racha!", wrong: "Incorrecto", noHearts: "¡Sin corazones! Juego terminado.", levelUp: "¡Sube de nivel!", mastered: "¡Dominado!", levelOf: "Nivel", of: "de", levelXpBonus: "Bono de subida", error: "Error de generación. Inténtalo de nuevo.", hearts: "Corazones", xp: "XP", streak: "Racha" },
  fr: { chooseWord: "Choose a word to practice", noWords: "No saved words found!", noWordsHint: "Watch YouTube with bilingual subtitles to save words.", quizPrompt: "Which sentence uses the word correctly?", loading: "Loading AI-generated quiz...", backToWords: "Back to Words", nextWord: "Continue", correct: "Correct!", streakBonus: "Streak Bonus!", wrong: "Wrong", noHearts: "Out of Hearts! Game Over.", levelUp: "Level Up!", mastered: "Mastered!", levelOf: "Level", of: "of", levelXpBonus: "Level Up Bonus", error: "Error generating quiz. Please retry.", hearts: "Hearts", xp: "XP", streak: "Streak" },
  hi: { chooseWord: "Choose a word to practice", noWords: "No saved words found!", noWordsHint: "Watch YouTube with bilingual subtitles to save words.", quizPrompt: "Which sentence uses the word correctly?", loading: "Loading AI-generated quiz...", backToWords: "Back to Words", nextWord: "Continue", correct: "Correct!", streakBonus: "Streak Bonus!", wrong: "Wrong", noHearts: "Out of Hearts! Game Over.", levelUp: "Level Up!", mastered: "Mastered!", levelOf: "Level", of: "of", levelXpBonus: "Level Up Bonus", error: "Error generating quiz. Please retry.", hearts: "Hearts", xp: "XP", streak: "Streak" },
  id: { chooseWord: "Choose a word to practice", noWords: "No saved words found!", noWordsHint: "Watch YouTube with bilingual subtitles to save words.", quizPrompt: "Which sentence uses the word correctly?", loading: "Loading AI-generated quiz...", backToWords: "Back to Words", nextWord: "Continue", correct: "Correct!", streakBonus: "Streak Bonus!", wrong: "Wrong", noHearts: "Out of Hearts! Game Over.", levelUp: "Level Up!", mastered: "Mastered!", levelOf: "Level", of: "of", levelXpBonus: "Level Up Bonus", error: "Error generating quiz. Please retry.", hearts: "Hearts", xp: "XP", streak: "Streak" },
  ja: { chooseWord: "Choose a word to practice", noWords: "No saved words found!", noWordsHint: "Watch YouTube with bilingual subtitles to save words.", quizPrompt: "Which sentence uses the word correctly?", loading: "Loading AI-generated quiz...", backToWords: "Back to Words", nextWord: "Continue", correct: "Correct!", streakBonus: "Streak Bonus!", wrong: "Wrong", noHearts: "Out of Hearts! Game Over.", levelUp: "Level Up!", mastered: "Mastered!", levelOf: "Level", of: "of", levelXpBonus: "Level Up Bonus", error: "Error generating quiz. Please retry.", hearts: "Hearts", xp: "XP", streak: "Streak" },
  ko: { chooseWord: "Choose a word to practice", noWords: "No saved words found!", noWordsHint: "Watch YouTube with bilingual subtitles to save words.", quizPrompt: "Which sentence uses the word correctly?", loading: "Loading AI-generated quiz...", backToWords: "Back to Words", nextWord: "Continue", correct: "Correct!", streakBonus: "Streak Bonus!", wrong: "Wrong", noHearts: "Out of Hearts! Game Over.", levelUp: "Level Up!", mastered: "Mastered!", levelOf: "Level", of: "of", levelXpBonus: "Level Up Bonus", error: "Error generating quiz. Please retry.", hearts: "Hearts", xp: "XP", streak: "Streak" },
  pt: { chooseWord: "Choose a word to practice", noWords: "No saved words found!", noWordsHint: "Watch YouTube with bilingual subtitles to save words.", quizPrompt: "Which sentence uses the word correctly?", loading: "Loading AI-generated quiz...", backToWords: "Back to Words", nextWord: "Continue", correct: "Correct!", streakBonus: "Streak Bonus!", wrong: "Wrong", noHearts: "Out of Hearts! Game Over.", levelUp: "Level Up!", mastered: "Mastered!", levelOf: "Level", of: "of", levelXpBonus: "Level Up Bonus", error: "Error generating quiz. Please retry.", hearts: "Hearts", xp: "XP", streak: "Streak" },
  ru: { chooseWord: "Choose a word to practice", noWords: "No saved words found!", noWordsHint: "Watch YouTube with bilingual subtitles to save words.", quizPrompt: "Which sentence uses the word correctly?", loading: "Loading AI-generated quiz...", backToWords: "Back to Words", nextWord: "Continue", correct: "Correct!", streakBonus: "Streak Bonus!", wrong: "Wrong", noHearts: "Out of Hearts! Game Over.", levelUp: "Level Up!", mastered: "Mastered!", levelOf: "Level", of: "of", levelXpBonus: "Level Up Bonus", error: "Error generating quiz. Please retry.", hearts: "Hearts", xp: "XP", streak: "Streak" },
  tr: { chooseWord: "Choose a word to practice", noWords: "No saved words found!", noWordsHint: "Watch YouTube with bilingual subtitles to save words.", quizPrompt: "Which sentence uses the word correctly?", loading: "Loading AI-generated quiz...", backToWords: "Back to Words", nextWord: "Continue", correct: "Correct!", streakBonus: "Streak Bonus!", wrong: "Wrong", noHearts: "Out of Hearts! Game Over.", levelUp: "Level Up!", mastered: "Mastered!", levelOf: "Level", of: "of", levelXpBonus: "Level Up Bonus", error: "Error generating quiz. Please retry.", hearts: "Hearts", xp: "XP", streak: "Streak" },
  vi: { chooseWord: "Choose a word to practice", noWords: "No saved words found!", noWordsHint: "Watch YouTube with bilingual subtitles to save words.", quizPrompt: "Which sentence uses the word correctly?", loading: "Loading AI-generated quiz...", backToWords: "Back to Words", nextWord: "Continue", correct: "Correct!", streakBonus: "Streak Bonus!", wrong: "Wrong", noHearts: "Out of Hearts! Game Over.", levelUp: "Level Up!", mastered: "Mastered!", levelOf: "Level", of: "of", levelXpBonus: "Level Up Bonus", error: "Error generating quiz. Please retry.", hearts: "Hearts", xp: "XP", streak: "Streak" },
  zh: { chooseWord: "Choose a word to practice", noWords: "No saved words found!", noWordsHint: "Watch YouTube with bilingual subtitles to save words.", quizPrompt: "Which sentence uses the word correctly?", loading: "Loading AI-generated quiz...", backToWords: "Back to Words", nextWord: "Continue", correct: "Correct!", streakBonus: "Streak Bonus!", wrong: "Wrong", noHearts: "Out of Hearts! Game Over.", levelUp: "Level Up!", mastered: "Mastered!", levelOf: "Level", of: "of", levelXpBonus: "Level Up Bonus", error: "Error generating quiz. Please retry.", hearts: "Hearts", xp: "XP", streak: "Streak" }
};
