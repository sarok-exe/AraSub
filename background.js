const TRANSLATE_TIMEOUT = 4000;
const MYMEMORY_WARNING = /MYMEMORY WARNING.*ALL AVAILABLE FREE TRANSLATIONS/i;

const translationCache = new Map();
const MAX_CACHE_SIZE = 3000;

function cacheSet(key, value) {
  if (translationCache.size >= MAX_CACHE_SIZE) {
    const firstKey = translationCache.keys().next().value;
    translationCache.delete(firstKey);
  }
  translationCache.set(key, value);
}

function combineSignals(...signals) {
  const controller = new AbortController();
  for (const sig of signals) {
    if (!sig) continue;
    if (sig.aborted) {
      controller.abort(sig.reason);
      return controller.signal;
    }
    sig.addEventListener("abort", () => controller.abort(sig.reason), { once: true });
  }
  return controller.signal;
}

async function fetchWithTimeout(url, timeoutMs, externalSignal) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const signal = externalSignal ? combineSignals(externalSignal, controller.signal) : controller.signal;
  try {
    return await fetch(url, { signal });
  } finally {
    clearTimeout(timer);
  }
}

async function googleTranslateSingle(text, targetLang, signal) {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(text)}`;
  const res = await fetchWithTimeout(url, TRANSLATE_TIMEOUT, signal);
  if (!res.ok) throw new Error(`Google translate HTTP ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data) || !Array.isArray(data[0])) {
    throw new Error("Invalid Google translate response");
  }
  const translated = data[0]
    .filter((seg) => Array.isArray(seg) && typeof seg[0] === "string")
    .map((seg) => seg[0])
    .join("")
    .trim();
  if (!translated) throw new Error("Empty Google translation");
  return translated;
}

async function myMemoryTranslateSingle(text, targetLang, signal) {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(`en|${targetLang}`)}`;
  const res = await fetchWithTimeout(url, TRANSLATE_TIMEOUT, signal);
  if (!res.ok) throw new Error(`MyMemory HTTP ${res.status}`);
  const data = await res.json();
  const translated = String(data?.responseData?.translatedText ?? "").trim();
  if (!translated || MYMEMORY_WARNING.test(translated)) {
    throw new Error("MyMemory quota or empty");
  }
  return translated;
}

async function lingvaTranslateSingle(text, targetLang, signal) {
  const url = `https://lingva.ml/api/v1/en/${encodeURIComponent(targetLang)}/${encodeURIComponent(text)}`;
  const res = await fetchWithTimeout(url, TRANSLATE_TIMEOUT, signal);
  if (!res.ok) throw new Error(`Lingva HTTP ${res.status}`);
  const data = await res.json();
  const translated = String(data?.translation ?? "").trim();
  if (!translated) throw new Error("Empty Lingva translation");
  return translated;
}

const SINGLE_ENGINES = [googleTranslateSingle, myMemoryTranslateSingle, lingvaTranslateSingle];

async function translateOneItem(rawText, targetLang, signal) {
  const clean = String(rawText ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  if (targetLang === "en") return clean;

  const cacheKey = `${targetLang}::${clean}`;
  if (translationCache.has(cacheKey)) {
    return translationCache.get(cacheKey);
  }

  for (const engine of SINGLE_ENGINES) {
    try {
      const result = await engine(clean, targetLang, signal);
      if (result) {
        cacheSet(cacheKey, result);
        return result;
      }
    } catch {
      // Try the next engine.
    }
  }
  throw new Error("ALL_ENGINES_FAILED");
}

async function translateBatchItems(texts, targetLang, signal) {
  const items = Array.isArray(texts) ? texts : [String(texts ?? "")];
  if (items.length === 0) return [];
  if (targetLang === "en") return items.map((t) => String(t ?? "").trim());

  // Translate many short lines in a single request when possible.
  const DELIM = "\n[[[ARA_SEP]]]\n";
  const joined = items.map((t) => String(t ?? "").replace(/\s+/g, " ").trim()).join(DELIM);

  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(joined)}`;
    const res = await fetchWithTimeout(url, TRANSLATE_TIMEOUT, signal);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && Array.isArray(data[0])) {
        const fullStr = data[0]
          .filter((seg) => Array.isArray(seg) && typeof seg[0] === "string")
          .map((seg) => seg[0])
          .join("");
        const parts = fullStr.split(/\[\[\[\s*ARA_SEP\s*\]\]\]/i).map((p) => p.replace(/\n+/g, " ").trim());
        if (parts.length === items.length && parts.every(Boolean)) {
          parts.forEach((p, idx) => {
            const k = `${targetLang}::${String(items[idx] ?? "").replace(/\s+/g, " ").trim()}`;
            cacheSet(k, p);
          });
          return parts;
        }
      }
    }
  } catch {
    // Fall back to individual requests below.
  }

  // Keep the batch shape even when a few lines fail.
  const settled = await Promise.allSettled(
    items.map((item) => translateOneItem(item, targetLang, signal))
  );
  return settled.map((r) => (r.status === "fulfilled" ? r.value : ""));
}

chrome.runtime.onMessage.addListener((r, e, sendResponse) => {
  switch (r.type) {
    case "TRANSLATE_BATCH":
    case "TRANSLATE": {
      const { texts, targetLang } = r.payload || {};
      translateBatchItems(texts || [], targetLang || "ar")
        .then((translations) =>
          sendResponse({ success: true, data: { translations, translated: translations.join("\n") } })
        )
        .catch((err) => sendResponse({ success: false, error: err?.message || "TRANSLATE_FAILED" }));
      return true;
    }
    default:
      sendResponse({ success: false, error: "Unknown message type" });
      return true;
  }
});

console.log("[AraSub] Background service worker ready");
