// --- Structured Error System ---
function ERR(code, message, context, data) {
  const err = {
    type: "ARA_ERROR",
    code: code,
    message: message,
    context: context || "training.unknown",
    timestamp: Date.now(),
    data: data || null
  };
  console.warn(`[${err.context}] ${err.code}: ${err.message}`, data || "");
  return err;
}

// --- Multi-language UI strings ---
const LANG_MESSAGES = {
  ar: {
    chooseWord: "اختر كلمة للتدرب عليها",
    noWords: "لا توجد كلمات محفوظة بعد.",
    noWordsHint: "انقر على كلمة في ترجمة يوتيوب، ثم احفظها.",
    quizPrompt: "أي جملة تستخدم الكلمة بشكل صحيح؟",
    loading: "جارٍ التحميل...",
    backToWords: "← العودة إلى الكلمات",
    nextWord: "→ الكلمة التالية",
    correct: "✅ صحيح! +10 XP",
    streakBonus: "🔥 +10 XP + مكافأة التتابع +5 XP!",
    wrong: "❌ ليس تماماً! استمر في المحاولة.",
    noHearts: "💔 لا توجد قلوب متبقية! حاول لاحقاً.",
    levelUp: "⬆ المستوى",
    mastered: "🌟 أتقنت الكلمة!",
    levelOf: "المستوى",
    of: "من",
    levelXpBonus: "🌟 +20 XP",
    chooseWordTitle: "اختر كلمة للتدرب",
    error: "خطأ:",
    hearts: "قلوب",
    xp: "نقاط",
    streak: "تتابع",
  },
  en: {
    chooseWord: "Choose a word to practice",
    noWords: "No words saved yet.",
    noWordsHint: 'Click a subtitle word on YouTube, then "Save to Vocab".',
    quizPrompt: "Which sentence uses the word correctly?",
    loading: "Loading...",
    backToWords: "← Back to Words",
    nextWord: "Next Word →",
    correct: "✅ Correct! +10 XP",
    streakBonus: "🔥 +10 XP + Streak bonus +5 XP!",
    wrong: "❌ Not quite! Keep trying.",
    noHearts: "💔 No hearts left! Try again later.",
    levelUp: "⬆ Level",
    mastered: "⭐ Mastered!",
    levelOf: "Level",
    of: "of",
    levelXpBonus: "🌟 +20 XP",
    chooseWordTitle: "Choose a word to practice",
    error: "Error:",
    hearts: "hearts",
    xp: "XP",
    streak: "Streak",
  },
};

const LANG_NAMES = {
  ar: "Arabic", de: "German", es: "Spanish", fr: "French",
  hi: "Hindi", id: "Indonesian", ja: "Japanese", ko: "Korean",
  pt: "Portuguese", ru: "Russian", tr: "Turkish", vi: "Vietnamese",
  zh: "Chinese", en: "English"
};

let userLang = "en";
function t(key) { return LANG_MESSAGES[userLang]?.[key] || LANG_MESSAGES.en[key] || key; }

// --- State ---
let vocab = [];
let state = { xp: 0, hearts: 5, streak: 0, words: {} };
let currentWord = null;
let currentQuiz = null;
let answered = false;
let currentView = 'words';
let isProcessing = false;

// --- DOM refs ---
const $ = (id) => document.getElementById(id);
const wordGrid = $('word-grid');
const emptyState = $('empty-state');
const viewWords = $('view-words');
const viewQuiz = $('view-quiz');
const quizWord = $('quiz-word');
const quizMeaning = $('quiz-meaning');
const quizOptions = $('quiz-options');
const quizFeedback = $('quiz-feedback');
const btnNext = $('btn-next');
const statXp = $('stat-xp');
const statHearts = $('stat-hearts');
const statStreak = $('stat-streak');
const progressLabel = $('progress-word');
const progressBar = $('progress-bar');
const confettiContainer = $('confetti-container');
const btnBack = $('btn-back');

// --- Audio (Web Audio API) ---
let audioCtx = null;

function getAudioCtx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return audioCtx;
}

function playCorrectSound() {
  try {
    const ctx = getAudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(659.25, ctx.currentTime + 0.1);
    osc.frequency.linearRampToValueAtTime(783.99, ctx.currentTime + 0.2);
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.3);
  } catch (e) { ERR("AUDIO_CORRECT_FAILED", e.message, "training.audio"); }
}

function playWrongSound() {
  try {
    const ctx = getAudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(300, ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(150, ctx.currentTime + 0.25);
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.3);
  } catch (e) { ERR("AUDIO_WRONG_FAILED", e.message, "training.audio"); }
}

function playLevelUpSound() {
  try {
    const ctx = getAudioCtx();
    const notes = [523.25, 587.33, 659.25, 783.99, 1046.50];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      const t = ctx.currentTime + i * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.01, t + 0.15);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  } catch (e) { ERR("AUDIO_LEVELUP_FAILED", e.message, "training.audio"); }
}

// --- Confetti ---
function showConfetti() {
  const colors = ['#4CAF50', '#FFD700', '#FF6B35', '#1a73e8', '#e040fb', '#00bcd4'];
  for (let i = 0; i < 30; i++) {
    const piece = document.createElement('div');
    piece.className = 'confetti-piece';
    piece.style.left = Math.random() * 100 + '%';
    piece.style.top = '-10px';
    piece.style.background = colors[Math.floor(Math.random() * colors.length)];
    piece.style.width = (4 + Math.random() * 6) + 'px';
    piece.style.height = (4 + Math.random() * 6) + 'px';
    piece.style.animationDuration = (1.5 + Math.random() * 1.5) + 's';
    piece.style.animationDelay = (Math.random() * 0.3) + 's';
    confettiContainer.appendChild(piece);
    setTimeout(() => piece.remove(), 3000);
  }
}

// --- State persistence ---
function loadState() {
  return new Promise((resolve) => {
    chrome.storage.local.get({ vocab: [], trainingState: null }, (st) => {
      vocab = st.vocab || [];
      if (st.trainingState) {
        state = st.trainingState;
      } else {
        state = { xp: 0, hearts: 5, streak: 0, words: {} };
      }
      // Also load user language
      chrome.storage.sync.get("targetLanguage", (r) => {
        userLang = LANG_NAMES[r.targetLanguage] ? r.targetLanguage : "en";
        resolve();
      });
    });
  });
}

function saveState(cb) {
  chrome.storage.local.set({ trainingState: state }, () => {
    // Sync to server if logged in (fire-and-forget)
    chrome.runtime.sendMessage({ type: "SYNC_TRAINING", payload: {
      xp: state.xp,
      hearts: state.hearts,
      streak: state.streak,
      words: state.words
    }}, () => {});
    if (cb) cb();
  });
}

// --- Header update ---
function updateHeader() {
  statXp.textContent = '⭐ ' + state.xp + ' ' + t('xp');
  const hearts = '❤️'.repeat(Math.max(0, state.hearts)) + '🖤'.repeat(Math.max(0, 5 - state.hearts));
  statHearts.textContent = hearts;
  if (state.streak > 0) {
    statStreak.style.display = 'inline';
    statStreak.textContent = '🔥 ' + state.streak;
  } else {
    statStreak.style.display = 'none';
  }
  // Update word grid badges if visible
  if (currentView === 'words') updateWordBadges();
}

// --- Word grid ---
function updateWordBadges() {
  document.querySelectorAll('.word-card').forEach((card) => {
    const word = card.dataset.word;
    const wd = state.words[word];
    if (wd) {
      const badge = card.querySelector('.level-badge');
      if (badge) badge.textContent = 'Level ' + wd.level + ' (' + wd.correct + '/' + (wd.level * 5) + ')';
      const fill = card.querySelector('.mastery-fill');
      if (fill) fill.style.width = Math.min(100, (wd.correct / (wd.level * 5)) * 100) + '%';
      if (wd.level >= 5) card.classList.add('mastered');
    }
  });
}

function renderWordGrid() {
  if (!vocab.length) {
    wordGrid.innerHTML = '';
    emptyState.style.display = 'block';
    const p = emptyState.querySelector('p');
    const hint = emptyState.querySelector('.hint');
    if (p) p.textContent = t('noWords');
    if (hint) hint.textContent = t('noWordsHint');
    return;
  }
  emptyState.style.display = 'none';
  wordGrid.innerHTML = vocab.sort((a, b) => b.added - a.added).map((v) => {
    const wd = state.words[v.word] || { correct: 0, wrong: 0, level: 1 };
    const pct = Math.min(100, (wd.correct / Math.max(1, wd.level * 5)) * 100);
    const mastered = wd.level >= 5 ? 'mastered' : '';
    return `<div class="word-card ${mastered}" data-word="${v.word.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">
      <span class="word">${v.word.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</span>
      <span class="level-badge">${t('levelOf')} ${wd.level} (${wd.correct}/${wd.level * 5})</span>
      <div class="mastery-bar"><div class="mastery-fill" style="width:${pct}%"></div></div>
    </div>`;
  }).join('');

  wordGrid.querySelectorAll('.word-card').forEach((card) => {
    card.addEventListener('click', () => {
      const word = card.dataset.word;
      if (word) startQuiz(word);
    });
  });
}

// --- Quiz ---
function startQuiz(word) {
  if (isProcessing) return;
  isProcessing = true;
  currentWord = word;
  answered = false;
  currentQuiz = null;
  btnNext.style.display = 'none';
  quizFeedback.className = 'quiz-feedback';
  quizFeedback.innerHTML = '';
  quizOptions.innerHTML = '';
  quizWord.textContent = word;
  quizMeaning.textContent = t('loading');
  switchView('quiz');

  chrome.runtime.sendMessage({ type: "GENERATE_QUIZ", payload: { word, targetLang: userLang } }, (resp) => {
    isProcessing = false;
    if (!resp || !resp.success) {
      const errMsg = resp?.error || 'Could not generate quiz';
      ERR("QUIZ_START_FAILED", errMsg, "training.startQuiz", { word });
      quizMeaning.textContent = t('error') + ' ' + errMsg;
      btnNext.style.display = 'block';
      btnNext.textContent = t('backToWords');
      return;
    }
    currentQuiz = resp.data;
    renderQuiz(resp.data);
  });
}

function renderQuiz(data) {
  quizMeaning.textContent = data.meaning || '';
  document.querySelector('.quiz-prompt').textContent = t('quizPrompt');

  // Build array and shuffle
  const options = [
    { text: data.correctSentence, correct: true },
    { text: data.wrongSentence1, correct: false },
    { text: data.wrongSentence2, correct: false },
  ];
  shuffle(options);

  quizOptions.innerHTML = options.map((opt, i) =>
    `<div class="quiz-option" data-index="${i}" data-correct="${opt.correct}">
      ${opt.text}
      <span class="indicator"></span>
    </div>`
  ).join('');

  quizOptions.querySelectorAll('.quiz-option').forEach((el) => {
    el.addEventListener('click', () => {
      if (!answered) handleAnswer(el);
    });
  });

  // Update progress for this word
  updateProgress(currentWord);
}

function handleAnswer(el) {
  if (answered) return;
  answered = true;

  const isCorrect = el.dataset.correct === 'true';
  const options = quizOptions.querySelectorAll('.quiz-option');

  options.forEach((opt) => opt.classList.add('disabled'));

  const correctEl = Array.from(options).find((opt) => opt.dataset.correct === 'true');
  const indicator = el.querySelector('.indicator');

  if (isCorrect) {
    el.classList.add('correct');
    if (indicator) indicator.textContent = '✅';
    state.xp += 10;
    state.streak += 1;
    const wd = getWordData(currentWord);
    wd.correct += 1;
    checkLevelUp(wd);

    if (state.streak >= 3) {
      state.xp += 5;
      quizFeedback.className = 'quiz-feedback correct-feedback';
      quizFeedback.innerHTML = '<span class="fb-icon">🔥</span> ' + t('streakBonus');
      statStreak.style.animation = 'fire-glow 0.5s';
      setTimeout(() => { statStreak.style.animation = ''; }, 500);
    } else {
      quizFeedback.className = 'quiz-feedback correct-feedback';
      quizFeedback.innerHTML = '<span class="fb-icon">✅</span> ' + t('correct');
    }

    playCorrectSound();
    updateHeader();
    saveState();
  } else {
    el.classList.add('wrong');
    if (indicator) indicator.textContent = '❌';
    if (correctEl) correctEl.classList.add('reveal-correct');
    const ci = correctEl?.querySelector('.indicator');
    if (ci) ci.textContent = '✅';
    state.hearts = Math.max(0, state.hearts - 1);
    state.streak = 0;
    const wd = getWordData(currentWord);
    wd.wrong += 1;

    quizFeedback.className = 'quiz-feedback wrong-feedback';
    quizFeedback.innerHTML = '<span class="fb-icon">❌</span> ' + t('wrong');

    playWrongSound();
    updateHeader();
    saveState();

    if (state.hearts === 0) {
      setTimeout(() => gameOver(), 1000);
      return;
    }
  }

  updateProgress(currentWord);
  btnNext.style.display = 'block';
}

function getWordData(word) {
  if (!state.words[word]) {
    state.words[word] = { correct: 0, wrong: 0, level: 1 };
  }
  return state.words[word];
}

function checkLevelUp(wd) {
  const needed = wd.level * 5;
  if (wd.correct >= needed && wd.level < 5) {
    wd.level += 1;
    wd.correct = 0;
    playLevelUpSound();
    showConfetti();
    const msg = wd.level >= 5 ? t('mastered') : t('levelUp') + ' ' + wd.level + '!';
    const feedback = quizFeedback;
    if (feedback) {
      feedback.className = 'quiz-feedback correct-feedback';
      feedback.innerHTML = '<span class="fb-icon">🌟</span> ' + msg + ' ' + t('levelXpBonus');
    }
    state.xp += 20;
    updateHeader();
    saveState();
  }
}

function updateProgress(word) {
  const wd = state.words[word] || { correct: 0, level: 1 };
  const total = wd.level * 5;
  const pct = Math.min(100, (wd.correct / total) * 100);
  progressLabel.textContent = t('levelOf') + ' ' + wd.level + ' ' + t('of') + ' 5';
  progressBar.style.width = pct + '%';
  if (wd.level >= 5) progressLabel.textContent = '⭐ ' + t('mastered');
}

function nextWord() {
  if (state.hearts === 0) {
    switchView('words');
    updateWordBadges();
    btnNext.removeEventListener('click', nextWord);
    btnNext.addEventListener('click', nextWord);
    return;
  }
  const unpracticed = vocab.filter((v) => !state.words[v.word] || state.words[v.word].level < 5);
  if (unpracticed.length > 0) {
    const next = unpracticed.sort((a, b) => {
      const wa = state.words[a.word];
      const wb = state.words[b.word];
      return (wa ? wa.level : 1) - (wb ? wb.level : 1);
    })[0];
    startQuiz(next.word);
  } else {
    switchView('words');
    updateWordBadges();
  }
}

function gameOver() {
  quizFeedback.className = 'quiz-feedback wrong-feedback';
  quizFeedback.innerHTML = '<span class="fb-icon">💔</span> ' + t('noHearts');
  btnNext.textContent = t('backToWords');
  btnNext.style.display = 'block';
}

// --- View switching ---
function switchView(view) {
  currentView = view;
  viewWords.classList.toggle('active', view === 'words');
  viewQuiz.classList.toggle('active', view === 'quiz');
  if (view === 'words') {
    btnNext.textContent = t('nextWord');
    btnNext.onclick = () => {};
    btnNext.style.display = 'none';
    currentWord = null;
    currentQuiz = null;
  }
}

// --- Helpers ---
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// --- TTS Pronunciation ---
function speakWord(word) {
  try {
    const utter = new SpeechSynthesisUtterance(word);
    utter.lang = 'en-US';
    utter.rate = 0.9;
    const voices = speechSynthesis.getVoices().filter(v => v.lang.startsWith('en'));
    if (voices.length > 0) utter.voice = voices[0];
    speechSynthesis.speak(utter);
  } catch (e) { ERR("TTS_FAILED", e.message, "training.tts"); }
}

// --- Init ---
async function init() {
  await loadState();
  updateHeader();
  renderWordGrid();
  document.querySelector('.view-title').textContent = t('chooseWord');
  btnNext.textContent = t('nextWord');

  // Back button
  btnBack.addEventListener('click', () => {
    speechSynthesis.cancel();
    window.close();
  });

  // Next word button
  btnNext.addEventListener('click', nextWord);

  // Listen for vocab changes
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.vocab) {
      vocab = changes.vocab.newValue || [];
      if (currentView === 'words') renderWordGrid();
    }
    if (area === 'local' && changes.trainingState) {
      // If another tab updated state, reload
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  init().catch((e) => {
    ERR("INIT_FAILED", e?.message || "Training init error", "training.init");
  });
});
