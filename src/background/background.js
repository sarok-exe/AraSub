function err(code, msg, ctx) {
  const e = { type: "ARA_ERROR", code, message: msg, context: ctx || "bg", t: Date.now() };
  console.warn(`[${e.context}] ${e.code}: ${e.message}`);
  return e;
}

function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

function formatSrtTime(sec) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const ms = Math.round(sec * 1000);
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const milli = ms % 1000;
  const pad = (n, w) => String(n).padStart(w, "0");
  return `${pad(h,2)}:${pad(m,2)}:${pad(s,2)},${pad(milli,3)}`;
}

function formatVttTime(sec) {
  return formatSrtTime(sec).replace(",", ".");
}

function buildSrt(cues) {
  return cues.map((c, i) =>
    `${i + 1}\n${formatSrtTime(c.start)} --> ${formatSrtTime(c.end)}\n${c.text}\n`
  ).join("\n");
}

function buildVtt(cues) {
  const body = cues.map((c) =>
    `${formatVttTime(c.start)} --> ${formatVttTime(c.end)}\n${c.text}`
  ).join("\n\n");
  return `WEBVTT\n\n${body}\n`;
}

function sanitizeFilename(name, lang) {
  const base = String(name || "subtitles").replace(/[\\/:*?"<>|]+/g, "_").slice(0, 80);
  return `${base}-${lang || "subs"}.srt`;
}

function sanitizeVttFilename(name, lang) {
  const base = String(name || "subtitles").replace(/[\\/:*?"<>|]+/g, "_").slice(0, 80);
  return `${base}-${lang || "subs"}.vtt`;
}

function cleanWord(s) {
  const t = String(s || "").toLowerCase().replace(/^[^a-z\p{L}]+/u, "").replace(/[^a-z\p{L}']+$/u, "");
  return /[a-z\p{L}]/u.test(t) ? t : "";
}

function todayKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function yestKey(d = new Date()) {
  const t = new Date(d); t.setDate(t.getDate() - 1);
  return todayKey(t);
}

function bumpStreak(prev) {
  const today = todayKey();
  const yest = yestKey();
  if (prev.lastDay === today) return { count: prev.count || 0, lastDay: today };
  if (prev.lastDay === yest) return { count: (prev.count || 0) + 1, lastDay: today };
  return { count: 1, lastDay: today };
}

chrome.runtime.onMessage.addListener((r, sender, sendResponse) => {
  try {
    if (!r || typeof r !== "object") return;

    if (r.type === "SAVE_WORD") {
      const w = cleanWord(r.payload?.word);
      if (!w) { sendResponse({ success: false, error: "empty" }); return true; }
      chrome.storage.local.get({ vocab: [] }, (st) => {
        const list = Array.isArray(st.vocab) ? st.vocab : [];
        const exists = list.find((v) => v.word === w);
        if (exists) {
          exists.seenCount = (exists.seenCount || 1) + 1;
          exists.lastSeen = Date.now();
        } else {
          if (list.length >= 1000) list.shift();
          list.push({
            word: w,
            translation: "",
            sentence: r.payload?.sentence || "",
            videoId: r.payload?.videoId || "",
            videoTitle: r.payload?.videoTitle || "",
            added: Date.now(),
            seenCount: 1,
          });
        }
        chrome.storage.local.set({ vocab: list }, () => sendResponse({ success: true, exists: !!exists, count: list.length }));
      });
      return true;
    }

    if (r.type === "GET_VOCAB") {
      chrome.storage.local.get({ vocab: [] }, (st) => {
        sendResponse({ success: true, data: { vocab: st.vocab || [] } });
      });
      return true;
    }

    if (r.type === "REMOVE_WORD") {
      const w = cleanWord(r.payload?.word);
      if (!w) { sendResponse({ success: false }); return true; }
      chrome.storage.local.get({ vocab: [] }, (st) => {
        const list = (st.vocab || []).filter((v) => v.word !== w);
        chrome.storage.local.set({ vocab: list }, () => sendResponse({ success: true, count: list.length }));
      });
      return true;
    }

    if (r.type === "DOWNLOAD_SUBS") {
      const { cues, format, lang, title } = r.payload || {};
      if (!Array.isArray(cues) || cues.length === 0) {
        sendResponse({ success: false, error: "no cues" });
        return true;
      }
      const fmt = format === "vtt" ? "vtt" : "srt";
      const text = fmt === "vtt" ? buildVtt(cues) : buildSrt(cues);
      const dataUrl = "data:text/" + fmt + ";charset=utf-8," + encodeURIComponent(text);
      const filename = (fmt === "vtt" ? sanitizeVttFilename : sanitizeFilename)(title, lang);
      chrome.downloads.download({ url: dataUrl, filename, saveAs: false }, (downloadId) => {
        if (chrome.runtime.lastError) {
          sendResponse({ success: false, error: chrome.runtime.lastError.message });
        } else {
          sendResponse({ success: true, downloadId, filename });
        }
      });
      return true;
    }

    if (r.type === "RECORD_QUIZ") {
      const { right, wrong, mode, count } = r.payload || {};
      chrome.storage.local.get({ quizHistory: [], streak: { count: 0, lastDay: "" } }, (st) => {
        const hist = Array.isArray(st.quizHistory) ? st.quizHistory : [];
        if (hist.length >= 500) hist.shift();
        hist.push({ t: Date.now(), right: right || 0, wrong: wrong || 0, mode: mode || "mc", count: count || 0 });
        const newStreak = bumpStreak(st.streak || { count: 0, lastDay: "" });
        const todayStats = hist.filter((h) => new Date(h.t).toDateString() === new Date().toDateString());
        const todayRight = todayStats.reduce((a, h) => a + (h.right || 0), 0);
        const todayWrong = todayStats.reduce((a, h) => a + (h.wrong || 0), 0);
        chrome.storage.local.set({ quizHistory: hist, streak: newStreak }, () => {
          sendResponse({
            success: true,
            streak: newStreak.count,
            todayRight,
            todayWrong,
            totalQuizzes: hist.length,
          });
        });
      });
      return true;
    }

    if (r.type === "GET_STATS") {
      chrome.storage.local.get(
        { vocab: [], quizHistory: [], streak: { count: 0, lastDay: "" } },
        (st) => {
          const today = new Date().toDateString();
          const todayStats = (st.quizHistory || []).filter((h) => new Date(h.t).toDateString() === today);
          const todayRight = todayStats.reduce((a, h) => a + (h.right || 0), 0);
          const todayWrong = todayStats.reduce((a, h) => a + (h.wrong || 0), 0);
          sendResponse({
            success: true,
            data: {
              vocabCount: (st.vocab || []).length,
              streak: st.streak || { count: 0, lastDay: "" },
              todayRight,
              todayWrong,
              totalQuizzes: (st.quizHistory || []).length,
            },
          });
        }
      );
      return true;
    }

    if (r.type === "GET_NATIVE_LANG") {
      chrome.storage.local.get({ nativeLang: null }, (st) => {
        sendResponse({ success: true, nativeLang: st.nativeLang || null });
      });
      return true;
    }

    if (r.type === "SET_NATIVE_LANG") {
      const lang = String(r.payload?.lang || "").toLowerCase().split("-")[0];
      if (!lang) { sendResponse({ success: false }); return true; }
      chrome.storage.local.set({ nativeLang: lang }, () => {
        chrome.tabs.query({ url: "*://www.youtube.com/*" }, (tabs) => {
          for (const t of tabs) chrome.tabs.sendMessage(t.id, { type: "NATIVE_LANG_CHANGED", lang }).catch(() => {});
        });
        sendResponse({ success: true, nativeLang: lang });
      });
      return true;
    }

    sendResponse({ success: false, error: "unknown_type" });
  } catch (e) {
    err("MSG_HANDLER", e.message, "bg");
    try { sendResponse({ success: false, error: e.message }); } catch {}
  }
  return true;
});

console.log("[AraSub] background started");
