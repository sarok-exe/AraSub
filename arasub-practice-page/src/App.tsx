import { useState, useEffect, useMemo, FormEvent } from "react";
import { 
  Sparkles, 
  Flame, 
  Heart, 
  ArrowLeft, 
  Volume2, 
  RotateCcw, 
  Code, 
  Copy, 
  Plus, 
  Trash2, 
  Globe, 
  FileCode, 
  Check, 
  BookOpen, 
  Award,
  ExternalLink,
  Laptop
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { VocabWord, TrainingState, QuizPayload, LanguagePack } from "./types";
import { SEED_VOCABULARY, LANG_MESSAGES_DOCK } from "./data";

export default function App() {
  // Simulator State
  const [activeTab, setActiveTab] = useState<"sandbox" | "code">("sandbox");
  const [savedVocab, setSavedVocab] = useState<VocabWord[]>(() => {
    const cached = localStorage.getItem("vocab");
    return cached ? JSON.parse(cached) : SEED_VOCABULARY;
  });

  const [gameState, setGameState] = useState<TrainingState>(() => {
    const cached = localStorage.getItem("trainingState");
    if (cached) return JSON.parse(cached);
    return {
      xp: 40,
      hearts: 5,
      streak: 2,
      words: {
        ubiquitous: { correct: 3, wrong: 1, level: 1 },
        diligent: { correct: 8, wrong: 0, level: 2 }
      }
    };
  });

  const [targetLang, setTargetLang] = useState<string>(() => {
    return localStorage.getItem("targetLanguage") || "ar";
  });

  // Editor states
  const [newWordInput, setNewWordInput] = useState("");
  const [alertText, setAlertText] = useState<string | null>(null);

  // Active quiz playing states
  const [activeView, setActiveView] = useState<"grid" | "quiz">("grid");
  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizData, setQuizData] = useState<QuizPayload | null>(null);
  const [shuffledOptions, setShuffledOptions] = useState<{ text: string; isCorrect: boolean }[]>([]);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [celebrationDialog, setCelebrationDialog] = useState<{ active: boolean; word: string; newLevel: number }>({
    active: false,
    word: "",
    newLevel: 1
  });
  const [activeConfetti, setActiveConfetti] = useState<boolean>(false);

  // Static HTML export container
  const [rawCode, setRawCode] = useState<string>("");
  const [isCopied, setIsCopied] = useState(false);

  // Sync state values on changes
  useEffect(() => {
    localStorage.setItem("vocab", JSON.stringify(savedVocab));
  }, [savedVocab]);

  useEffect(() => {
    localStorage.setItem("trainingState", JSON.stringify(gameState));
  }, [gameState]);

  useEffect(() => {
    localStorage.setItem("targetLanguage", targetLang);
  }, [targetLang]);

  // Load the standalone HTML code for our viewer tab
  useEffect(() => {
    fetch("/training.html")
      .then(res => res.text())
      .then(text => setRawCode(text))
      .catch(err => {
        console.error("error fetching source HTML:", err);
        setRawCode("<!-- Error loading training.html. Please ensure file exists in /public/training.html -->");
      });
  }, []);

  // UI translations dynamically loaded
  const msgs = useMemo<LanguagePack>(() => {
    return LANG_MESSAGES_DOCK[targetLang] || LANG_MESSAGES_DOCK.en;
  }, [targetLang]);

  // Sound Synth via Web Audio API
  const playSynthesizerTone = (frequencies: number[], waveType: OscillatorType, duration: number) => {
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const now = audioCtx.currentTime;
      frequencies.forEach((freq, idx) => {
        const osc = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();
        osc.type = waveType;
        osc.frequency.setValueAtTime(freq, now + idx * (duration / frequencies.length));
        gainNode.gain.setValueAtTime(0.12, now + idx * (duration / frequencies.length));
        gainNode.gain.exponentialRampToValueAtTime(0.001, now + (idx + 1) * (duration / frequencies.length) - 0.015);
        osc.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        osc.start(now + idx * (duration / frequencies.length));
        osc.stop(now + (idx + 1) * (duration / frequencies.length));
      });
    } catch (err) {
      console.warn("AudioContext failed to initialize (blocked by gesture policies):", err);
    }
  };

  const playCorrectSound = () => playSynthesizerTone([523.25, 659.25, 783.99], "sine", 0.35); // C5 -> E5 -> G5
  const playIncorrectSound = () => playSynthesizerTone([300, 150], "sawtooth", 0.3);
  const playCelebrationSound = () => playSynthesizerTone([523.25, 587.33, 659.25, 783.99, 1046.50], "sine", 0.45); // Ascending Arpeggio

  const triggerTTS = (wordToSpeak: string) => {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(wordToSpeak);
      utterance.lang = "en-US";
      window.speechSynthesis.speak(utterance);
    } else {
      triggerNotification("Text-to-speech is not supported in this browser.");
    }
  };

  const triggerNotification = (text: string) => {
    setAlertText(text);
    setTimeout(() => {
      setAlertText((current) => current === text ? null : current);
    }, 4500);
  };

  // Vocabulary Management
  const addNewWord = (e: FormEvent) => {
    e.preventDefault();
    const cleanWord = newWordInput.trim().toLowerCase();
    if (!cleanWord) return;

    if (savedVocab.some(item => item.word === cleanWord)) {
      triggerNotification(`"${cleanWord}" is already in your vocabulary bank!`);
      return;
    }

    const updated = [{ word: cleanWord, added: Date.now() }, ...savedVocab];
    setSavedVocab(updated);
    setNewWordInput("");
    triggerNotification(`Added "${cleanWord}" to saved vocabulary!`);
  };

  const deleteWord = (wordToDelete: string) => {
    setSavedVocab(savedVocab.filter(item => item.word !== wordToDelete));
    const nextWords = { ...gameState.words };
    delete nextWords[wordToDelete];
    setGameState({
      ...gameState,
      words: nextWords
    });
    triggerNotification(`Removed "${wordToDelete}"`);
  };

  const resetProgress = () => {
    if (confirm("Are you sure you want to reset all XP score progress, levels, and hearts back to default?")) {
      setGameState({
        xp: 0,
        hearts: 5,
        streak: 0,
        words: {}
      });
      triggerNotification("Simulator training progress completely reset!");
    }
  };

  // Practice round logic
  const startPracticeRound = async (word: string) => {
    setSelectedWord(word);
    setSelectedOption(null);
    setQuizData(null);
    setQuizLoading(true);
    setActiveView("quiz");

    try {
      const response = await fetch("/api/generate_quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ word, targetLang })
      });
      const data = await response.json();

      setQuizData(data);

      // Create shuffled option cards
      const options = [
        { text: data.correctSentence, isCorrect: true },
        { text: data.wrongSentence1, isCorrect: false },
        { text: data.wrongSentence2, isCorrect: false }
      ];

      // Shuffle
      for (let i = options.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [options[i], options[j]] = [options[j], options[i]];
      }

      setShuffledOptions(options);
    } catch (err) {
      console.error("AI quiz generation error:", err);
      // Fallback
      const baseMock = {
        correctSentence: `We hiked deep into the forest and found a pristine, untouched lake.`,
        wrongSentence1: `She felt extremely pristine after running the long marathon in the afternoon.`,
        wrongSentence2: `Can you please pristine the paper so I can finish writing my assignment?`,
        meaning: targetLang === "ar" ? "نقي / بكر - خالي من الشوائب" : "pristine - in its original pure state",
        usageNote: targetLang === "ar" ? "تُستخدم لوصف الأماكن الطبيعية البكر أو الأشياء النظيفة تماماً." : "Commonly used to describe clear nature or untouched settings."
      };
      setQuizData(baseMock);
      setShuffledOptions([
        { text: baseMock.correctSentence, isCorrect: true },
        { text: baseMock.wrongSentence1, isCorrect: false },
        { text: baseMock.wrongSentence2, isCorrect: false }
      ].sort(() => Math.random() - 0.5));
    } finally {
      setQuizLoading(false);
    }
  };

  // Submit Answer
  const submitAnswer = (idx: number, opt: { text: string; isCorrect: boolean }) => {
    if (selectedOption !== null || !selectedWord) return;
    setSelectedOption(idx);

    const wordState = gameState.words[selectedWord] || { correct: 0, wrong: 0, level: 1 };
    let currentCorrect = wordState.correct;
    let currentLevel = wordState.level;

    if (opt.isCorrect) {
      playCorrectSound();
      const currentStreak = gameState.streak + 1;
      let addedXp = 10;
      if (currentStreak >= 3) {
        addedXp += 5;
      }

      let nextXp = gameState.xp + addedXp;
      currentCorrect += 1;

      const levelRequirement = currentLevel * 5;
      let levelUpDetected = false;

      if (currentCorrect >= levelRequirement && currentLevel < 5) {
        currentLevel += 1;
        currentCorrect = 0; // reset progress on promotion
        nextXp += 20; // Promotion bonus
        levelUpDetected = true;
      }

      setGameState({
        ...gameState,
        xp: nextXp,
        streak: currentStreak,
        words: {
          ...gameState.words,
          [selectedWord]: {
            correct: currentCorrect,
            wrong: wordState.wrong,
            level: currentLevel
          }
        }
      });

      if (levelUpDetected) {
        setActiveConfetti(true);
        setTimeout(() => {
          setCelebrationDialog({
            active: true,
            word: selectedWord,
            newLevel: currentLevel
          });
          playCelebrationSound();
        }, 500);
      }

    } else {
      playIncorrectSound();
      const nextHearts = Math.max(0, gameState.hearts - 1);
      
      setGameState({
        ...gameState,
        streak: 0,
        hearts: nextHearts,
        words: {
          ...gameState.words,
          [selectedWord]: {
            ...wordState,
            wrong: wordState.wrong + 1
          }
        }
      });

      if (nextHearts <= 0) {
        triggerNotification(msgs.noHearts);
        // Reset hearts back to 5 so user can continue playing
        setTimeout(() => {
          setGameState(prev => ({
            ...prev,
            hearts: 5,
            streak: 0
          }));
          setActiveView("grid");
        }, 3000);
      }
    }
  };

  // Copy code to clipboard action
  const copyHtmlCode = () => {
    navigator.clipboard.writeText(rawCode).then(() => {
      setIsCopied(true);
      triggerNotification("Standalone HTML code copied directly to clipboard!");
      setTimeout(() => setIsCopied(false), 2000);
    });
  };

  return (
    <div className="min-h-screen w-full bg-[#0f0f0f] text-gray-100 flex flex-col font-sans selection:bg-[#1cb0f6] selection:text-white">
      {/* Upper Navigation Rail */}
      <header className="border-b-4 border-[#333333] bg-[#1a1a1a] px-6 py-4 flex flex-wrap items-center justify-between gap-4 sticky top-0 z-40 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-gradient-to-tr from-blue-600 to-indigo-600 rounded-xl shadow-lg ring-1 ring-blue-400">
            <Laptop className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-black font-display tracking-tight text-white flex items-center gap-2">
              AraSub Extension Simulator
              <span className="text-xs px-2 py-0.5 bg-blue-500/10 text-blue-400 rounded-full border border-blue-500/20 font-mono">v1.2</span>
            </h1>
            <p className="text-xs text-gray-400 font-mono">Active Chrome context simulated beautifully</p>
          </div>
        </div>

        {/* View Workspace selection tabs */}
        <div className="flex gap-1.5 bg-[#080a0f] p-1 rounded-xl border-2 border-[#333333]">
          <button
            onClick={() => setActiveTab("sandbox")}
            className={`px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-all duration-200 flex items-center gap-2 cursor-pointer ${
              activeTab === "sandbox"
                ? "bg-[#1cb0f6] text-black shadow-sm"
                : "text-gray-400 hover:text-white"
            }`}
          >
            <Sparkles className="w-4 h-4" />
            Play & Training Arena
          </button>
          <button
            onClick={() => setActiveTab("code")}
            className={`px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-all duration-200 flex items-center gap-2 cursor-pointer ${
              activeTab === "code"
                ? "bg-[#1cb0f6] text-black shadow-sm"
                : "text-gray-400 hover:text-white"
            }`}
          >
            <Code className="w-4 h-4" />
            Standalone code (training.html)
          </button>
        </div>
      </header>

      {/* Floating System Announcements */}
      <AnimatePresence>
        {alertText && (
          <motion.div
            initial={{ opacity: 0, y: 30, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="fixed bottom-6 left-6 z-50 bg-[#1e1e1e] border-2 border-b-4 border-[#333333] text-gray-200 px-5 py-4 rounded-xl shadow-2xl flex items-center gap-3 backdrop-blur-md max-w-sm"
          >
            <div className="w-2 h-2 rounded-full bg-blue-400 animate-ping shrink-0" />
            <span className="text-xs font-semibold font-mono leading-relaxed">{alertText}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <main className="flex-1 w-full max-w-7xl mx-auto p-4 md:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* TAB 1: SANDBOX PLAYGROUND */}
        {activeTab === "sandbox" ? (
          <>
            {/* Left Frame: The Mobile Duolingo Interface Viewport */}
            <div className="lg:col-span-7 flex flex-col items-center">
              <div className="w-full max-w-[500px] bg-[#0f0f0f] border-4 border-b-8 border-[#333333] rounded-[32px] overflow-hidden shadow-2xl relative min-h-[660px] flex flex-col ring-1 ring-[#1b2230]">
                {/* Simulated Phone Top Cap */}
                <div className="h-6 bg-[#0c0f17] flex justify-between items-center px-6 text-[10px] font-mono text-gray-500 select-none">
                  <span>AraSub Chrome Frame</span>
                  <div className="flex gap-1.5 items-center">
                    <span className="w-1.5 h-1.5 rounded-full bg-green-400" />
                    <span>storage.local: Online</span>
                  </div>
                </div>

                {/* Training Top Header Panel */}
                <div className="bg-[#1e1e1e] border-b-2 border-[#333333] p-4 flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-3">
                    {activeView === "quiz" && (
                      <button 
                        onClick={() => setActiveView("grid")}
                        className="p-1.5 text-gray-400 hover:text-white rounded-lg hover:bg-[#252525] transition cursor-pointer"
                        title="Back to grid"
                      >
                        <ArrowLeft className="w-4 h-4 stroke-[3]" />
                      </button>
                    )}
                    <span className="text-xs font-extrabold uppercase tracking-widest text-[#aaaaaa] font-mono">
                      {activeView === "quiz" ? "Practice" : "Saved Vocab"}
                    </span>
                  </div>

                  <div className="flex items-center gap-4">
                    {/* XP stats */}
                    <div className="stat-badge text-[#ffd700] hover:scale-105 transition" title="XP balance">
                      <span className="text-lg">⭐</span>
                      <span className="text-sm font-black">{gameState.xp}</span>
                    </div>

                    {/* Streak stats */}
                    <div className="stat-badge text-[#ff6b35] hover:scale-105 transition" title="Daily streak">
                      <span className="text-lg">🔥</span>
                      <span className="text-sm font-black">{gameState.streak}</span>
                    </div>

                    {/* Hearts stats */}
                    <div className="stat-badge text-[#ef5350] hover:scale-105 transition" title="Hearts left">
                      <span className="text-lg">❤️</span>
                      <span className="text-sm font-black">{gameState.hearts}</span>
                    </div>
                  </div>
                </div>

                {/* Interactive Dynamic View Space */}
                <div className="p-5 flex-1 flex flex-col bg-[#0f0f0f]">
                  {activeView === "grid" ? (
                    <div className="flex-1 flex flex-col">
                      <div className="mb-4">
                        <h3 className="text-md font-bold font-display text-white mb-1">
                          {msgs.chooseWord}
                        </h3>
                        <p className="text-xs text-gray-400">
                          {msgs.noWordsHint}
                        </p>
                      </div>

                      {savedVocab.length === 0 ? (
                        <div className="flex-1 flex flex-col items-center justify-center text-center p-8 duo-card my-4">
                          <span className="text-4xl mb-3">📺</span>
                          <h4 className="text-sm font-black text-white mb-1">{msgs.noWords}</h4>
                          <p className="text-xs text-gray-400 max-w-xs">{msgs.noWordsHint}</p>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-4 mt-2">
                          {savedVocab.map((item) => {
                            const wordState = gameState.words[item.word] || { correct: 0, wrong: 0, level: 1 };
                            const wordLevel = wordState.level || 1;
                            const isMastered = wordLevel >= 5;
                            const levelReq = wordLevel * 5;
                            const progressPercent = Math.min(100, (wordState.correct / levelReq) * 100);

                            return (
                              <motion.div
                                key={item.word}
                                whileHover={{ y: -2 }}
                                onClick={() => startPracticeRound(item.word)}
                                className={`p-4 cursor-pointer flex flex-col justify-between min-h-[118px] transition-all relative duo-card ${
                                  isMastered 
                                    ? "border-[#ffd700]! shadow-[0_4px_12px_rgba(255,215,0,0.1)] hover:bg-[#252525]" 
                                    : "hover:bg-[#252525]"
                                }`}
                              >
                                {isMastered && (
                                  <div className="absolute top-2 right-2 bg-[#ffd700] text-black text-[9px] font-black px-1.5 py-0.5 rounded uppercase font-display tracking-wider">
                                    {msgs.mastered}
                                  </div>
                                )}
                                <div className="text-sm font-black text-white word-break font-display">
                                  {item.word}
                                </div>
                                
                                <div className="mt-4">
                                  <div className="flex justify-between items-center text-[10px] text-gray-400 mb-1 font-bold">
                                    <span>
                                      {isMastered ? msgs.mastered : `${msgs.levelOf || "Level"} ${wordLevel}/5`}
                                    </span>
                                    <span>
                                      {wordState.correct}/{levelReq}
                                    </span>
                                  </div>
                                  <div className="progress-bar-bg h-3.5 w-full overflow-hidden">
                                    <div 
                                      className="progress-bar-fill rounded-full"
                                      style={{ 
                                        width: `${progressPercent}%`,
                                        background: isMastered ? 'linear-gradient(90deg, #ffd700, #ffb700)' : 'linear-gradient(90deg, #58cc02, #84d845)'
                                      }}
                                    />
                                  </div>
                                </div>
                              </motion.div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col">
                      {/* Interactive Quiz Mode */}
                      {quizLoading ? (
                        <div className="flex-1 flex flex-col items-center justify-center p-12">
                          <div className="w-10 h-10 border-4 border-blue-500/20 border-t-blue-500 rounded-full animate-spin mb-4" />
                          <p className="text-xs text-gray-400 font-medium animate-pulse">{msgs.loading}</p>
                        </div>
                      ) : (
                        quizData && (
                          <div className="flex-1 flex flex-col">
                            {/* Level Progress Indicator */}
                            <div className="mb-4">
                              <div className="flex justify-between items-center text-xs text-gray-400 mb-1.5 font-bold">
                                <span className="flex items-center gap-1 text-[#1cb0f6]">
                                  <BookOpen className="w-3.5 h-3.5" />
                                  {msgs.levelOf} {gameState.words[selectedWord!]?.level || 1}/5
                                </span>
                                <span>
                                  {gameState.words[selectedWord!]?.correct || 0}/{(gameState.words[selectedWord!]?.level || 1) * 5}
                                </span>
                              </div>
                              <div className="progress-bar-bg h-4 w-full overflow-hidden">
                                <div 
                                  className="progress-bar-fill rounded-full"
                                  style={{ 
                                    width: `${((gameState.words[selectedWord!]?.correct || 0) / ((gameState.words[selectedWord!]?.level || 1) * 5)) * 100}%` 
                                  }}
                                />
                              </div>
                            </div>

                            {/* Question Panel */}
                            <div className="bg-[#1e1e1e] border-2 border-b-4 border-[#333333] p-5 rounded-2xl mb-4 text-center">
                              <div className="flex items-center justify-between mb-2">
                                <span className="text-xs px-2.5 py-1 bg-white/5 text-gray-400 rounded-lg border border-white/10 font-bold tracking-widest uppercase font-mono">
                                  Vocabulary Training
                                </span>
                                <button 
                                  onClick={() => triggerTTS(selectedWord!)}
                                  className="p-2 bg-[#252525] hover:bg-[#333333] text-white rounded-lg transition active:scale-95 cursor-pointer border border-[#444]"
                                  title="Listen Pronunciation"
                                >
                                  <Volume2 className="w-4 h-4 text-[#1cb0f6]" />
                                </button>
                              </div>

                              <h1 className="word-display text-[#1cb0f6] mt-2 mb-1">
                                {selectedWord}
                              </h1>
                              <h2 className="text-xl font-serif italic text-white/95 mb-4">
                                {quizData.meaning}
                              </h2>

                              <p className="text-sm text-gray-300 leading-relaxed font-bold border-t border-[#333333] pt-3">
                                أي جملة تستخدم الكلمة بشكل صحيح؟
                                <span className="block text-xs text-gray-500 mt-1 font-medium">{msgs.quizPrompt}</span>
                              </p>
                            </div>

                            {/* Interactive Options Cards */}
                            <div className="flex flex-col gap-3">
                              {shuffledOptions.map((opt, idx) => {
                                let cardStyle = "duo-card w-full hover:bg-[#252525] text-left p-4.5 flex items-center gap-4 text-sm font-bold cursor-pointer text-white";
                                if (selectedOption !== null) {
                                  if (opt.isCorrect) {
                                    cardStyle = "duo-card bg-[#132f4c] border-[#1a73e8]! text-[#1cb0f6] w-full text-left p-4.5 flex items-center gap-4 text-sm font-bold cursor-default";
                                  } else if (selectedOption === idx) {
                                    cardStyle = "duo-card bg-[#3a1111] border-[#ef5350]! text-[#ef5350] w-full text-left p-4.5 flex items-center gap-4 text-sm font-bold cursor-default";
                                  } else {
                                    cardStyle = "duo-card opacity-30 w-full text-left p-4.5 flex items-center gap-4 text-sm font-bold cursor-default";
                                  }
                                }

                                return (
                                  <button
                                    key={idx}
                                    onClick={() => submitAnswer(idx, opt)}
                                    disabled={selectedOption !== null}
                                    className={`${cardStyle}`}
                                  >
                                    <div className={`w-8 h-8 shrink-0 flex items-center justify-center border-2 rounded-lg font-extrabold text-xs transition-colors ${
                                      selectedOption !== null && opt.isCorrect
                                        ? "border-[#1a73e8] bg-[#1a73e8]/20 text-[#1cb0f6]"
                                        : selectedOption === idx
                                        ? "border-red-500 bg-[#ef5350]/20 text-red-400"
                                        : "border-[#333333] text-gray-500 bg-black/10"
                                    }`}>
                                      {idx + 1}
                                    </div>
                                    <p className="flex-1 text-sm leading-relaxed font-bold">{opt.text}</p>
                                  </button>
                                );
                              })}
                            </div>

                            {/* Option Explanatory Guidelines Feedback */}
                            {selectedOption !== null && (
                              <div className={`mt-4 p-4 rounded-xl border leading-relaxed ${
                                shuffledOptions[selectedOption].isCorrect 
                                  ? "bg-emerald-500/5 border-emerald-500/20 text-emerald-300"
                                  : "bg-red-500/5 border-red-500/20 text-red-300"
                              }`}>
                                <h4 className="text-xs font-bold uppercase tracking-wider mb-1 flex items-center gap-1.5 font-display">
                                  {shuffledOptions[selectedOption].isCorrect ? "⭐ Correct!" : "❌ Incorrect"}
                                </h4>
                                <p className="text-xs text-gray-300 leading-relaxed font-sans">
                                  {shuffledOptions[selectedOption].isCorrect 
                                    ? `Great selection! You've claimed +10 XP towards mastery.`
                                    : `Oops! That wasn't the right sentence mapping.`
                                  }
                                </p>
                                {quizData.usageNote && (
                                  <p className="text-[11px] text-gray-400 mt-2 italic font-mono border-t border-white/5 pt-2">
                                    {quizData.usageNote}
                                  </p>
                                )}
                              </div>
                            )}

                            {/* Trigger Controls bottom */}
                            <div className="mt-auto pt-6 flex flex-col gap-3">
                              <button
                                onClick={() => setActiveView("grid")}
                                disabled={selectedOption === null}
                                className="w-full py-4 btn-primary text-md text-center flex items-center justify-center cursor-pointer uppercase tracking-widest disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                {msgs.nextWord}
                              </button>
                              <button
                                onClick={() => setActiveView("grid")}
                                className="w-full py-3 btn-secondary-duo text-sm text-center flex items-center justify-center cursor-pointer uppercase tracking-widest"
                              >
                                {msgs.backToWords}
                              </button>
                            </div>
                          </div>
                        )
                      )}
                    </div>
                  )}
                </div>

                {/* Level Up Success Notification Dialog Modal */}
                <AnimatePresence>
                  {celebrationDialog.active && (
                    <motion.div 
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="absolute inset-0 bg-black/80 flex items-center justify-center p-4 z-50 backdrop-blur-sm"
                    >
                      <motion.div 
                        initial={{ scale: 0.9, y: 20 }}
                        animate={{ scale: 1, y: 0 }}
                        exit={{ scale: 0.9 }}
                        className="bg-[#161c2a] border-4 border-[#ffd700] p-6 rounded-[24px] text-center max-w-sm w-full shadow-2xl relative"
                      >
                        <span className="text-5xl block animate-bounce mb-3">🏆</span>
                        <h3 className="text-xl font-extrabold text-[#ffd700] font-display mb-1">
                          {msgs.levelUp}
                        </h3>
                        <p className="text-xs text-gray-300 mb-4 leading-relaxed">
                          You promoted <span className="font-bold text-white">"{celebrationDialog.word}"</span> to Level {celebrationDialog.newLevel}!
                        </p>
                        <div className="bg-[#1f293d] border border-white/5 p-3 rounded-xl mb-6">
                          <span className="text-xs text-[#ffd700] font-bold">
                            +20 XP Promotion Bonus!
                          </span>
                        </div>
                        <button
                          onClick={() => setCelebrationDialog(prev => ({ ...prev, active: false }))}
                          className="w-full py-3 bg-yellow-500 hover:bg-yellow-600 text-black font-extrabold text-xs  rounded-xl transition active:scale-95 cursor-pointer"
                        >
                          Awesome!
                        </button>
                      </motion.div>
                    </motion.div>
                  )}
                </AnimatePresence>

              </div>
            </div>

            {/* Right Frame: Interactive State controls & Sandbox Config Suite */}
            <div className="lg:col-span-5 flex flex-col gap-6">
              
              {/* Target Language Preference Setup */}
              <div className="bg-[#1e1e1e] border-2 border-b-4 border-[#333333] p-5 rounded-2xl">
                <div className="flex items-center gap-2 mb-4 text-[#1cb0f6]">
                  <Globe className="w-5 h-5" />
                  <h3 className="text-xs font-black font-display uppercase tracking-widest text-white">
                    Target Language / UI Language
                  </h3>
                </div>
                <p className="text-xs text-gray-400 mb-3 leading-relaxed">
                  Bilingual watchcards are written inside the target learning language. Choose your native language code below to see the entire simulator vocabulary and interface text translate.
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { code: "ar", label: "العربية" },
                    { code: "en", label: "English" },
                    { code: "es", label: "Español" },
                    { code: "de", label: "Deutsch" },
                    { code: "fr", label: "Français" },
                    { code: "ja", label: "日本語" },
                    { code: "ko", label: "한국어" },
                    { code: "pt", label: "Português" },
                  ].map((lang) => (
                    <button
                      key={lang.code}
                      onClick={() => setTargetLang(lang.code)}
                      className={`py-2 px-1 text-[11px] rounded-lg font-black transition-all border-2 cursor-pointer ${
                        targetLang === lang.code
                          ? "bg-[#1cb0f6] text-black border-[#1cb0f6]"
                          : "bg-[#0f0f0f] border-[#333333] text-gray-400 hover:text-white"
                      }`}
                    >
                      {lang.label}
                    </button>
                  ))}
                </div>
                <div className="mt-3 text-[10px] text-gray-500 font-mono">
                  Active targetLang variable code: <span className="text-[#1cb0f6] font-semibold">{targetLang}</span>
                </div>
              </div>

              {/* Add Custom Vocabulary Words */}
              <div className="bg-[#1e1e1e] border-2 border-b-4 border-[#333333] p-5 rounded-2xl">
                <div className="flex items-center gap-2 mb-4 text-[#ffd700]">
                  <Plus className="w-5 h-5" />
                  <h3 className="text-xs font-black font-display uppercase tracking-widest text-white">
                    Save New Words
                  </h3>
                </div>
                <form onSubmit={addNewWord} className="flex gap-2 mb-4">
                  <input
                    type="text"
                    value={newWordInput}
                    onChange={(e) => setNewWordInput(e.target.value)}
                    placeholder="e.g. pristine, meticulous, serene"
                    className="flex-1 bg-[#0f0f0f] border-2 border-[#333333] text-xs px-3.5 py-3 rounded-xl focus:outline-none focus:border-[#1cb0f6] font-bold"
                  />
                  <button
                    type="submit"
                    className="p-3 bg-[#58cc02] hover:bg-[#46a302] border-b-4 border-[#307001] active:border-b-2 text-white rounded-xl transition cursor-pointer flex items-center justify-center font-black text-xs gap-1 uppercase tracking-wider"
                  >
                    Add
                  </button>
                </form>

                {/* List words of Vocabulary in Simulator */}
                <h4 className="text-xs font-black uppercase tracking-widest text-gray-400 mb-2">
                  Active Practice Word List ({savedVocab.length})
                </h4>
                <div className="flex flex-wrap gap-1.5 max-h-[140px] overflow-y-auto bg-[#0f0f0f] p-2.5 rounded-xl border-2 border-[#333333]">
                  {savedVocab.map((v) => (
                    <div 
                      key={v.word} 
                      className="px-2.5 py-1 bg-[#1e1e1e] border-2 border-b-4 border-[#333333] text-[11px] text-white rounded-lg flex items-center gap-1.5 font-bold"
                    >
                      <span>{v.word}</span>
                      <button 
                        type="button"
                        onClick={() => deleteWord(v.word)}
                        className="text-gray-500 hover:text-red-400 p-0.5 transition"
                        title="Delete word"
                      >
                        <Trash2 className="w-3 h-3 cursor-pointer" />
                      </button>
                    </div>
                  ))}
                  {savedVocab.length === 0 && (
                    <span className="text-[11px] text-gray-400 py-1">No words saved.</span>
                  )}
                </div>
              </div>

              {/* Training Progress settings controllers */}
              <div className="bg-[#1e1e1e] border-2 border-b-4 border-[#333333] p-5 rounded-2xl flex flex-col gap-3.5">
                <div className="flex items-center gap-2 text-indigo-400">
                  <Award className="w-5 h-5" />
                  <h3 className="text-xs font-black font-display uppercase tracking-widest text-white">
                    Simulator Controls
                  </h3>
                </div>
                <p className="text-xs text-gray-400 leading-relaxed">
                  Alter vocabulary parameters to simulate level-up achievements and test sound transitions.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => {
                      setGameState(prev => ({ ...prev, hearts: 5 }));
                      triggerNotification("Hearts replenished back to 5!");
                    }}
                    className="py-2.5 bg-[#0f0f0f] border-2 border-b-4 border-red-500/20 text-xs font-black text-red-400 hover:text-red-300 rounded-xl transition cursor-pointer"
                  >
                    Full Hearts (+5)
                  </button>
                  <button
                    onClick={() => {
                      setGameState(prev => ({ ...prev, xp: prev.xp + 50 }));
                      triggerNotification("Granted +50 Experience points!");
                    }}
                    className="py-2.5 bg-[#0f0f0f] border-2 border-b-4 border-yellow-500/20 text-xs font-black text-yellow-500 hover:text-yellow-400 rounded-xl transition cursor-pointer"
                  >
                    Grant +50 XP ⭐
                  </button>
                </div>
                <div className="border-t border-[#333333] pt-3.5 flex justify-between items-center">
                  <button
                    onClick={resetProgress}
                    className="text-xs font-black text-red-500 hover:text-red-400 flex items-center gap-1.5 cursor-pointer uppercase tracking-wider"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset All Training State
                  </button>
                </div>
              </div>

            </div>
          </>
        ) : (
          /* TAB 2: EXTENSION STANDALONE CODE */
          <div className="lg:col-span-12 bg-[#1e1e1e] border-2 border-b-4 border-[#333333] p-6 rounded-2xl shadow-xl flex flex-col gap-6">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-4 border-b border-[#242c3d]">
              <div>
                <h3 className="text-md font-bold font-display text-white flex items-center gap-2">
                  <FileCode className="w-5 h-5 text-blue-400 animate-pulse" />
                  Your Self-Contained Extension File: <span className="font-mono text-xs text-gray-400 bg-black/40 px-2 py-0.5 rounded border border-white/5">training.html</span>
                </h3>
                <p className="text-xs text-gray-400 mt-1 max-w-xl">
                  Drop this single file immediately into your Chrome extension folder. It runs standard chrome.storage and messaging listeners and adapts seamlessly to standard browsing contexts too.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={copyHtmlCode}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition cursor-pointer font-bold text-xs flex items-center gap-2 active:scale-95 shrink-0"
                >
                  {isCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {isCopied ? "Copied!" : "Copy Code to Clipboard"}
                </button>
                <a
                  href="/training.html"
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2.5 border border-gray-700 hover:bg-gray-800 text-gray-300 rounded-xl transition font-bold text-xs flex items-center gap-1.5 shrink-0"
                >
                  Launch Live File
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            {/* Step-by-Step setup guidelines inside Exporter page */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-[#0a0d14] p-4 rounded-xl border border-[#20293d] text-xs">
              <div className="space-y-1">
                <div className="font-extrabold text-blue-400">1. Create HTML File</div>
                <p className="text-gray-400 leading-relaxed">
                  Save this complete file into your project source as <code className="text-white font-mono bg-white/5 px-1 py-0.5 rounded">training.html</code> or similar.
                </p>
              </div>
              <div className="space-y-1">
                <div className="font-extrabold text-indigo-400">2. Configure active tab</div>
                <p className="text-gray-400 leading-relaxed">
                  Open it inside the Chrome Extension context using <code className="text-white font-mono bg-white/5 px-1 py-0.5 rounded">chrome.tabs.create({"{"} url: "training.html" {"}"})</code>.
                </p>
              </div>
              <div className="space-y-1">
                <div className="font-extrabold text-purple-400">3. Background script</div>
                <p className="text-gray-400 leading-relaxed">
                  Ensure the extension background page listens to <code className="text-white font-mono bg-white/5 px-1 py-0.5 rounded">GENERATE_QUIZ</code> messages to query the Gemini API.
                </p>
              </div>
            </div>

            {/* Code Mirror Preview Block */}
            <div className="w-full relative mt-1 bg-[#0b0f19] border border-[#232c3f] rounded-xl overflow-hidden shadow-inner max-h-[500px]">
              <div className="h-8 bg-[#070b12] flex items-center justify-between px-4 border-b border-[#232c3f] text-[10px] font-mono text-gray-500">
                <span>training.html &bull; Standard UTF-8 Code block</span>
                <span>{rawCode.length} Characters</span>
              </div>
              <pre className="text-left font-mono text-xs text-gray-300 overflow-auto p-4 md:p-5 max-h-[460px] leading-relaxed select-all">
                {rawCode}
              </pre>
            </div>
          </div>
        )}
      </main>

      {/* Footer system status */}
      <footer className="mt-auto px-6 py-4 border-t border-[#1b2230] bg-[#0c0f17] text-center text-xs text-gray-500 font-mono flex flex-col sm:flex-row justify-between items-center gap-2">
        <span>AraSub Duolingo-Style practice workspace simulator</span>
        <span>Environment Status: Sandboxed &bull; Port 3000 Active</span>
      </footer>
    </div>
  );
}
