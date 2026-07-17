import { motion } from "motion/react";
import { ArrowLeft, Star, Flame, Heart, BookOpen, Trophy, Target } from "lucide-react";
import type { TrainingState, LanguagePack } from "../types";

interface ProgressScreenProps {
  gameState: TrainingState;
  totalWords: number;
  onBack: () => void;
  msgs: LanguagePack;
}

export default function ProgressScreen({ gameState, totalWords, onBack, msgs }: ProgressScreenProps) {
  const masteredCount = Object.values(gameState.words).filter((w) => w.level >= 5).length;
  const levelCounts = [0, 0, 0, 0, 0];
  Object.values(gameState.words).forEach((w) => {
    if (w.level >= 1 && w.level <= 5) levelCounts[w.level - 1]++;
  });

  const stats = [
    {
      icon: <Star className="w-6 h-6" />,
      label: msgs.totalXp,
      value: gameState.xp,
      color: "from-[#FFB900] to-[#ffd700]",
      bg: "bg-[#FFB900]/10",
    },
    {
      icon: <Flame className="w-6 h-6" />,
      label: msgs.streak,
      value: gameState.streak,
      color: "from-[#ff6b35] to-[#ff4500]",
      bg: "bg-[#ff6b35]/10",
    },
    {
      icon: <Heart className="w-6 h-6" />,
      label: msgs.hearts,
      value: gameState.hearts,
      color: "from-[#ef5350] to-[#e53935]",
      bg: "bg-[#ef5350]/10",
    },
    {
      icon: <BookOpen className="w-6 h-6" />,
      label: msgs.wordsLearned,
      value: totalWords,
      color: "from-[#00B7C3] to-[#008a94]",
      bg: "bg-[#00B7C3]/10",
    },
  ];

  return (
    <div className="min-h-screen w-full bg-[#0f0f0f] flex flex-col">
      <header className="sticky top-0 z-40 bg-[#0f0f0f]/80 backdrop-blur-xl border-b border-[#1e1e1e] px-4 md:px-8 py-4">
        <div className="max-w-4xl mx-auto flex items-center gap-3">
          <button
            onClick={onBack}
            className="flex items-center gap-2 text-gray-400 hover:text-white transition cursor-pointer group"
          >
            <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
            <span className="text-sm font-bold">{msgs.backToWords}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto p-4 md:p-8">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <h2 className="text-2xl md:text-3xl font-black font-display text-white mb-2">{msgs.progress}</h2>
          <p className="text-sm text-gray-400">{msgs.tagline}</p>
        </motion.div>

        {/* Stats grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          {stats.map((stat, i) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.08 }}
              className="bg-[#1a1a2e] border border-[#2a2a4a] rounded-2xl p-5 text-center"
            >
              <div className={`w-12 h-12 mx-auto mb-3 rounded-xl ${stat.bg} flex items-center justify-center`}>
                <div className={`bg-gradient-to-br ${stat.color} bg-clip-text text-transparent`}>
                  {stat.icon}
                </div>
              </div>
              <div className="text-2xl font-black text-white">{stat.value}</div>
              <div className="text-xs text-gray-400 mt-1">{stat.label}</div>
            </motion.div>
          ))}
        </div>

        {/* Level distribution */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="bg-[#1a1a2e] border border-[#2a2a4a] rounded-2xl p-6 mb-6"
        >
          <h3 className="text-sm font-black text-white mb-4 uppercase tracking-wider flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#FFB900]" />
            {msgs.levelOf} Distribution
          </h3>
          <div className="space-y-3">
            {[1, 2, 3, 4, 5].map((lvl) => {
              const count = levelCounts[lvl - 1];
              const maxCount = Math.max(...levelCounts, 1);
              const pct = (count / maxCount) * 100;
              return (
                <div key={lvl} className="flex items-center gap-3">
                  <div className="w-6 text-xs font-black text-gray-500 text-center">{lvl}</div>
                  <div className="flex-1 bg-[#0f0f1f] rounded-full h-4 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        lvl >= 5 ? "bg-[#FFB900]" : "bg-[#0078D7]"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="w-8 text-xs font-bold text-gray-400 text-right">{count}</div>
                </div>
              );
            })}
          </div>
        </motion.div>

        {/* Mastered words */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="bg-[#1a1a2e] border border-[#2a2a4a] rounded-2xl p-6"
        >
          <div className="flex items-center gap-2 mb-2">
            <Target className="w-5 h-5 text-[#FFB900]" />
            <h3 className="text-sm font-black text-white uppercase tracking-wider">{msgs.mastered}</h3>
          </div>
          <div className="text-3xl font-black text-[#FFB900]">{masteredCount}</div>
          <div className="text-xs text-gray-400 mt-1">
            {msgs.of} {totalWords} {msgs.wordsLearned.toLowerCase()}
          </div>
        </motion.div>
      </main>
    </div>
  );
}
