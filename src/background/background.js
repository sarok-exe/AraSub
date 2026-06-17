// --- Structured Error System ---
function Err(code, message, context, data) {
  const err = {
    type: "ARA_ERROR",
    code: code,
    message: message,
    context: context || "background.unknown",
    timestamp: Date.now(),
    data: data || null
  };
  console.warn(`[${err.context}] ${err.code}: ${err.message}`, data || "");
  return err;
}

// Groq API key (embedded — split at runtime for basic protection)
const __GROQ_P1 = "gsk_gS4G1SyMM9Gy7ENjAAAwWGdyb3FY0uBJbkYbQnjmxprn4IFF";
const __GROQ_P2 = "W6ov";
const __GROQ_KEY = __GROQ_P1 + __GROQ_P2;
const __GROQ_MODEL = "llama-3.3-70b-versatile";
const __GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";

// Production server
const __SERVER_URL = "https://arasub.pages.dev";

// Auth helpers
function getAuthToken() {
  return new Promise((resolve) => {
    chrome.storage.local.get("authToken", (r) => resolve(r.authToken || null));
  });
}
function getAuthFirebaseUid() {
  return new Promise((resolve) => {
    chrome.storage.local.get("firebaseUid", (r) => resolve(r.firebaseUid || null));
  });
}

async function callAI(prompt, maxTokens, temperature, type) {
  const res = await fetch(__GROQ_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + __GROQ_KEY },
    body: JSON.stringify({ model: __GROQ_MODEL, messages: [{ role: "user", content: prompt }], max_tokens: maxTokens, temperature }),
  });
  if (!res.ok) throw new Error(`Groq HTTP ${res.status}`);
  const data = await res.json();
  return data.choices?.[0]?.message?.content || "";
}

async function apiFetch(method, path, body) {
  const token = await getAuthToken();
  if (!token) throw new Error("Not authenticated");
  const opts = {
    method,
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
  };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(__SERVER_URL + path, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "API error");
  return data;
}

async function syncLocalVocabToServer() {
  const token = await getAuthToken();
  if (!token) return;
  try {
    const local = await new Promise((resolve) => {
      chrome.storage.local.get({ vocab: [] }, (r) => resolve(r.vocab));
    });
    const serverData = await apiFetch("GET", "/api/vocab");
    const serverWords = new Set((serverData.vocab || []).map((v) => v.word));
    for (const v of local) {
      if (!serverWords.has(v.word)) {
        try { await apiFetch("POST", "/api/vocab", { word: v.word }); } catch(e) {}
      }
    }
    const merged = [...new Map(
      [...local, ...(serverData.vocab || []).map(v => ({ word: v.word, added: new Date(v.added_at).getTime() }))]
        .map(v => [v.word, v])
    ).values()];
    await new Promise((resolve) => chrome.storage.local.set({ vocab: merged }, resolve));
    console.log("[background] Vocab synced: " + merged.length + " words");
  } catch (e) {
    console.warn("[background] Sync failed: " + e.message);
  }
}

async function getAuthStatus() {
  const token = await getAuthToken();
  const email = await new Promise((resolve) => {
    chrome.storage.local.get("authEmail", (r) => resolve(r.authEmail || null));
  });
  return { loggedIn: !!token, tier: "pro", email };
}

const LANG_NAMES = {
  ar: "Arabic", de: "German", es: "Spanish", fr: "French",
  hi: "Hindi", id: "Indonesian", ja: "Japanese", ko: "Korean",
  pt: "Portuguese", ru: "Russian", tr: "Turkish", vi: "Vietnamese",
  zh: "Chinese", en: "English"
};

function cleanWord(r) {
  const t = r
    .toLowerCase()
    .replace(/^[^a-z]+/, "")
    .replace(/[^a-z']+$/, "");
  return /[a-z]/.test(t) ? t : "";
}

function parseDictionaryApi(r) {
  if (!Array.isArray(r) || r.length === 0) return { error: "not found" };
  const e = r[0];
  if (!e || typeof e != "object") return { error: "not found" };
  const t = e.meanings;
  if (!Array.isArray(t) || t.length === 0) return { error: "not found" };
  const n = t.map((a) => {
    const l = Array.isArray(a.definitions) ? a.definitions : [];
    return {
      partOfSpeech: String(a.partOfSpeech ?? ""),
      definitions: l.map((c) => {
        const u = { definition: String(c.definition ?? "") };
        return (typeof c.example == "string" && (u.example = c.example), u);
      }),
    };
  });
  let o = "";
  const s = e.phonetics;
  if (Array.isArray(s))
    for (const a of s)
      if (a && typeof a == "object" && typeof a.audio == "string" && a.audio) {
        o = a.audio;
        break;
      }
  return {
    word: String(e.word ?? ""),
    phonetic: typeof e.phonetic == "string" ? e.phonetic : "",
    audioUrl: o,
    meanings: n,
  };
}

async function lookupWord(r) {
  const e = await fetchWithTimeout(
    `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(r)}`,
    3000,
  );
  if (!("error" in e)) return e;
  return await lookupWiktionary(r);
}

async function fetchWithTimeout(r, e) {
  const t = new AbortController(),
    n = setTimeout(() => t.abort(), e);
  try {
    const o = await fetch(r, { signal: t.signal });
    if ((clearTimeout(n), o.status === 404)) { Err("DICT_NOT_FOUND", "Word not found in dictionary", "background.fetchWithTimeout", { url: r }); return { error: "not found" }; }
    let i;
    try {
      i = await o.json();
    } catch {
      Err("DICT_INVALID_JSON", "Failed to parse dictionary response", "background.fetchWithTimeout", { url: r });
      return { error: "not found" };
    }
    return parseDictionaryApi(i);
  } catch (o) {
    clearTimeout(n);
    if (o instanceof DOMException && o.name === "AbortError") {
      Err("DICT_TIMEOUT", "Dictionary API timed out", "background.fetchWithTimeout", { url: r });
      return { error: "timeout" };
    }
    Err("DICT_FETCH_FAILED", o?.message || "Dictionary fetch failed", "background.fetchWithTimeout", { url: r });
    return { error: "not found" };
  }
}

async function lookupWiktionary(r) {
  const e = new AbortController(),
    t = setTimeout(() => e.abort(), 3000);
  try {
    const n = await fetch(
      `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(r)}`,
      { signal: e.signal },
    );
    if ((clearTimeout(t), !n.ok)) { Err("WIKTIONARY_HTTP", `HTTP ${n.status}`, "background.lookupWiktionary", { word: r }); return { error: "not found" }; }
    const i = (await n.json()).en;
    if (!Array.isArray(i) || i.length === 0) { Err("WIKTIONARY_NO_DEFS", "No definitions found", "background.lookupWiktionary", { word: r }); return { error: "not found" }; }
    const s = [];
    for (const a of i) {
      const l = String(a.partOfSpeech ?? ""),
        c = Array.isArray(a.definitions) ? a.definitions : [],
        u = [];
      for (const y of c.slice(0, 3)) {
        const f = y,
          h = String(f.definition ?? "").replace(/<[^>]*>/g, "");
        if (!h) continue;
        const _ = { definition: h };
        if (Array.isArray(f.examples) && f.examples.length > 0) {
          const b = f.examples;
          _.example = String(b[0]?.text ?? "").replace(/<[^>]*>/g, "");
        }
        u.push(_);
      }
      u.length > 0 && s.push({ partOfSpeech: l, definitions: u });
    }
    if (s.length === 0) { Err("WIKTIONARY_EMPTY", "No meanings parsed", "background.lookupWiktionary", { word: r }); return { error: "not found" }; }
    return { word: r, phonetic: "", audioUrl: "", meanings: s };
  } catch (e) {
    Err("WIKTIONARY_EXCEPTION", e?.message || "Wiktionary lookup failed", "background.lookupWiktionary", { word: r });
    return { error: "not found" };
  }
}

const TRANSLATE_TIMEOUT = 5000,
  MYMEMORY_WARNING = /MYMEMORY WARNING.*ALL AVAILABLE FREE TRANSLATIONS/i;

async function googleTranslate(r, e, t, n) {
  const o = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(t)}&tl=${encodeURIComponent(e)}&dt=t&q=${encodeURIComponent(r)}`,
    i = new AbortController(),
    s = setTimeout(() => i.abort(), TRANSLATE_TIMEOUT),
    a = n ? combineSignals(n, i.signal) : i.signal;
  try {
    const l = await fetch(o, { signal: a });
    if (!l.ok) throw Err("GOOGLE_TRANSLATE_HTTP", `HTTP ${l.status}`, "background.googleTranslate");
    const c = await l.json();
    if (!Array.isArray(c) || !Array.isArray(c[0]))
      throw Err("GOOGLE_TRANSLATE_INVALID", "Invalid response structure", "background.googleTranslate");
    const u = c[0],
      f = [];
    for (const h of u)
      Array.isArray(h) && typeof h[0] == "string" && f.push(h[0]);
    const y = f.join("\n");
    if (!y) throw Err("GOOGLE_TRANSLATE_EMPTY", "Empty translation result", "background.googleTranslate");
    return y;
  } finally {
    clearTimeout(s);
  }
}

async function myMemoryTranslate(r, e, t, n) {
  const o = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(r).replace(/%20/g, "+")}&langpair=${encodeURIComponent(`${t}|${e}`)}`,
    i = new AbortController(),
    s = setTimeout(() => i.abort(), TRANSLATE_TIMEOUT),
    a = n ? combineSignals(n, i.signal) : i.signal;
  try {
    const l = await fetch(o, { signal: a });
    if (!l.ok) throw Err("MYMEMORY_HTTP", `HTTP ${l.status}`, "background.myMemoryTranslate");
    const c = (await l.json())?.responseData?.translatedText ?? "";
    if (!c || MYMEMORY_WARNING.test(c))
      throw Err("MYMEMORY_QUOTA_EXCEEDED", "Quota exceeded or empty response", "background.myMemoryTranslate");
    return c;
  } finally {
    clearTimeout(s);
  }
}

async function lingvaTranslate(r, e, t, n) {
  const o = `https://lingva.ml/api/v1/${encodeURIComponent(t)}/${encodeURIComponent(e)}/${encodeURIComponent(r)}`,
    i = new AbortController(),
    s = setTimeout(() => i.abort(), TRANSLATE_TIMEOUT),
    a = n ? combineSignals(n, i.signal) : i.signal;
  try {
    const l = await fetch(o, { signal: a });
    if (!l.ok) throw Err("LINGVA_HTTP", `HTTP ${l.status}`, "background.lingvaTranslate");
    const c = (await l.json())?.translation ?? "";
    if (!c) throw Err("LINGVA_EMPTY", "Empty translation result", "background.lingvaTranslate");
    return c;
  } finally {
    clearTimeout(s);
  }
}

const ENGINES = [googleTranslate, myMemoryTranslate, lingvaTranslate];

async function translateTexts(r, e, t, n) {
  const errors = [];
  for (const o of ENGINES)
    try {
      return { translated: await o(r, e, t, n) };
    } catch (i) {
      errors.push(i?.code || o.name);
      continue;
    }
  Err("TRANSLATE_ALL_ENGINES_FAILED", "All translation engines failed: " + errors.join(", "), "background.translateTexts", { textLength: r.length, targetLang: e, sourceLang: t });
  return { error: "ALL_ENGINES_FAILED" };
}

function combineSignals(...r) {
  const e = new AbortController();
  for (const t of r) {
    if (t.aborted) return (e.abort(t.reason), e.signal);
    t.addEventListener(
      "abort",
      () => {
        e.abort(t.reason);
      },
      { once: !0 },
    );
  }
  return e.signal;
}

const PROMO_CHANNEL = "https://www.youtube.com/@sarok_ibnx";
const PROMO_INTERVAL = 50;

function checkPromo(sendResponse) {
  chrome.storage.local.get({ videoCount: 0, promoShown: 0 }, (st) => {
    const count = st.videoCount + 1;
    const shown = st.promoShown;
    const showPromo = count % PROMO_INTERVAL === 0 && (count / PROMO_INTERVAL) > shown;
    chrome.storage.local.set({ videoCount: count, promoShown: showPromo ? shown + 1 : shown }, () => {
      sendResponse({ success: true, showPromo, channelUrl: PROMO_CHANNEL, count });
    });
  });
}

chrome.runtime.onMessage.addListener((r, e, t) => {
  switch (r.type) {
    case "VIDEO_LOADED": {
      try { checkPromo(t); } catch (e) { t(Err("PROMO_CHECK_FAILED", e.message, "background.videoLoaded")); }
      return true;
    }
    case "GET_PROMO": {
      chrome.storage.local.get({ videoCount: 0, promoShown: 0 }, (st) => {
        try {
          const nextPromo = (Math.floor(st.videoCount / PROMO_INTERVAL) + 1) * PROMO_INTERVAL;
          t({ success: true, count: st.videoCount, nextPromo, channelUrl: PROMO_CHANNEL, interval: PROMO_INTERVAL });
        } catch (e) { t(Err("PROMO_DATA_FAILED", e.message, "background.getPromo")); }
      });
      return true;
    }
    case "PROXY_TRANSCRIPT": {
      const vid = r.payload?.videoId;
      if (!vid) { t(Err("PROXY_NO_VIDEO", "Missing videoId for transcript", "background.proxyTranscript")); return; }
      fetch(`https://youtubetranscript.com/api?vid=${encodeURIComponent(vid)}&lang=en`)
        .then((res) => res.ok ? res.json() : Promise.reject("HTTP " + res.status))
        .then((data) => {
          if (!data || !data.segments) t(Err("PROXY_EMPTY_RESPONSE", "Transcript API returned no segments", "background.proxyTranscript", { vid }));
          else t({ success: !0, data: { raw: JSON.stringify(data) } });
        })
        .catch((err) => t(Err("PROXY_FETCH_FAILED", String(err), "background.proxyTranscript", { vid })));
      return true;
    }
    case "TRANSLATE": {
      const { texts: n, targetLang: o, sourceLang: i } = r.payload;
      if (!n || !n.length) { t(Err("TRANSLATE_NO_TEXTS", "No texts provided for translation", "background.translate")); break; }
      const s = i || "en",
        a = n.join("\n");
      translateTexts(a, o, s)
        .then((l) => {
          "error" in l
            ? t(Err("TRANSLATE_ALL_ENGINES_FAILED", l.error, "background.translate", { targetLang: o, sourceLang: s }))
            : t({ success: !0, data: { translated: l.translated } });
        })
        .catch((l) => {
          t(Err("TRANSLATE_UNKNOWN", l instanceof Error ? l.message : "Unknown error", "background.translate"));
        });
      break;
    }
    case "LOOKUP_WORD": {
      const n = cleanWord(r.payload.word);
      if (!n) { t(Err("LOOKUP_EMPTY_WORD", "No valid word provided for lookup", "background.lookupWord")); return; }
      lookupWord(n)
        .then((o) => {
          "error" in o
            ? t(Err("LOOKUP_FAILED", o.error, "background.lookupWord", { word: n }))
            : t({ success: !0, data: o });
        })
        .catch((o) => {
          t(Err("LOOKUP_EXCEPTION", o instanceof Error ? o.message : "not found", "background.lookupWord", { word: n }));
        });
      break;
    }
    case "EXPLAIN_WORD": {
      const word = r.payload.word;
      if (!word) { t(Err("EMPTY_WORD", "No word provided for explanation", "background.explainWord")); return; }
      const targetLang = r.payload.targetLang || "en";
      chrome.storage.sync.get("targetLanguage", (st) => {
        const lang = st.targetLanguage || targetLang;
        const langName = LANG_NAMES[lang] || lang;
        const prompt = [
          `You are an English language tutor. The student's native language is ${langName}.`,
          ``,
          `Explain the English word "${word}" for a language learner whose native language is ${langName}.`,
          ``,
          `Return STRICT JSON (no markdown, no code fences) with these fields:`,
          `  - "meaning": Brief definition in simple English, then translated to ${langName}.`,
          `  - "example": A natural example sentence using "${word}" in everyday context.`,
          `  - "usageNote": How to naturally use this word. Include common phrases and collocations.`,
          `  - "pronunciationTip": A brief tip on how to pronounce "${word}" (syllables, stress).`,
          ``,
          `Keep the total response under 200 words. Be encouraging and supportive.`,
          ``,
          `IMPORTANT: Return ONLY valid JSON, no other text.`
        ].join("\n");
        callAI(prompt, 350, 0.7, "explain")
          .then((content) => {
            if (!content) { t(Err("EMPTY_AI_RESPONSE", "AI returned empty content", "background.explainWord")); return; }
            let parsed;
            try { parsed = JSON.parse(content); }
            catch (e) {
              parsed = { meaning: content.slice(0, 300), example: "", usageNote: "", pronunciationTip: "" };
            }
            t({ success: !0, data: {
              explanation: parsed.meaning || content,
              example: parsed.example || "",
              usageNote: parsed.usageNote || "",
              pronunciationTip: parsed.pronunciationTip || "",
              raw: content
            }});
          })
          .catch((err) => {
            t(Err("AI_EXPLAIN_FAILED", err.message, "background.explainWord", { word }));
          });
      });
      return !0;
    }
    case "SAVE_WORD": {
      const w = cleanWord(r.payload.word);
      if (!w) { t(Err("SAVE_EMPTY_WORD", "No valid word to save", "background.saveWord")); return; }
      chrome.storage.local.get({ vocab: [] }, async (st) => {
        try {
          const vocab = st.vocab;
          if (!vocab.find((v) => v.word === w)) {
            vocab.push({ word: w, added: Date.now() });
            await new Promise((resolve) => chrome.storage.local.set({ vocab }, resolve));
            // Sync to server if logged in
            const token = await getAuthToken();
            if (token) {
              apiFetch("POST", "/api/vocab", { word: w }).catch(() => {});
            }
            t({ success: !0 });
          } else {
            t({ success: !0, data: { exists: true } });
          }
        } catch (e) { t(Err("SAVE_WORD_FAILED", e.message, "background.saveWord", { word: w })); }
      });
      return !0;
    }
    case "GET_VOCAB": {
      (async () => {
        try {
          const token = await getAuthToken();
          let serverVocab = [];
          if (token) {
            try {
              const data = await apiFetch("GET", "/api/vocab");
              serverVocab = (data.vocab || []).map(v => ({ word: v.word, added: new Date(v.added_at).getTime() }));
            } catch(e) {}
          }
          const local = await new Promise((resolve) => {
            chrome.storage.local.get({ vocab: [] }, (st) => resolve(st.vocab));
          });
          const merged = [...new Map(
            [...local, ...serverVocab].map(v => [v.word, v])
          ).values()];
          chrome.storage.local.set({ vocab: merged }, () => t({ success: !0, data: { vocab: merged } }));
        } catch (e) { t(Err("GET_VOCAB_FAILED", e.message, "background.getVocab")); }
      })();
      return !0;
    }
    case "REMOVE_VOCAB": {
      const rw = cleanWord(r.payload.word);
      if (!rw) { t(Err("REMOVE_EMPTY_WORD", "No valid word to remove", "background.removeVocab")); return; }
      chrome.storage.local.get({ vocab: [] }, async (st) => {
        try {
          const filtered = st.vocab.filter((v) => v.word !== rw);
          await new Promise((resolve) => chrome.storage.local.set({ vocab: filtered }, resolve));
          const token = await getAuthToken();
          if (token) {
            apiFetch("DELETE", "/api/vocab", { word: rw }).catch(() => {});
          }
          t({ success: !0 });
        } catch (e) { t(Err("REMOVE_VOCAB_FAILED", e.message, "background.removeVocab", { word: rw })); }
      });
      return !0;
    }
    case "GENERATE_QUIZ": {
      const quizWord = r.payload?.word;
      const quizLang = r.payload?.targetLang || "en";
      if (!quizWord) { t(Err("QUIZ_NO_WORD", "No word provided for quiz generation", "background.generateQuiz")); return; }
      const langName = LANG_NAMES[quizLang] || quizLang;
      const quizPrompt = [
        `You are an English language tutor creating a multiple-choice quiz for a learner whose native language is ${langName}.`,
        ``,
        `Generate a quiz for the English word: "${quizWord}"`,
        ``,
        `Return STRICT JSON (no markdown, no code fences) with these exact fields:`,
        `  - "correctSentence": A natural English sentence that correctly uses "${quizWord}" in context (8-15 words).`,
        `  - "wrongSentence1": A plausible-looking sentence that uses "${quizWord}" INCORRECTLY. Must look believable.`,
        `  - "wrongSentence2": Another plausible but incorrect sentence using "${quizWord}". Different mistake type.`,
        `  - "meaning": Brief definition in simple English, then translated to ${langName}.`,
        `  - "usageNote": How to naturally use "${quizWord}" in conversation.`,
        ``,
        `CRITICAL RULES for wrong sentences:`,
        `- Wrong sentences MUST be grammatically PERFECT. No spelling errors, no conjugation mistakes.`,
        `- The ONLY difference: the word is used in a wrong CONTEXT (different meaning than intended).`,
        `- Each wrong sentence must sound completely natural. Only an advanced speaker would notice the error.`,
        `- Example of a GOOD wrong sentence for "sentence": "The beautiful sentence outside made me happy today." (uses "sentence" as if it means "scenery/view")`,
        `- Example of a BAD wrong sentence: "The teacher gave us a sentence to writes" (grammar error makes it too obvious)`,
        ``,
        `IMPORTANT: Return ONLY valid JSON. No other text.`
      ].join("\n");
      callAI(quizPrompt, 400, 0.8, "quiz")
        .then((content) => {
          if (!content) { t(Err("QUIZ_EMPTY_RESPONSE", "AI returned empty quiz content", "background.generateQuiz", { word: quizWord })); return; }
          let parsed;
          try { parsed = JSON.parse(content); }
          catch (e) { t(Err("QUIZ_INVALID_JSON", "Failed to parse quiz JSON: " + e.message, "background.generateQuiz", { word: quizWord, raw: content })); return; }
          if (!parsed.correctSentence || !parsed.wrongSentence1 || !parsed.wrongSentence2) {
            t(Err("QUIZ_MISSING_FIELDS", "Quiz response missing required sentences", "background.generateQuiz", { word: quizWord, parsed }));
            return;
          }
          t({ success: !0, data: {
            correctSentence: parsed.correctSentence,
            wrongSentence1: parsed.wrongSentence1,
            wrongSentence2: parsed.wrongSentence2,
            meaning: parsed.meaning || "",
            usageNote: parsed.usageNote || "",
          }});
        })
        .catch((err) => {
          t(Err("QUIZ_GENERATE_FAILED", err.message, "background.generateQuiz", { word: quizWord }));
        });
      return !0;
    }
    case "LOGIN": {
      const { token, firebaseUid, email } = r.payload || {};
      if (!token) { t(Err("LOGIN_FAILED", "No token provided", "background.login")); return; }
      chrome.storage.local.set({ authToken: token, firebaseUid: firebaseUid || "", authEmail: email || "" }, async () => {
        t({ success: !0, tier: "pro" });
        syncLocalVocabToServer();
      });
      return !0;
    }
    case "LOGOUT": {
      chrome.storage.local.remove(["authToken", "firebaseUid", "authEmail"], () => {
        t({ success: !0 });
      });
      return !0;
    }
    case "GET_AUTH_STATUS": {
      getAuthStatus().then((s) => t({ success: !0, ...s }));
      return !0;
    }
    case "SYNC_TRAINING": {
      const payload = r.payload;
      if (!payload || typeof payload !== "object") { t(Err("SYNC_TRAINING_INVALID", "Invalid training payload", "background.syncTraining")); return; }
      (async () => {
        try {
          await apiFetch("PUT", "/api/training/state", {
            xp: payload.xp || 0,
            hearts: payload.hearts || 5,
            streak: payload.streak || 0,
            words: payload.words || {},
          });
          t({ success: !0 });
        } catch (e) {
          t(Err("SYNC_TRAINING_FAILED", e.message, "background.syncTraining"));
        }
      })();
      return !0;
    }
    default:
      t(Err("UNKNOWN_MESSAGE_TYPE", "Unknown message type: " + r.type, "background.onMessage"));
  }
  return !0;
});

console.log("[AraSub] Background service worker started");
