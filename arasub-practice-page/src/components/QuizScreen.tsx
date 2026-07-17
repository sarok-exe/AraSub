import { useState, useEffect, useMemo, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ArrowLeft,
  Volume2,
  ChevronRight,
  Check,
  X,
  BookOpen,
  Zap,
  Sparkles,
} from "lucide-react";
import type { VocabWord, WordMasteryState, TrainingState, QuizPayload, LanguagePack } from "../types";
import type { ProgressiveExample } from "../types";

// Fallback examples when API is unavailable
function buildFallbackExamples(word: string, meaning: string): ProgressiveExample[] {
  return [
    {
      difficulty: 1,
      tense: "Present Simple",
      context: "Everyday conversation",
      correctSentence: `The word "${word}" is often used in daily ${meaning} contexts.`,
      wrongSentences: [
        `Yesterday, the word "${word}" was ${meaning} after the rain stopped.`,
        `Please "${word}" your homework before the class begins.`,
      ],
      explanation: `At a basic level, "${word}" is used as a descriptor in present tense statements about general truths or habits.`,
    },
    {
      difficulty: 2,
      tense: "Past Simple",
      context: "Narrative / Storytelling",
      correctSentence: `She ${word}ly demonstrated her skills during the competition last year.`,
      wrongSentences: [
        `They will ${word} the results every morning next week.`,
        `The ${word} of the situation was discussed by the committee.`,
      ],
      explanation: `In past tense, "${word}" describes completed actions or states that occurred at a specific time in the past.`,
    },
    {
      difficulty: 3,
      tense: "Present Perfect",
      context: "Academic / Professional",
      correctSentence: `Researchers have ${word}ly proven the theory through extensive experiments.`,
      wrongSentences: [
        `The ${word} process is being reviewed by the team tomorrow.`,
        `He ${word}s to the office every single day without fail.`,
      ],
      explanation: `Using "${word}" in present perfect connects past actions to the present moment, common in academic and professional writing.`,
    },
  ];
}

interface QuizScreenProps {
  word: string;
  savedVocab: VocabWord[];
  gameState: TrainingState;
  onAnswer: (word: string, isCorrect: boolean) => void;
  onComplete: () => void;
  onBack: () => void;
  msgs: LanguagePack;
  onTTS: (word: string) => void;
}

export default function QuizScreen({
  word,
  savedVocab,
  gameState,
  onAnswer,
  onComplete,
  onBack,
  msgs,
  onTTS,
}: QuizScreenProps) {
  const [quizData, setQuizData] = useState<QuizPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentStep, setCurrentStep] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [completed, setCompleted] = useState(false);
  const [score, setScore] = useState(0);

  // Fetch quiz data
  useEffect(() => {
    let cancelled = false;

    async function loadQuiz() {
      setLoading(true);
      setError(null);

      try {
        const targetLang = localStorage.getItem("targetLanguage") || "en";
        const res = await fetch("/api/generate_quiz", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ word, targetLang, progressive: true }),
        });

        if (!res.ok) throw new Error("API error");
        const data = await res.json();

        if (!cancelled) {
          // If API returned examples, use them; otherwise build fallback
          const examples: ProgressiveExample[] = data.examples?.length
            ? data.examples
            : buildFallbackExamples(word, data.meaning || word);
          
          setQuizData({
            word: data.word || word,
            meaning: data.meaning || word,
            phonetic: data.phonetic,
            partOfSpeech: data.partOfSpeech,
            examples,
          });
        }
      } catch {
        if (!cancelled) {
          // Fallback: generate examples locally
          const fallbackQuiz: QuizPayload = {
            word,
            meaning: word,
            examples: buildFallbackExamples(word, word),
          };
          setQuizData(fallbackQuiz);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadQuiz();
    return () => { cancelled = true; };
  }, [word]);

  const currentExample = quizData?.examples[currentStep];
  const totalSteps = quizData?.examples.length || 0;
  const isLastStep = currentStep >= totalSteps - 1;

  const shuffledOptions = useMemo(() => {
    if (!currentExample) return [];
    const options = [
      { text: currentExample.correctSentence, isCorrect: true, id: 0 },
      ...currentExample.wrongSentences.map((s, i) => ({
        text: s,
        isCorrect: false,
        id: i + 1,
      })),
    ];
    // Shuffle
    for (let i = options.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [options[i], options[j]] = [options[j], options[i]];
    }
    return options;
  }, [currentExample]);

  const handleSelect = (idx: number, isCorrect: boolean) => {
    if (selectedOption !== null) return;
    setSelectedOption(idx);
    onAnswer(word, isCorrect);
    if (isCorrect) setScore((s) => s + 1);
  };

  const handleNext = () => {
    if (isLastStep) {
      setCompleted(true);
    } else {
      setCurrentStep((s) => s + 1);
      setSelectedOption(null);
    }
  };

  const difficultyColors = ["#58cc02", "#0078D7", "#881798"];
  const difficultyLabels = ["Beginner", "Intermediate", "Advanced"];

  // Loading state
  if (loading) {
    return (
      <div className="min-h-screen w-full bg-[#0f0f0f] flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-[#0078D7]/20 border-t-[#0078D7] rounded-full animate-spin mx-auto mb-4" />
          <p className="text-sm text-gray-400 animate-pulse">{msgs.loading}</p>
        </div>
      </div>
    );
  }

  // Error state
  if (error || !quizData) {
    return (
      <div className="min-h-screen w-full bg-[#0f0f0f] flex items-center justify-center">
        <div className="text-center max-w-sm">
          <p className="text-red-400 text-sm mb-4">{error || msgs.error}</p>
          <button
            onClick={onBack}
            className="px-6 py-3 bg-[#1e1e1e] border border-[#333] text-white rounded-xl text-sm font-bold cursor-pointer hover:bg-[#252525] transition"
          >
            {msgs.backToWords}
          </button>
        </div>
      </div>
    );
  }

  // Completed state
  if (completed) {
    const wordState = gameState.words[word];
    return (
      <div className="min-h-screen w-full bg-[#0f0f0f] flex items-center justify-center p-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center max-w-sm"
        >
          <div className="w-20 h-20 mx-auto mb-6 rounded-3xl bg-gradient-to-br from-[#FFB900] to-[#ffd700] flex items-center justify-center shadow-xl">
            <Sparkles className="w-10 h-10 text-black" />
          </div>
          <h2 className="text-3xl font-black font-display text-white mb-2">
            {msgs.levelUp}
          </h2>
          <p className="text-gray-400 mb-6">
            You completed all {totalSteps} steps for{" "}
            <span className="text-white font-bold">"{word}"</span>
          </p>
          <div className="bg-[#1a1a2e] border border-[#2a2a4a] rounded-2xl p-6 mb-6">
            <div className="text-4xl font-black text-[#FFB900] mb-1">+{score * 10}</div>
            <div className="text-sm text-gray-400">{msgs.xp}</div>
          </div>
          {wordState && (
            <div className="flex items-center justify-center gap-2 mb-6">
              {[1, 2, 3, 4, 5].map((lvl) => (
                <div
                  key={lvl}
                  className={`w-8 h-8 rounded-lg border text-sm font-black flex items-center justify-center ${
                    lvl <= wordState.level
                      ? lvl >= 5
                        ? "bg-[#FFB900] border-[#FFB900] text-black"
                        : "bg-[#0078D7] border-[#0078D7] text-white"
                      : "bg-transparent border-[#333] text-[#333]"
                  }`}
                >
                  {lvl}
                </div>
              ))}
            </div>
          )}
          <div className="flex gap-3">
            <button
              onClick={onBack}
              className="flex-1 py-3.5 bg-[#1e1e1e] border border-[#333] text-white rounded-xl text-sm font-bold cursor-pointer hover:bg-[#252525] transition"
            >
              {msgs.backToWords}
            </button>
            <button
              onClick={onComplete}
              className="flex-1 py-3.5 bg-gradient-to-r from-[#0078D7] to-[#005a9e] text-white rounded-xl text-sm font-black cursor-pointer hover:from-[#0088e8] hover:to-[#0068b8] transition uppercase tracking-wider"
            >
              {msgs.finish}
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-[#0f0f0f] flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-[#0f0f0f]/80 backdrop-blur-xl border-b border-[#1e1e1e] px-4 md:px-8 py-4">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <button
            onClick={onBack}
            className="flex items-center gap-2 text-gray-400 hover:text-white transition cursor-pointer group"
          >
            <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
            <span className="text-sm font-bold">{msgs.backToWords}</span>
          </button>

          <div className="flex items-center gap-2 text-sm text-gray-400">
            <BookOpen className="w-4 h-4" />
            <span className="font-bold">
              {msgs.step} {currentStep + 1}/{totalSteps}
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-2xl mx-auto p-4 md:p-8">
        {/* Word display */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-8"
        >
          <div className="flex items-center justify-center gap-3 mb-2">
            <h1 className="text-4xl md:text-5xl font-black font-display text-white tracking-tight">
              {word}
            </h1>
            <button
              onClick={() => onTTS(word)}
              className="p-2.5 bg-[#1e1e1e] hover:bg-[#252525] text-gray-400 hover:text-white rounded-xl transition cursor-pointer border border-[#333]"
            >
              <Volume2 className="w-5 h-5" />
            </button>
          </div>
          {quizData.phonetic && (
            <p className="text-sm text-gray-500 font-mono">{quizData.phonetic}</p>
          )}
          {quizData.meaning !== word && (
            <p className="text-lg text-gray-300 mt-1">{quizData.meaning}</p>
          )}
          {quizData.partOfSpeech && (
            <span className="inline-block mt-2 text-[11px] px-2.5 py-1 bg-[#1e1e1e] text-gray-400 rounded-full border border-[#333] font-medium">
              {quizData.partOfSpeech}
            </span>
          )}
        </motion.div>

        {/* Step indicator + difficulty */}
        <div className="flex items-center justify-between mb-6">
          {/* Difficulty badges */}
          <div className="flex gap-2">
            {quizData.examples.map((ex, i) => (
              <div
                key={i}
                className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider transition-all ${
                  i === currentStep
                    ? "text-black shadow-lg"
                    : i < currentStep
                    ? "text-white/40 border border-white/10"
                    : "border border-white/5 text-gray-600"
                }`}
                style={{
                  backgroundColor: i === currentStep ? difficultyColors[i] || "#0078D7" : "transparent",
                }}
              >
                {i + 1}
              </div>
            ))}
          </div>

          {/* Tense + context */}
          <div className="text-right">
            <div className="text-xs text-gray-400 font-medium">{currentExample?.tense}</div>
            <div className="text-[11px] text-gray-500">{currentExample?.context}</div>
          </div>
        </div>

        {/* Question */}
        <motion.div
          key={currentStep}
          initial={{ opacity: 0, x: 40 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -40 }}
          className="bg-[#1a1a2e] border border-[#2a2a4a] rounded-2xl p-6 mb-6"
        >
          <div className="flex items-center gap-2 mb-3">
            <Zap className="w-4 h-4" style={{ color: difficultyColors[currentStep] || "#0078D7" }} />
            <span className="text-xs font-bold uppercase tracking-wider" style={{ color: difficultyColors[currentStep] || "#0078D7" }}>
              {difficultyLabels[currentStep] || `Level ${currentStep + 1}`}
            </span>
          </div>
          <p className="text-base md:text-lg text-white font-bold leading-relaxed">
            {msgs.quizPrompt}
          </p>
        </motion.div>

        {/* Options */}
        <AnimatePresence mode="wait">
          <motion.div
            key={currentStep}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="space-y-3"
          >
            {shuffledOptions.map((opt, idx) => {
              let stateClass = "border-[#2a2a4a] hover:border-[#0078D7] hover:bg-[#1a1a2e]";
              if (selectedOption !== null) {
                if (opt.isCorrect) {
                  stateClass = "border-[#58cc02] bg-[#58cc02]/10";
                } else if (selectedOption === idx) {
                  stateClass = "border-[#ef5350] bg-[#ef5350]/10";
                } else {
                  stateClass = "border-[#2a2a4a] opacity-40";
                }
              }

              return (
                <button
                  key={`${currentStep}-${idx}`}
                  onClick={() => handleSelect(idx, opt.isCorrect)}
                  disabled={selectedOption !== null}
                  className={`w-full text-left p-4 md:p-5 rounded-xl border-2 transition-all flex items-start gap-4 cursor-pointer ${
                    selectedOption === null ? "active:scale-[0.99]" : ""
                  } ${stateClass}`}
                >
                  {/* Number badge */}
                  <div
                    className={`w-8 h-8 shrink-0 rounded-lg border-2 flex items-center justify-center text-xs font-black transition-colors ${
                      selectedOption !== null && opt.isCorrect
                        ? "bg-[#58cc02] border-[#58cc02] text-white"
                        : selectedOption === idx
                        ? "bg-[#ef5350] border-[#ef5350] text-white"
                        : "bg-[#0f0f1f] border-[#333] text-gray-500"
                    }`}
                  >
                    {selectedOption !== null && opt.isCorrect ? (
                      <Check className="w-4 h-4" />
                    ) : selectedOption === idx ? (
                      <X className="w-4 h-4" />
                    ) : (
                      idx + 1
                    )}
                  </div>

                  {/* Text */}
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm md:text-base leading-relaxed ${
                      selectedOption !== null && opt.isCorrect
                        ? "text-[#58cc02] font-bold"
                        : selectedOption === idx
                        ? "text-[#ef5350] font-bold"
                        : "text-white font-medium"
                    }`}>
                      {opt.text}
                    </p>
                  </div>
                </button>
              );
            })}
          </motion.div>
        </AnimatePresence>

        {/* Feedback + explanation */}
        <AnimatePresence>
          {selectedOption !== null && currentExample && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="mt-6"
            >
              <div
                className={`p-5 rounded-xl border ${
                  shuffledOptions[selectedOption]?.isCorrect
                    ? "bg-[#58cc02]/5 border-[#58cc02]/20"
                    : "bg-[#ef5350]/5 border-[#ef5350]/20"
                }`}
              >
                <div className="flex items-center gap-2 mb-2">
                  {shuffledOptions[selectedOption]?.isCorrect ? (
                    <>
                      <Check className="w-5 h-5 text-[#58cc02]" />
                      <span className="text-[#58cc02] font-black text-sm uppercase tracking-wider">
                        {msgs.correct} +10 XP
                      </span>
                    </>
                  ) : (
                    <>
                      <X className="w-5 h-5 text-[#ef5350]" />
                      <span className="text-[#ef5350] font-black text-sm uppercase tracking-wider">
                        {msgs.wrong}
                      </span>
                    </>
                  )}
                </div>
                <p className="text-sm text-gray-300 leading-relaxed">
                  {currentExample.explanation}
                </p>
              </div>

              {/* Continue button */}
              <button
                onClick={handleNext}
                className="w-full mt-4 py-4 bg-gradient-to-r from-[#0078D7] to-[#005a9e] hover:from-[#0088e8] hover:to-[#0068b8] text-white font-black text-sm rounded-xl transition active:scale-[0.98] flex items-center justify-center gap-2 uppercase tracking-wider cursor-pointer"
              >
                {isLastStep ? msgs.finish : msgs.continue_}
                <ChevronRight className="w-4 h-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* XP counter */}
        <div className="mt-8 flex items-center justify-center gap-4 text-sm text-gray-500">
          <span>⭐ +{score * 10} XP earned</span>
        </div>
      </main>
    </div>
  );
}
