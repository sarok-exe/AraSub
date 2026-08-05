(function () {
  "use strict";

  const MSG = {
    SUBTITLE_JSON3: "__ARA_SUBTITLE_JSON3__",
    CAPTION_TRACKS: "__ARA_CAPTION_TRACKS__",
    SET_LANG: "__ARA_SET_LANG__",
    TIMING: "__ARA_TIMING__",
    REQUEST_LAST: "__ARA_REQUEST_LAST__",
  };

  function err(code, msg, ctx) {
    const e = { type: "ARA_ERROR", code, message: msg, context: ctx || "content", t: Date.now() };
    console.warn(`[${e.context}] ${e.code}: ${e.message}`);
    return e;
  }

  try {
    const s = document.createElement("script");
    s.src = chrome.runtime.getURL("src/content/content-main.js");
    s.onload = () => s.remove();
    (document.head || document.documentElement || document).appendChild(s);
  } catch (e) {
    err("INJECT_FAILED", e.message, "content.inject");
  }

  let state = {
    nativeLang: "en",
    targetLang: "en",
    fromLang: "auto",
    enabled: true,
    mode: "bilingual",
    showOverlay: true,
    cues: [],
    sourceLang: null,
    trackName: null,
    videoTitle: "",
    videoId: null,
    videoDuration: 0,
    translationCache: new Map(),
    inflight: new Map(),
  };

  const SAMPLE_SIZE = 80;

  function parseJson3Events(json3Text) {
    try {
      const t = JSON.parse(json3Text);
      const events = Array.isArray(t.events) ? t.events : [];
      const out = [];
      for (const e of events) {
        const segs = Array.isArray(e.segs) ? e.segs : [];
        const text = segs.map((s) => s.utf8 || "").join("").replace(/\s+/g, " ").trim();
        if (!text) continue;
        const start = typeof e.tStartMs === "number" ? e.tStartMs / 1000 : 0;
        const dur = typeof e.dDurationMs === "number" ? e.dDurationMs / 1000 : 1;
        if (dur <= 0 || text.length < 1) continue;
        out.push({ start, end: start + dur, text });
      }
      return out;
    } catch (e) {
      err("PARSE_JSON3_FAILED", e.message, "content.parse");
      return [];
    }
  }

  function dedupCues(cues) {
    const seen = new Set();
    const out = [];
    for (const c of cues) {
      const key = c.start.toFixed(2) + "|" + c.text.slice(0, 40);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(c);
    }
    out.sort((a, b) => a.start - b.start);
    return out;
  }

  function mergeOverlaps(cues) {
    if (cues.length === 0) return cues;
    const out = [cues[0]];
    for (let i = 1; i < cues.length; i++) {
      const prev = out[out.length - 1];
      const cur = cues[i];
      if (cur.start < prev.end - 0.05) {
        prev.end = Math.max(prev.end, cur.end);
        if (cur.text.length > prev.text.length) prev.text = cur.text;
      } else {
        out.push(cur);
      }
    }
    return out;
  }

  function isProbablyLatin(s) {
    return /^[\x20-\x7F\u00A0-\u00FF\u0100-\u017F]+$/.test(s);
  }
  function isProbablyArabic(s) {
    return /[\u0600-\u06FF]/.test(s);
  }
  function isProbablyCJK(s) {
    return /[\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/.test(s);
  }
  function isProbablyCyrillic(s) {
    return /[\u0400-\u04FF]/.test(s);
  }
  function isProbablyDevanagari(s) {
    return /[\u0900-\u097F]/.test(s);
  }

  function detectCueLang(text) {
    if (!text || text.length < 2) return "und";
    const sample = text.slice(0, SAMPLE_SIZE);
    if (isProbablyArabic(sample)) return "ar";
    if (isProbablyCJK(sample)) return "zh";
    if (isProbablyCyrillic(sample)) return "ru";
    if (isProbablyDevanagari(sample)) return "hi";
    if (isProbablyLatin(sample)) {
      const commonEN = /\b(the|is|are|was|were|and|of|to|in|that|it|for|on|with|as|at|be|this|have|has|had|will|would|can|could|should|do|does|did|but|or|not|so|if|by|from|about|into|over|after|before|because|while|when|where|what|how|why|who|which|their|there|these|those|than|then|them|they|your|you|our|out|up|down|just|only|very|more|less|also|even|still|many|much|some|any|all|each|every|no|yes)\b/i;
      return commonEN.test(sample) ? "en" : "latin";
    }
    return "und";
  }

  function renderTextImage(text) {
    return new Promise((resolve) => {
      const s = String(text || "").trim();
      if (!s) return resolve(null);
      const MAX_W = 1200;
      const MAX_DIM = 1400;
      const baseFont = 44;
      const probe = document.createElement("canvas");
      const pctx = probe.getContext("2d");
      if (!pctx) return resolve(null);
      pctx.font = baseFont + "px sans-serif";
      const words = s.split(/\s+/);
      const lines = [];
      let cur = "";
      for (const w of words) {
        const cand = cur ? cur + " " + w : w;
        if (pctx.measureText(cand).width > MAX_W && cur) {
          lines.push(cur);
          cur = w;
        } else {
          cur = cand;
        }
      }
      if (cur) lines.push(cur);
      const lineHeight = Math.round(baseFont * 1.35);
      const pad = 16;
      const textW = Math.max(...lines.map((l) => Math.ceil(pctx.measureText(l).width)));
      const textH = lines.length * lineHeight;
      const scale = Math.min(1, MAX_DIM / (textW + pad * 2), MAX_DIM / (textH + pad * 2));
      const cw = Math.max(1, Math.round((textW + pad * 2) * scale));
      const ch = Math.max(1, Math.round((textH + pad * 2) * scale));
      const canvas = document.createElement("canvas");
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext("2d");
      if (!ctx) return resolve(null);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = "#000000";
      ctx.font = Math.max(8, Math.round(baseFont * scale)) + "px sans-serif";
      ctx.textBaseline = "middle";
      lines.forEach((l, i) => {
        ctx.fillText(l, pad * scale, pad * scale + (i + 0.5) * lineHeight * scale, textW * scale);
      });
      canvas.toBlob((blob) => {
        if (!blob) return resolve(null);
        blob.arrayBuffer().then((ab) => resolve({ bytes: new Uint8Array(ab), width: cw, height: ch })).catch(() => resolve(null));
      }, "image/png");
    });
  }

  async function translateOne(text, target, source) {
    if (!text || !target) return "";
    const src = source && source !== "auto" ? source : "auto";
    const key = src + "|" + target + "|" + text;
    if (state.translationCache.has(key)) return state.translationCache.get(key);
    if (state.inflight.has(key)) return state.inflight.get(key);
    const p = (async () => {
      let out = "";
      try {
        const img = await renderTextImage(text);
        if (img && img.bytes && window.LensApi) {
          out = await window.LensApi.translateImage(img.bytes, img.width, img.height, target, src === "auto" ? null : src);
        }
      } catch (e) {
        err("LENS_FAIL", e.message, "content.lens");
      }
      if (!out) {
        try {
          const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(src)}&tl=${encodeURIComponent(target)}&dt=t&q=${encodeURIComponent(text)}`;
          const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
          if (!res.ok) throw new Error("HTTP " + res.status);
          const j = await res.json();
          const segs = Array.isArray(j?.[0]) ? j[0] : [];
          out = segs.map((s) => (Array.isArray(s) && typeof s[0] === "string") ? s[0] : "").join("");
        } catch (e) {
          err("TRANSLATE_FAIL", e.message, "content.translate");
          return "[unavailable]";
        }
      }
      if (!out) return "[unavailable]";
      state.translationCache.set(key, out);
      return out;
    })();
    state.inflight.set(key, p);
    p.finally(() => state.inflight.delete(key)).catch(() => {});
    return p;
  }

  function effectiveFrom() {
    if (state.fromLang && state.fromLang !== "auto") return state.fromLang;
    return state.sourceLang || "auto";
  }

  function preloadTranslations(cues, target) {
    if (!target || target === "auto") return;
    const from = effectiveFrom();
    const queue = [];
    for (const c of cues) {
      if (c.text.length < 2 || c.text.length > 400) continue;
      const lang = detectCueLang(c.text);
      if (lang === target) continue;
      queue.push(translateOne(c.text, target, from).catch(() => ""));
      if (queue.length >= 6) break;
    }
    Promise.allSettled(queue);
  }

  let host = null;
  let shadow = null;
  let cueEls = new Map();
  let currentT = 0;

  function ensureHost() {
    if (host && document.body && host.isConnected) return host;
    host = document.createElement("div");
    host.id = "arasub-overlay-host";
    host.style.cssText = "position:fixed;left:0;right:0;bottom:0;top:0;pointer-events:none;z-index:2147483646;";
    (document.body || document.documentElement).appendChild(host);
    shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = `
      .row { pointer-events: auto; position: absolute; left: 50%; transform: translateX(-50%); max-width: 90%; text-align: center; font-family: inherit; line-height: 1.35; padding: 6px 12px; border-radius: 8px; }
      .src { font-weight: 600; color: #fff; background: rgba(8,8,8,0.76); }
      .tgt { margin-top: 4px; color: #ffd866; background: rgba(8,8,8,0.76); }
      .word { cursor: pointer; padding: 0 1px; border-radius: 2px; }
      .word:hover { background: rgba(255,216,102,0.25); }
      .word.saved { color: #4caf50; }
      .empty { color: #888; font-size: 12px; padding: 4px 8px; }
    `;
    shadow.appendChild(style);
    const pos = document.createElement("div");
    pos.id = "arasub-pos";
    pos.style.cssText = "position:absolute;left:0;right:0;pointer-events:none;";
    shadow.appendChild(pos);
    applyStyle();
    return host;
  }

  function applyStyle() {
    if (!shadow) return;
    const pos = shadow.getElementById("arasub-pos");
    if (!pos) return;
    chrome.storage.local.get({ subPosition: 24, subtitleFontSize: 18 }, (r) => {
      pos.style.bottom = (r.subPosition || 24) + "px";
      pos.style.fontSize = (r.subtitleFontSize || 18) + "px";
    });
  }

  function showCue(cue, translated) {
    ensureHost();
    const pos = shadow.getElementById("arasub-pos");
    if (!pos) return;
    let row = cueEls.get(cue);
    if (!row) {
      row = document.createElement("div");
      row.className = "row";
      const src = document.createElement("div");
      src.className = "src";
      const tgt = document.createElement("div");
      tgt.className = "tgt";
      row.appendChild(src);
      row.appendChild(tgt);
      renderWords(src, cue.text);
      tgt.textContent = translated || "";
      pos.appendChild(row);
      cueEls.set(cue, row);
    } else {
      const tgt = row.querySelector(".tgt");
      if (tgt) tgt.textContent = translated || "";
    }
  }

  function hideCue(cue) {
    const row = cueEls.get(cue);
    if (row && row.parentNode) row.parentNode.removeChild(row);
    cueEls.delete(cue);
  }

  function clearOverlay() {
    for (const cue of Array.from(cueEls.keys())) hideCue(cue);
  }

  function renderWords(container, text) {
    container.textContent = "";
    const re = /([\p{L}\p{N}']+)|(\s+)|([^\p{L}\p{N}\s]+)/gu;
    let m;
    while ((m = re.exec(text)) !== null) {
      if (m[1]) {
        const sp = document.createElement("span");
        sp.className = "word";
        sp.textContent = m[1];
        sp.dataset.word = m[1];
        sp.addEventListener("click", onWordClick);
        container.appendChild(sp);
      } else if (m[2]) {
        container.appendChild(document.createTextNode(m[2]));
      } else if (m[3]) {
        container.appendChild(document.createTextNode(m[3]));
      }
    }
  }

  async function onWordClick(e) {
    const w = e.currentTarget;
    if (w.classList.contains("saved")) return;
    const word = w.dataset.word;
    if (!word) return;
    const sentence = w.closest(".row")?.querySelector(".src")?.textContent || "";
    chrome.runtime.sendMessage(
      { type: "SAVE_WORD", payload: { word, sentence, videoId: state.videoId, videoTitle: state.videoTitle } },
      (resp) => {
        if (resp && resp.success) {
          w.classList.add("saved");
        }
      }
    );
  }

  function activeCueAt(t) {
    const hits = [];
    for (const c of state.cues) {
      if (t >= c.start && t < c.end) hits.push(c);
    }
    return hits;
  }

  function pickNativeLang() {
    try {
      const tags = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language || "en"];
      for (const t of tags) {
        const base = String(t).toLowerCase().split("-")[0];
        if (base) return base;
      }
    } catch {}
    return "en";
  }

  function updateOverlayVisibility() {
    if (!host) return;
    const shouldShow = state.enabled && state.showOverlay && state.cues.length > 0;
    host.style.display = shouldShow ? "" : "none";
  }

  function onCuesReady(payload) {
    state.cues = mergeOverlaps(dedupCues(parseJson3Events(payload.json3)));
    state.sourceLang = payload.sourceLang;
    state.trackName = payload.trackName;
    state.videoId = payload.videoId || state.videoId;
    state.videoTitle = payload.videoTitle || state.videoTitle;
    cueEls.clear();
    clearOverlay();

    const sameLang = state.sourceLang && state.sourceLang === state.targetLang;
    const sameAsNative = state.sourceLang && state.sourceLang === state.nativeLang;
    if (sameAsNative) {
      state.showOverlay = false;
      updateOverlayVisibility();
      autoDownload();
    } else if (state.mode === "download") {
      state.showOverlay = false;
      updateOverlayVisibility();
    } else {
      state.showOverlay = true;
      updateOverlayVisibility();
      preloadTranslations(state.cues, state.targetLang);
    }
  }

  function autoDownload() {
    if (!state.cues.length) return;
    chrome.runtime.sendMessage(
      {
        type: "DOWNLOAD_SUBS",
        payload: {
          cues: state.cues,
          format: "srt",
          lang: state.sourceLang,
          title: state.videoTitle || "subtitles",
        },
      },
      () => {}
    );
  }

  let raf = 0;
  function tick() {
    raf = requestAnimationFrame(tick);
    if (!state.showOverlay || !state.cues.length) return;
    const p = document.getElementById("movie_player");
    let t = currentT;
    if (p && typeof p.getCurrentTime === "function") {
      try { t = p.getCurrentTime(); } catch {}
    }
    if (Math.abs(t - currentT) < 0.05 && cueEls.size) return;
    currentT = t;
    const hits = activeCueAt(t);
    const activeSet = new Set(hits);
    for (const [c, el] of cueEls) {
      if (!activeSet.has(c)) hideCue(c);
    }
    for (const c of hits) {
      const from = effectiveFrom();
      const cached = state.translationCache.get(from + "|" + state.targetLang + "|" + c.text);
      showCue(c, cached);
      if (!cached && state.targetLang !== state.sourceLang) {
        translateOne(c.text, state.targetLang, from).then((tr) => {
          if (activeCueAt(currentT).includes(c)) showCue(c, tr);
        });
      }
    }
  }

  window.addEventListener("message", (e) => {
    if (e.source !== window) return;
    const d = e.data;
    if (!d || typeof d !== "object") return;
    if (d.type === MSG.SUBTITLE_JSON3 && d.payload) {
      onCuesReady(d.payload);
    } else if (d.type === MSG.CAPTION_TRACKS) {
      state.cues = [];
      state.sourceLang = d.payload?.sourceLang || null;
      updateOverlayVisibility();
    } else if (d.type === MSG.TIMING) {
      if (typeof d.t === "number") currentT = d.t;
    }
  });

  function loadSettingsAndStart() {
    chrome.storage.local.get(
      {
        nativeLang: null,
        targetLang: "en",
        fromLang: "auto",
        enabled: true,
        mode: "bilingual",
        subPosition: 24,
        subtitleFontSize: 18,
      },
      (r) => {
        state.nativeLang = r.nativeLang || pickNativeLang();
        state.targetLang = r.targetLang || "en";
        state.fromLang = r.fromLang || "auto";
        state.enabled = r.enabled !== false;
        state.mode = r.mode || "bilingual";
        window.postMessage({ type: MSG.SET_LANG, lang: state.targetLang }, "*");
        applyStyle();
        updateOverlayVisibility();
        if (document.title) state.videoTitle = document.title;
        const v = new URL(location.href).searchParams.get("v");
        if (v) state.videoId = v;
        try {
          const m = document.querySelector("meta[itemprop='name']") || document.querySelector("meta[property='og:title']");
          if (m && m.content) state.videoTitle = m.content;
        } catch {}
        if (!raf) tick();
      }
    );
  }

  chrome.runtime.onMessage.addListener((r, sender, sendResponse) => {
    if (!r || typeof r !== "object") return;
    if (r.type === "__ARA_REQUEST_CUES__") {
      sendResponse({
        cues: state.cues,
        title: state.videoTitle,
        lang: state.sourceLang,
      });
      return true;
    }
    if (r.type === "STYLE_CHANGED") applyStyle();
    else     if (r.type === "LANG_CHANGED") {
      state.targetLang = r.lang;
      state.sourceLang = r.sourceLang || state.sourceLang;
      if (r.fromLang) state.fromLang = r.fromLang;
      window.postMessage({ type: MSG.SET_LANG, lang: state.targetLang }, "*");
      cueEls.clear();
      clearOverlay();
      state.translationCache.clear();
      if (state.cues.length) {
        const sameAsNative = state.sourceLang && state.sourceLang === state.nativeLang;
        if (sameAsNative || state.mode === "download") {
          state.showOverlay = false;
          updateOverlayVisibility();
          if (sameAsNative) autoDownload();
        } else {
          state.showOverlay = true;
          updateOverlayVisibility();
          preloadTranslations(state.cues, state.targetLang);
        }
      }
    } else if (r.type === "FROM_LANG_CHANGED") {
      state.fromLang = r.lang || "auto";
      cueEls.clear();
      clearOverlay();
      state.translationCache.clear();
      if (state.cues.length && state.targetLang !== state.sourceLang && state.mode !== "download") {
        state.showOverlay = true;
        updateOverlayVisibility();
        preloadTranslations(state.cues, state.targetLang);
      }
    } else if (r.type === "NATIVE_LANG_CHANGED") {
      state.nativeLang = r.lang;
      cueEls.clear();
      clearOverlay();
      if (state.cues.length) {
        const sameAsNative = state.sourceLang && state.sourceLang === state.nativeLang;
        if (sameAsNative) {
          state.showOverlay = false;
          updateOverlayVisibility();
          autoDownload();
        } else if (state.mode !== "download") {
          state.showOverlay = true;
          updateOverlayVisibility();
          preloadTranslations(state.cues, state.targetLang);
        }
      }
    } else if (r.type === "MODE_CHANGED") {
      state.mode = r.mode;
      const sameAsNative = state.sourceLang && state.sourceLang === state.nativeLang;
      if (state.mode === "download" || sameAsNative) {
        state.showOverlay = false;
        updateOverlayVisibility();
      } else if (state.cues.length) {
        state.showOverlay = true;
        updateOverlayVisibility();
        preloadTranslations(state.cues, state.targetLang);
      }
    } else if (r.type === "TOGGLE") {
      state.enabled = !!r.enabled;
      updateOverlayVisibility();
    }
  });

  document.addEventListener("yt-navigate-finish", () => {
    cueEls.clear();
    clearOverlay();
    state.cues = [];
    state.sourceLang = null;
    const u = new URL(location.href);
    const v = u.pathname === "/watch" ? u.searchParams.get("v") : (u.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]+)/)?.[1] || null);
    state.videoId = v;
    state.videoTitle = document.title;
    try {
      const m = document.querySelector("meta[itemprop='name']") || document.querySelector("meta[property='og:title']");
      if (m && m.content) state.videoTitle = m.content;
    } catch {}
    window.postMessage({ type: MSG.REQUEST_LAST }, "*");
  });

  loadSettingsAndStart();
})();
