import { useMemo } from "react";
import { motion } from "motion/react";
import {
  ArrowLeft,
  Flame,
  Heart,
  Star,
  Volume2,
  Search,
} from "lucide-react";
import type { VocabWord, WordMasteryState, TrainingState, LanguagePack } from "../types";

interface PracticeBoardProps {
  savedVocab: VocabWord[];
  gameState: TrainingState;
  onStartQuiz: (word: string) => void;
  onBack: () => void;
  msgs: LanguagePack;
  onTTS: (word: string) => void;
}

export default function PracticeBoard({
  savedVocab,
  gameState,
  onStartQuiz,
  onBack,
  msgs,
  onTTS,
}: PracticeBoardProps) {
  const sortedVocab = useMemo(() => {
    return [...savedVocab].sort((a, b) => {
      const stateA = gameState.words[a.word];
      const stateB = gameState.words[b.word];
      const levelA = stateA?.level || 1;
      const levelB = stateB?.level || 1;
      // Sort by level ascending (easier words first)
      if (levelA !== levelB) return levelA - levelB;
      return b.added - a.added;
    });
  }, [savedVocab, gameState.words]);

  const masteredCount = useMemo(
    () => Object.values(gameState.words).filter((w) => w.level >= 5).length,
    [gameState.words]
  );

  return (
    <div className="min-h-screen w-full bg-[#0f0f0f] flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-[#0f0f0f]/80 backdrop-blur-xl border-b border-[#1e1e1e] px-4 md:px-8 py-4">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <button
            onClick={onBack}
            className="flex items-center gap-2 text-gray-400 hover:text-white transition cursor-pointer group"
          >
            <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
            <span className="text-sm font-bold">{msgs.backToWords}</span>
          </button>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5 text-[#FFB900] font-black text-sm">
              <Star className="w-4 h-4 fill-[#FFB900]" />
              <span>{gameState.xp}</span>
            </div>
            <div className="flex items-center gap-1.5 text-[#ff6b35] font-black text-sm">
              <Flame className="w-4 h-4" />
              <span>{gameState.streak}</span>
            </div>
            <div className="flex items-center gap-1.5 text-[#ef5350] font-black text-sm">
              <Heart className="w-4 h-4 fill-[#ef5350]" />
              <span>{gameState.hearts}</span>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto p-4 md:p-8">
        {/* Stats overview */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <h2 className="text-2xl md:text-3xl font-black font-display text-white mb-2">
            {msgs.vocabulary}
          </h2>
          <div className="flex flex-wrap gap-4 text-sm">
            <span className="text-gray-400">
              {savedVocab.length} {msgs.wordsLearned}
            </span>
            <span className="text-gray-500">·</span>
            <span className="text-[#FFB900]">
              {masteredCount} {msgs.mastered}
            </span>
            <span className="text-gray-500">·</span>
            <span className="text-[#58cc02]">
              Level 1 {msgs.currentLevel}
            </span>
          </div>
        </motion.div>

        {/* Vocab grid */}
        {sortedVocab.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-20 h-20 rounded-2xl bg-[#1e1e1e] flex items-center justify-center mb-4">
              <Search className="w-8 h-8 text-gray-500" />
            </div>
            <h3 className="text-lg font-bold text-white mb-1">{msgs.noWords}</h3>
            <p className="text-sm text-gray-400 max-w-xs">{msgs.noWordsHint}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {sortedVocab.map((item, index) => {
              const wordState: WordMasteryState = gameState.words[item.word] || {
                correct: 0,
                wrong: 0,
                level: 1,
              };
              const isMastered = wordState.level >= 5;
              const levelReq = wordState.level * 5;
              const progressPercent = Math.min(100, (wordState.correct / levelReq) * 100);

              return (
                <motion.div
                  key={item.word}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05, duration: 0.3 }}
                  whileHover={{ y: -4 }}
                  className="relative bg-[#1a1a2e] border border-[#2a2a4a] rounded-2xl p-5 cursor-pointer group overflow-hidden"
                  onClick={() => onStartQuiz(item.word)}
                >
                  {/* Hover glow */}
                  <div className="absolute inset-0 bg-gradient-to-br from-white/[0.02] to-transparent opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />

                  {/* Mastered badge */}
                  {isMastered && (
                    <div className="absolute top-3 right-3 bg-[#FFB900] text-black text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider">
                      {msgs.mastered}
                    </div>
                  )}

                  {/* Word */}
                  <div className="flex items-center gap-2 mb-3">
                    <h3 className="text-lg font-black font-display text-white group-hover:text-[#0078D7] transition-colors">
                      {item.word}
                    </h3>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onTTS(item.word);
                      }}
                      className="p-1.5 text-gray-500 hover:text-[#0078D7] transition cursor-pointer rounded-lg hover:bg-white/5"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Level */}
                  <div className="flex items-center gap-2 mb-3">
                    {[1, 2, 3, 4, 5].map((lvl) => (
                      <div
                        key={lvl}
                        className={`w-5 h-5 rounded-md border text-[10px] font-black flex items-center justify-center transition-colors ${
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

                  {/* Progress bar */}
                  <div className="bg-[#0f0f1f] rounded-full h-2 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isMastered
                          ? "bg-gradient-to-r from-[#FFB900] to-[#ffd700]"
                          : "bg-gradient-to-r from-[#0078D7] to-[#00B7C3]"
                      }`}
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>

                  <div className="flex justify-between mt-1.5 text-[11px] text-gray-500 font-medium">
                    <span>
                      {msgs.levelOf} {wordState.level}/5
                    </span>
                    <span>
                      {wordState.correct}/{levelReq}
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
