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
    if ((clearTimeout(n), o.status === 404)) return { error: "not found" };
    let i;
    try {
      i = await o.json();
    } catch {
      return { error: "not found" };
    }
    return parseDictionaryApi(i);
  } catch (o) {
    return (
      clearTimeout(n),
      o instanceof DOMException && o.name === "AbortError"
        ? { error: "timeout" }
        : { error: "not found" }
    );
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
    if ((clearTimeout(t), !n.ok)) return { error: "not found" };
    const i = (await n.json()).en;
    if (!Array.isArray(i) || i.length === 0) return { error: "not found" };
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
    return s.length === 0
      ? { error: "not found" }
      : { word: r, phonetic: "", audioUrl: "", meanings: s };
  } catch {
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
    if (!l.ok) throw new Error(`Google translate HTTP ${l.status}`);
    const c = await l.json();
    if (!Array.isArray(c) || !Array.isArray(c[0]))
      throw new Error("Google translate: invalid response structure");
    const u = c[0],
      f = [];
    for (const h of u)
      Array.isArray(h) && typeof h[0] == "string" && f.push(h[0]);
    const y = f.join("\n");
    if (!y) throw new Error("Google translate: empty translation result");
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
    if (!l.ok) throw new Error(`MyMemory HTTP ${l.status}`);
    const c = (await l.json())?.responseData?.translatedText ?? "";
    if (!c || MYMEMORY_WARNING.test(c))
      throw new Error("MyMemory: quota exceeded or empty response");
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
    if (!l.ok) throw new Error(`Lingva HTTP ${l.status}`);
    const c = (await l.json())?.translation ?? "";
    if (!c) throw new Error("Lingva: empty translation result");
    return c;
  } finally {
    clearTimeout(s);
  }
}

const ENGINES = [googleTranslate, myMemoryTranslate, lingvaTranslate];

async function translateTexts(r, e, t, n) {
  for (const o of ENGINES)
    try {
      return { translated: await o(r, e, t, n) };
    } catch (i) {
      console.warn(`[AraSub] ${o.name} failed:`, i);
      continue;
    }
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
    case "VIDEO_LOADED": { checkPromo(t); return true; }
    case "GET_PROMO": {
      chrome.storage.local.get({ videoCount: 0, promoShown: 0 }, (st) => {
        const nextPromo = (Math.floor(st.videoCount / PROMO_INTERVAL) + 1) * PROMO_INTERVAL;
        t({ success: true, count: st.videoCount, nextPromo, channelUrl: PROMO_CHANNEL, interval: PROMO_INTERVAL });
      });
      return true;
    }
    case "PROXY_TRANSCRIPT": {
      const vid = r.payload?.videoId;
      if (!vid) { t({ success: !1, error: "no videoId" }); return; }
      fetch(`https://youtubetranscript.com/api?vid=${encodeURIComponent(vid)}&lang=en`)
        .then((res) => res.ok ? res.json() : Promise.reject("HTTP " + res.status))
        .then((data) => t({ success: !0, data: { raw: JSON.stringify(data) } }))
        .catch((err) => t({ success: !1, error: String(err) }));
      return true;
    }
    case "TRANSLATE": {
      const { texts: n, targetLang: o, sourceLang: i } = r.payload,
        s = i || "en",
        a = n.join("\n");
      translateTexts(a, o, s)
        .then((l) => {
          "error" in l
            ? t({ success: !1, error: l.error })
            : t({ success: !0, data: { translated: l.translated } });
        })
        .catch((l) => {
          const c = l instanceof Error ? l.message : "Unknown error";
          t({ success: !1, error: c });
        });
      break;
    }
    case "LOOKUP_WORD": {
      const n = cleanWord(r.payload.word);
      if (!n) {
        t({ success: !1, error: "empty word" });
        return;
      }
      lookupWord(n)
        .then((o) => {
          "error" in o
            ? t({ success: !1, error: o.error })
            : t({ success: !0, data: o });
        })
        .catch((o) => {
          t({
            success: !1,
            error: o instanceof Error ? o.message : "not found",
          });
        });
      break;
    }
    case "EXPLAIN_WORD": {
      const word = r.payload.word;
      if (!word) { t({ success: !1, error: "empty word" }); return; }
      chrome.storage.sync.get("groqApiKey", (st) => {
        const apiKey = st.groqApiKey;
        if (!apiKey) { t({ success: !1, error: "No Groq API key set" }); return; }
        const prompt = `Explain the English word "${word}" in simple terms for a language learner. Include: meaning, usage example, and any common phrases. Keep it under 150 words.`;
        fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": "Bearer " + apiKey },
          body: JSON.stringify({
            model: "llama-3.3-70b-versatile",
            messages: [{ role: "user", content: prompt }],
            max_tokens: 200,
          }),
        }).then((res) => res.json()).then((data) => {
          const explanation = data.choices?.[0]?.message?.content || "No explanation generated.";
          t({ success: !0, data: { explanation } });
        }).catch((err) => {
          t({ success: !1, error: err.message });
        });
      });
      return !0;
    }
    case "SAVE_WORD": {
      const w = cleanWord(r.payload.word);
      if (!w) { t({ success: !1, error: "empty word" }); return; }
      chrome.storage.local.get({ vocab: [] }, (st) => {
        const vocab = st.vocab;
        if (!vocab.find((v) => v.word === w)) {
          vocab.push({ word: w, added: Date.now() });
          chrome.storage.local.set({ vocab }, () => t({ success: !0 }));
        } else {
          t({ success: !0, data: { exists: true } });
        }
      });
      return !0;
    }
    case "GET_VOCAB": {
      chrome.storage.local.get({ vocab: [] }, (st) => {
        t({ success: !0, data: { vocab: st.vocab } });
      });
      return !0;
    }
    case "REMOVE_VOCAB": {
      const rw = cleanWord(r.payload.word);
      chrome.storage.local.get({ vocab: [] }, (st) => {
        const filtered = st.vocab.filter((v) => v.word !== rw);
        chrome.storage.local.set({ vocab: filtered }, () => t({ success: !0 }));
      });
      return !0;
    }
    default:
      t({ success: !1, error: "Unknown message type" });
  }
  return !0;
});

console.log("[AraSub] Background service worker started");
