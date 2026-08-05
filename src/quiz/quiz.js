const $ = (id) => document.getElementById(id);

let state = {
  vocab: [],
  mode: "mc",
  count: 10,
  questions: [],
  idx: 0,
  score: 0,
  wrong: 0,
  answered: false,
};

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function pickN(arr, n, exclude) {
  const pool = arr.filter((x) => x !== exclude);
  const out = [];
  for (let i = 0; i < n && pool.length > 0; i++) {
    const k = Math.floor(Math.random() * pool.length);
    out.push(pool[k]);
    pool.splice(k, 1);
  }
  return out;
}

function buildQuestions() {
  const items = state.vocab.filter((v) => v.word && v.word.length >= 2);
  if (items.length < 4) return [];
  const shuffled = [...items].sort(() => Math.random() - 0.5);
  const targets = shuffled.slice(0, Math.min(state.count, shuffled.length));
  return targets.map((target) => {
    if (state.mode === "fill") {
      const sentence = target.sentence || target.videoTitle || "";
      return {
        target,
        sentence: sentence || target.word,
        mode: "fill",
      };
    }
    const distractorWords = pickN(items.map((v) => v.word), 3, target.word);
    const options = [...distractorWords, target.word].sort(() => Math.random() - 0.5);
    return {
      target,
      options,
      mode: "mc",
    };
  });
}

function maskWord(sentence, word) {
  const re = new RegExp("\\b" + word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "i");
  if (re.test(sentence)) return sentence.replace(re, "_____");
  const lower = sentence.toLowerCase();
  const idx = lower.indexOf(word.toLowerCase());
  if (idx >= 0) {
    return sentence.slice(0, idx) + "_____" + sentence.slice(idx + word.length);
  }
  return sentence || word;
}

function showQuestion() {
  state.answered = false;
  const q = state.questions[state.idx];
  if (!q) return finish();
  $("bar").style.width = ((state.idx) / state.questions.length * 100) + "%";
  $("score").textContent = state.score;
  $("q-num").textContent = `${state.idx + 1} / ${state.questions.length}`;

  if (q.mode === "mc") {
    $("q-text").textContent = `Which word fits?`;
    $("fill").style.display = "none";
    $("fill").value = "";
    $("next").style.display = "none";
    $("opts").style.display = "flex";
    $("opts").innerHTML = "";
    for (const opt of q.options) {
      const b = document.createElement("button");
      b.className = "opt";
      b.textContent = opt;
      b.addEventListener("click", () => answerMC(q, opt, b));
      $("opts").appendChild(b);
    }
  } else {
    $("q-text").innerHTML = `Complete: <span style="color:#ffd866">"${escapeHtml(maskWord(q.sentence, q.target.word))}"</span>`;
    $("opts").style.display = "none";
    $("next").style.display = "none";
    $("fill").style.display = "block";
    $("fill").value = "";
    $("fill").disabled = false;
    setTimeout(() => $("fill").focus(), 30);
    $("fill").onkeydown = (e) => {
      if (e.key === "Enter") answerFill(q);
    };
  }
}

function answerMC(q, chosen, btn) {
  if (state.answered) return;
  state.answered = true;
  const correct = q.target.word === chosen;
  const allBtns = $("opts").querySelectorAll(".opt");
  allBtns.forEach((b) => {
    b.disabled = true;
    if (b.textContent === q.target.word) b.classList.add("right");
    else if (b === btn && !correct) b.classList.add("wrong");
    else if (b !== btn) b.classList.add("muted");
  });
  if (correct) state.score++; else state.wrong++;
  $("score").textContent = state.score;
  $("next").style.display = "block";
  $("next").textContent = state.idx + 1 < state.questions.length ? "Next" : "Finish";
  $("next").onclick = nextQuestion;
}

function answerFill(q) {
  if (state.answered) return;
  const typed = $("fill").value.trim().toLowerCase();
  if (!typed) return;
  state.answered = true;
  $("fill").disabled = true;
  const correct = typed === q.target.word.toLowerCase();
  if (correct) {
    $("fill").style.borderColor = "#4CAF50";
    state.score++;
  } else {
    $("fill").style.borderColor = "#ef5350";
    const fb = document.createElement("p");
    fb.style.cssText = "margin-top:8px;color:#888;font-size:12px";
    fb.textContent = "Correct answer: " + q.target.word;
    $("q-text").appendChild(fb);
    state.wrong++;
  }
  $("score").textContent = state.score;
  $("next").style.display = "block";
  $("next").textContent = state.idx + 1 < state.questions.length ? "Next" : "Finish";
  $("next").onclick = nextQuestion;
}

function nextQuestion() {
  state.idx++;
  if (state.idx >= state.questions.length) finish();
  else showQuestion();
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
}

function finish() {
  $("bar").style.width = "100%";
  $("play").style.display = "none";
  $("done").style.display = "block";
  $("final").textContent = `${state.score} / ${state.questions.length}`;
  const pct = state.questions.length ? Math.round(state.score / state.questions.length * 100) : 0;
  $("final-pct").textContent = pct + "% correct";
  chrome.runtime.sendMessage(
    {
      type: "RECORD_QUIZ",
      payload: {
        right: state.score,
        wrong: state.wrong,
        mode: state.mode,
        count: state.questions.length,
      },
    },
    (resp) => {
      if (resp && resp.success) {
        $("streak-info").textContent = `Streak: ${resp.streak} day${resp.streak === 1 ? "" : "s"}`;
      }
    }
  );
}

function startQuiz() {
  state.questions = buildQuestions();
  if (state.questions.length < 1) {
    $("setup").style.display = "block";
    $("status").textContent = "Need at least 1 saved word";
    return;
  }
  state.idx = 0;
  state.score = 0;
  state.wrong = 0;
  $("setup").style.display = "none";
  $("done").style.display = "none";
  $("play").style.display = "block";
  showQuestion();
}

function init() {
  chrome.runtime.sendMessage({ type: "GET_VOCAB" }, (resp) => {
    state.vocab = (resp && resp.success) ? (resp.data.vocab || []) : [];
    if (state.vocab.length < 4) {
      $("status").textContent = `You need at least 4 saved words. You have ${state.vocab.length}.`;
      $("status").style.color = "#ef5350";
      return;
    }
    $("status").textContent = `${state.vocab.length} words saved. Pick a mode and start.`;
    $("setup").style.display = "block";

    document.querySelectorAll("#mode label").forEach((l) => {
      if (l.dataset.mode === state.mode) l.classList.add("on");
      l.addEventListener("click", () => {
        state.mode = l.dataset.mode;
        document.querySelectorAll("#mode label").forEach((x) => x.classList.toggle("on", x === l));
      });
    });
    document.querySelectorAll("#count label").forEach((l) => {
      if (parseInt(l.dataset.count, 10) === state.count) l.classList.add("on");
      l.addEventListener("click", () => {
        state.count = parseInt(l.dataset.count, 10);
        document.querySelectorAll("#count label").forEach((x) => x.classList.toggle("on", x === l));
      });
    });
    $("start").addEventListener("click", startQuiz);
  });
  $("again").addEventListener("click", () => {
    $("done").style.display = "none";
    $("setup").style.display = "block";
  });
  $("close").addEventListener("click", () => window.close());
}

document.addEventListener("DOMContentLoaded", init);
