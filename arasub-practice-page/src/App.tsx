import { useState, useEffect, useMemo, useCallback } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { Screen, VocabWord, TrainingState, AuthUser, LanguagePack } from "./types";
import { SEED_VOCABULARY, LANG_MESSAGES_DOCK } from "./data";
import NavGrid from "./components/NavGrid";
import AuthModal from "./components/AuthModal";
import PracticeBoard from "./components/PracticeBoard";
import QuizScreen from "./components/QuizScreen";
import ProgressScreen from "./components/ProgressScreen";
import SettingsScreen from "./components/SettingsScreen";

// ── Screen transition variants ──────────────────────────────────────────
const screenVariants = {
  initial: (screen: Screen) => ({
    opacity: 0,
    scale: screen === "home" ? 0.96 : 1,
    y: screen === "home" ? 0 : 40,
  }),
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: 0.35, ease: [0.16, 1, 0.3, 1] },
  },
  exit: (screen: Screen) => ({
    opacity: 0,
    scale: screen === "home" ? 1 : 0.96,
    y: screen === "home" ? 0 : -30,
    transition: { duration: 0.25, ease: [0.5, 0, 1, 0.5] },
  }),
};

// ── Default training state ──────────────────────────────────────────────
function defaultTrainingState(): TrainingState {
  return {
    xp: 40,
    hearts: 5,
    streak: 2,
    words: {
      ubiquitous: { correct: 3, wrong: 1, level: 1 },
      diligent: { correct: 8, wrong: 0, level: 2 },
      ephemeral: { correct: 2, wrong: 2, level: 1 },
      pristine: { correct: 1, wrong: 0, level: 1 },
      adversity: { correct: 0, wrong: 3, level: 1 },
    },
  };
}

export default function App() {
  // ── Core state ──────────────────────────────────────────────────────────────────
  const [currentScreen, setCurrentScreen] = useState<Screen>("home");
  const [screenDirection, setScreenDirection] = useState<number>(1);
  const [user, setUser] = useState<AuthUser | null>(() => {
    const cached = localStorage.getItem("arasub_user");
    return cached ? JSON.parse(cached) : null;
  });
  const [authOpen, setAuthOpen] = useState(false);
  const [selectedWord, setSelectedWord] = useState<string | null>(null);

  const [savedVocab, setSavedVocab] = useState<VocabWord[]>(() => {
    const cached = localStorage.getItem("arasub_vocab");
    return cached ? JSON.parse(cached) : SEED_VOCABULARY;
  });

  const [gameState, setGameState] = useState<TrainingState>(() => {
    const cached = localStorage.getItem("arasub_training");
    return cached ? JSON.parse(cached) : defaultTrainingState();
  });

  const [targetLang, setTargetLang] = useState<string>(() => {
    return localStorage.getItem("arasub_lang") || "en";
  });

  // ── Persistence ─────────────────────────────────────────────────────────────────
  useEffect(() => {
    localStorage.setItem("arasub_vocab", JSON.stringify(savedVocab));
  }, [savedVocab]);
  useEffect(() => {
    localStorage.setItem("arasub_training", JSON.stringify(gameState));
  }, [gameState]);
  useEffect(() => {
    localStorage.setItem("arasub_lang", targetLang);
  }, [targetLang]);

  // ── Derived / helpers ──────────────────────────────────────────────────────────
  const msgs = useMemo<LanguagePack>(
    () => LANG_MESSAGES_DOCK[targetLang] || LANG_MESSAGES_DOCK.en,
    [targetLang]
  );

  const navigate = useCallback((screen: Screen) => {
    setScreenDirection(1);
    setCurrentScreen(screen);
  }, []);

  const goBack = useCallback(() => {
    setScreenDirection(-1);
    setCurrentScreen("home");
  }, []);

  // ── Sound ─────────────────────────────────────────────────────────────────────
  const playTone = useCallback(
    (frequencies: number[], waveType: OscillatorType, duration: number) => {
      try {
        const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
        const now = audioCtx.currentTime;
        frequencies.forEach((freq, idx) => {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = waveType;
          osc.frequency.setValueAtTime(freq, now + idx * (duration / frequencies.length));
          gain.gain.setValueAtTime(0.12, now + idx * (duration / frequencies.length));
          gain.gain.exponentialRampToValueAtTime(
            0.001,
            now + (idx + 1) * (duration / frequencies.length) - 0.015
          );
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(now + idx * (duration / frequencies.length));
          osc.stop(now + (idx + 1) * (duration / frequencies.length));
        });
      } catch {
        // Audio not available
      }
    },
    []
  );

  const playCorrect = useCallback(
    () => playTone([523.25, 659.25, 783.99], "sine", 0.35),
    [playTone]
  );
  const playIncorrect = useCallback(
    () => playTone([300, 150], "sawtooth", 0.3),
    [playTone]
  );

  const handleTTS = useCallback((word: string) => {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(word);
      utterance.lang = "en-US";
      window.speechSynthesis.speak(utterance);
    }
  }, []);

  // ── Auth ──────────────────────────────────────────────────────────────────────
  const handleAuth = useCallback((authUser: AuthUser) => {
    setUser(authUser);
    setCurrentScreen("practice");
  }, []);

  const handleLogout = useCallback(() => {
    setUser(null);
    localStorage.removeItem("arasub_user");
    setCurrentScreen("home");
  }, []);

  // ── Practice logic ────────────────────────────────────────────────────────────
  const handleStartQuiz = useCallback((word: string) => {
    setSelectedWord(word);
    setScreenDirection(1);
    setCurrentScreen("quiz");
  }, []);

  const handleQuizAnswer = useCallback(
    (word: string, isCorrect: boolean) => {
      if (isCorrect) {
        playCorrect();
      } else {
        playIncorrect();
      }

      setGameState((prev) => {
        const wordState = prev.words[word] || { correct: 0, wrong: 0, level: 1 };
        const updated = { ...wordState };

        if (isCorrect) {
          updated.correct += 1;
          const levelReq = updated.level * 5;
          if (updated.correct >= levelReq && updated.level < 5) {
            updated.level += 1;
            updated.correct = 0;
          }
        } else {
          updated.wrong += 1;
        }

        return {
          ...prev,
          xp: prev.xp + (isCorrect ? 10 : 0),
          hearts: isCorrect ? prev.hearts : Math.max(0, prev.hearts - 1),
          streak: isCorrect ? prev.streak + 1 : 0,
          words: { ...prev.words, [word]: updated },
        };
      });
    },
    [playCorrect, playIncorrect]
  );

  const handleQuizComplete = useCallback(() => {
    setSelectedWord(null);
    setCurrentScreen("practice");
  }, []);

  const handleDeleteWord = useCallback((word: string) => {
    setSavedVocab((prev) => prev.filter((v) => v.word !== word));
    setGameState((prev) => {
      const next = { ...prev.words };
      delete next[word];
      return { ...prev, words: next };
    });
  }, []);

  const handleResetProgress = useCallback(() => {
    if (confirm("Reset all progress? This cannot be undone.")) {
      setGameState(defaultTrainingState());
    }
  }, []);

  // ── Render helpers ────────────────────────────────────────────────────────────
  const screenContent = () => {
    switch (currentScreen) {
      case "home":
        return (
          <NavGrid
            onNavigate={navigate}
            onOpenAuth={() => setAuthOpen(true)}
            msgs={msgs}
            user={user}
            xp={gameState.xp}
            streak={gameState.streak}
          />
        );
      case "practice":
        return (
          <PracticeBoard
            savedVocab={savedVocab}
            gameState={gameState}
            onStartQuiz={handleStartQuiz}
            onBack={goBack}
            msgs={msgs}
            onTTS={handleTTS}
          />
        );
      case "quiz":
        return selectedWord ? (
          <QuizScreen
            word={selectedWord}
            savedVocab={savedVocab}
            gameState={gameState}
            onAnswer={handleQuizAnswer}
            onComplete={handleQuizComplete}
            onBack={() => {
              setSelectedWord(null);
              setCurrentScreen("practice");
            }}
            msgs={msgs}
            onTTS={handleTTS}
          />
        ) : null;
      case "progress":
        return (
          <ProgressScreen
            gameState={gameState}
            totalWords={savedVocab.length}
            onBack={goBack}
            msgs={msgs}
          />
        );
      case "settings":
        return (
          <SettingsScreen
            msgs={msgs}
            targetLang={targetLang}
            onSetLang={setTargetLang}
            user={user}
            onLogout={handleLogout}
            savedVocab={savedVocab}
            onDeleteWord={handleDeleteWord}
            onResetProgress={handleResetProgress}
            onBack={goBack}
          />
        );
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#0f0f0f] text-white font-sans overflow-x-hidden">
      <AnimatePresence mode="wait" custom={screenDirection}>
        <motion.div
          key={currentScreen + (selectedWord || "")}
          custom={screenDirection}
          variants={screenVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          className="w-full"
        >
          {screenContent()}
        </motion.div>
      </AnimatePresence>

      {/* Auth Modal (renders outside AnimatePresence to layer properly) */}
      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuth={handleAuth}
        msgs={msgs}
      />
    </div>
  );
}
