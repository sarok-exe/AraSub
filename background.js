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

async function googleTranslate(r, e, t) {
  const n = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(e)}&dt=t&q=${encodeURIComponent(r)}`,
    o = new AbortController(),
    i = setTimeout(() => o.abort(), TRANSLATE_TIMEOUT),
    s = t ? combineSignals(t, o.signal) : o.signal;
  try {
    const a = await fetch(n, { signal: s });
    if (!a.ok) throw new Error(`Google translate HTTP ${a.status}`);
    const l = await a.json();
    if (!Array.isArray(l) || !Array.isArray(l[0]))
      throw new Error("Google translate: invalid response structure");
    const c = l[0],
      u = [];
    for (const f of c)
      Array.isArray(f) && typeof f[0] == "string" && u.push(f[0]);
    const y = u.join("\n");
    if (!y) throw new Error("Google translate: empty translation result");
    return y;
  } finally {
    clearTimeout(i);
  }
}

async function myMemoryTranslate(r, e, t) {
  const n = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(r).replace(/%20/g, "+")}&langpair=${encodeURIComponent(`en|${e}`)}`,
    o = new AbortController(),
    i = setTimeout(() => o.abort(), TRANSLATE_TIMEOUT),
    s = t ? combineSignals(t, o.signal) : o.signal;
  try {
    const a = await fetch(n, { signal: s });
    if (!a.ok) throw new Error(`MyMemory HTTP ${a.status}`);
    const c = (await a.json())?.responseData?.translatedText ?? "";
    if (!c || MYMEMORY_WARNING.test(c))
      throw new Error("MyMemory: quota exceeded or empty response");
    return c;
  } finally {
    clearTimeout(i);
  }
}

async function lingvaTranslate(r, e, t) {
  const n = `https://lingva.ml/api/v1/en/${encodeURIComponent(e)}/${encodeURIComponent(r)}`,
    o = new AbortController(),
    i = setTimeout(() => o.abort(), TRANSLATE_TIMEOUT),
    s = t ? combineSignals(t, o.signal) : o.signal;
  try {
    const a = await fetch(n, { signal: s });
    if (!a.ok) throw new Error(`Lingva HTTP ${a.status}`);
    const c = (await a.json())?.translation ?? "";
    if (!c) throw new Error("Lingva: empty translation result");
    return c;
  } finally {
    clearTimeout(i);
  }
}

const ENGINES = [googleTranslate, myMemoryTranslate, lingvaTranslate];

async function translateTexts(r, e, t) {
  for (const n of ENGINES)
    try {
      return { translated: await n(r, e, t) };
    } catch (o) {
      console.warn(`[AraSub] ${n.name} failed:`, o);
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

chrome.runtime.onMessage.addListener((r, e, t) => {
  switch (r.type) {
    case "TRANSLATE": {
      const { texts: n, targetLang: o } = r.payload,
        i = n.join("\n");
      translateTexts(i, o)
        .then((s) => {
          "error" in s
            ? t({ success: !1, error: s.error })
            : t({ success: !0, data: { translated: s.translated } });
        })
        .catch((s) => {
          const a = s instanceof Error ? s.message : "Unknown error";
          t({ success: !1, error: a });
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
    default:
      t({ success: !1, error: "Unknown message type" });
  }
  return !0;
});

console.log("[AraSub] Background service worker started");
