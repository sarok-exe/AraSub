(function () {
  "use strict";

  try {
    const e = document.createElement("script");
    e.src = chrome.runtime.getURL("content-main.js");
    e.onload = function() { e.remove(); };
    (document.head || document.documentElement || document).appendChild(e);
  } catch (e) {
    console.warn("[AraSub] Failed to inject content-main.js:", e);
  }

  const ee = "__ARA_",
    Qe = `${ee}CAPTION_TRACKS__`,
    Ze = `${ee}SUBTITLE_XML__`,
    et = `${ee}SUBTITLE_JSON3__`,
    tt = `${ee}REQUEST_INITIAL_PLAYER__`,
    sl = `${ee}SET_LANG__`,
    _msgRetry = `${ee}RETRY_CAPTIONS__`,
    _msgStatus = `${ee}STATUS__`,
    _msgAck = `${ee}ACK__`,
    Se = 1500,
    nt = { targetLanguage: "ar" },
    xe = {
      maxSentenceWords: 24,
      maxSentenceChars: 180,
      maxSentenceDuration: 3,
      hardGapSeconds: 1,
      abbreviationRegex: /^(?:etc|mr|mrs|ms|dr|prof|sr|jr|u\.s|u\.k|co|inc|ltd|st|p\.a|\d+)\.$/i,
      softSplitWords: new Set(["and","but","so","because","which","that","when","while","then"]),
      breakWords: new Set(["mhm","um","well","okay","oh","yep","yes","hey","hi","yeah","because","and","but","which","so","where","what","now","or","how","after"]),
      endWords: new Set(["in","is","and","are","not","an","a","some","the","but","our","for","of","if","his","her","my","this","has"]),
      startWords: new Set(["or","to","in","has","of","are","is","with","days","years"]),
    },
    ot = new Set(["a","an","the","of","to","for","in","on","at","by","with","from","as","is","are","was","were","be","been","being","and","or","but","so","if","that","this","these","those","i","you","he","she","it","we","they","me","him","her","us","them","my","your","his","its","our","their"]);

  let _pt = null, _ps = null, mixedEnabled = !1, _geomObserver = null;

  // ═══════════════════════════════════════════════════════════════
  //  STREAMING TRANSLATION ENGINE v4.0 — retry + backoff + logs
  // ═══════════════════════════════════════════════════════════════
  const TRANSLATE_CONCURRENCY = 3;
  const TRANSLATE_BATCH_SIZE = 8;
  const POLL_INTERVAL = 400;
  const MAX_RETRIES = 3;
  const RETRY_DELAY = 800;
  const CONSECUTIVE_FAILURE_LIMIT = 24;

  let _sessionCues = null;
  let _sessionTargetLang = null;
  let _sessionToken = 0;
  let _translationQueue = [];
  let _batchesInFlight = 0;
  let _translationPoller = null;
  let _lastCueKey = "";
  let _lastProgress = -1;
  let _firstBatchDone = false;
  let _lastTtsStart = null;
  let _cuesByText = new Map();
  let _lastPayloadKey = "";
  let _stats = { done: 0, gaveUp: 0 };
  let _consecutiveFailures = 0;

  function Te(e) {
    return e.replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&#39;/g,"'");
  }

  function ke(e) {
    if (!e) return [];
    const t = [], n = /<text\s+([^>]*)>([\s\S]*?)<\/text>/g;
    let r;
    for (; (r = n.exec(e)) !== null; ) {
      const o = r[1] ?? "", a = r[2] ?? "",
        i = o.match(/start="([^"]+)"/), c = i ? parseFloat(i[1] ?? "0") : 0,
        f = o.match(/dur="([^"]+)"/), p = f ? parseFloat(f[1] ?? "3") : 3,
        l = Te(a).trim();
      l && t.push({ start: c, duration: p, text: l });
    }
    if (t.length === 0) {
      // YouTube's translated timedtext uses srv3 (<p t="..." d="...">).
      const pRe = /<p\b([^>]*)>([\s\S]*?)<\/p>/g;
      let pm;
      while ((pm = pRe.exec(e)) !== null) {
        const o = pm[1] ?? "", a = pm[2] ?? "",
          i = o.match(/\bt="(-?[\d.]+)"/);
        if (!i) continue;
        const f = o.match(/\bd="(-?[\d.]+)"/),
          l = Te(a.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
        l && t.push({ start: parseFloat(i[1] || "0") / 1000, duration: f ? parseFloat(f[1] || "0") / 1000 : 0, text: l });
      }
    }
    return t;
  }

  function Ee(e) {
    if (!e.trim()) return [];
    let t;
    try { t = JSON.parse(e); } catch { return []; }
    return (t.events ?? []).map((n) => {
      const segs = (n.segs ?? []).map((s) => ({ text: s.utf8 ?? "", offset: s.tOffsetMs ?? 0 }));
      const r = segs.map((s) => s.text).join("").replace(/\s+/g, " ").trim();
      const o = typeof n.tStartMs == "number" ? n.tStartMs / 1e3 : 0,
        a = typeof n.dDurationMs == "number" ? n.dDurationMs / 1e3 : 0;
      return { start: o, duration: a, text: r, segs };
    }).filter((n) => n.text.length > 0);
  }

  function rt(e) {
    const t = Ee(e);
    if (t.length === 0) return [];
    return Ie(t.map((a) => ({ ...a, translationSourceText: a.text, translationGroupId: 0, translationStartRatio: 0, translationEndRatio: 1 })));
  }

  // Guard: never translate Arabic (including regional dialects) into Arabic.
  const ARABIC_SCRIPT_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g;
  const LETTER_RE = /[A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF\u0600-\u06FF\u0900-\u097F\u0E00-\u0E7F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/g;

  function _looksArabic(e) {
    const t = String(e || "");
    if (!t) return false;
    const n = (t.match(ARABIC_SCRIPT_RE) || []).length;
    const r = (t.match(LETTER_RE) || []).length;
    return n >= 4 && n / Math.max(1, r) >= 0.5;
  }

  function _cuesLookArabic(e) {
    return _looksArabic((e || []).map((t) => t.text || "").join(" "));
  }

  function at(e) { return Ie(Ee(e)); }

  function stWithCues(e, n) {
    if (n.length === 0) return 0;
    let r = 0, prev = null, prevEnd = -1;
    for (const o of e) {
      const a = yt(o, n);
      if (!a) continue;
      // One YouTube Arabic cue can span several sentence cues. Do not repeat
      // it; let those sentences fall back to per-sentence translation.
      const repeated = a === prev && o.start - prevEnd < 0.3;
      if (!repeated) {
        o.translatedText = a;
        r++;
      }
      prev = a;
      prevEnd = o.start + o.duration;
    }
    return r;
  }

  function st(e, t) {
    return stWithCues(e, at(t));
  }

  function stXml(e, xml) {
    return stWithCues(e, ke(xml));
  }

  function it(e, t) {
    const n = [];
    let r = null;
    const o = () => { !r || r.tokens.length === 0 || (se(n, r.start, r.end, r.tokens), (r = null)); };
    for (const a of e) {
      const i = Le(a.text);
      if (!i) continue;
      const c = ft(i), f = te(i);
      if (f.length === 0) continue;
      const p = a.start + a.duration;
      if (!r) { ((r = { start: a.start, end: p, tokens: f }), Re(n, () => r, (g) => { r = g; }, t)); continue; }
      const l = a.start - r.end, h = mt(Y(r.tokens), t), d = h && Me(r.tokens, f, l, t);
      if (c || l > t.hardGapSeconds || (h && !d))
        (o(), (r = { start: a.start, end: p, tokens: f }));
      else {
        const g = gt(r.tokens, f), b = f.slice(g);
        (b.length > 0 && r.tokens.push(...b), (r.end = Math.max(r.end, p)));
      }
      Re(n, () => r, (g) => { r = g; }, t);
    }
    return (o(), n);
  }

  function lt(e) { return ct(e); }

  function ct(e) {
    const t = (l) => { const h = l.languageCode.toLowerCase(), d = l.vssId?.toLowerCase() ?? ""; return h.startsWith("en") || d.includes("en-orig"); },
      n = (l) => l.kind !== "asr" && !l.vssId?.startsWith("a."),
      r = (l) => l.languageCode.toLowerCase() === "en",
      o = (l) => { const h = l.languageCode.toLowerCase(), d = l.vssId?.toLowerCase() ?? ""; return h === "en-orig" || d.includes("en-orig"); },
      a = e.find((l) => t(l) && n(l) && r(l));
    if (a) return a;
    const i = e.find((l) => t(l) && n(l));
    if (i) return i;
    const c = e.find((l) => t(l) && o(l));
    if (c) return c;
    const f = e.find((l) => t(l) && l.kind === "asr" && r(l));
    if (f) return f;
    return e.find((l) => t(l) && l.kind === "asr") || null;
  }

  function ut(e) { return e.trim() ? e.split(/\s+/).filter((t) => t.length > 0) : []; }

  function dt(e, t) {
    const original = Ce(String(e ?? "").replace(/\n+/g, " ").trim());
    const translated = Ce(String(t ?? "").replace(/\n+/g, " ").trim());
    let html = `<div class="subtitle-original">${original}</div>`;
    if (translated) html += `<div class="subtitle-translated">${translated}</div>`;
    return html;
  }

  function Ce(e) { return e.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;"); }
  function pt(e) { return e.replace(/&/g,"&amp;").replace(/"/g,"&quot;"); }
  function $(e) { return e.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;"); }

  function Le(e) { return Te(e).replace(/\s+/g, " ").trim(); }
  function ft(e) { return /^>>\s*/.test(e); }
  function te(e) { return e.split(/\s+/).filter(Boolean); }
  function A(e) { return e.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""); }

  function gt(e, t) {
    const n = Math.min(e.length, t.length);
    for (let r = n; r > 0; r--) {
      let o = !0;
      for (let a = 0; a < r; a++)
        if (A(e[e.length - r + a] ?? "") !== A(t[a] ?? "")) { o = !1; break; }
      if (o) return r === 1 && ht(e[e.length - 1] ?? "") ? 0 : r;
    }
    return 0;
  }

  function ht(e) { const t = A(e); return t.length > 2 && !ot.has(t); }
  function Y(e) { return e.join(" ").replace(/\s+([,.?!:;])/g, "$1").trim(); }

  function mt(e, t) {
    if (!/[.!?。？！]\s*$/.test(e)) return !1;
    const n = e.split(/\s+/).filter(Boolean).at(-1) ?? "";
    return !Ae(n, t);
  }

  function se(e, t, n, r) {
    const o = Y(r).replace(/^>>\s*/, "").trim();
    o && e.push({ start: t, duration: Math.max(0.5, n - t), text: o });
  }

  function bt(e, t) {
    const n = [];
    for (let r = 0; r < e.length; r++) {
      const o = e[r], a = te(o.text);
      if (a.length === 0) continue;
      const i = o.start + o.duration;
      let c = 0;
      const f = [];
      for (const p of t) {
        if (p.start + p.duration < o.start - 0.25 || p.start > i + 0.25) continue;
        if (c >= a.length) break;
        const h = te(Le(p.text).replace(/^>>\s*/, "")), d = wt(a, c, h);
        if (!d || d.length === 0) continue;
        const g = c;
        c += d.length;
        const b = c, S = f[f.length - 1], C = S ? S.start + S.duration : o.start,
          T = Math.max(p.start, o.start, C),
          U = Math.min(Math.max(p.start + p.duration, T + 0.5), i),
          V = Y(d).trim();
        V && f.push({ start: T, duration: Math.max(0.5, U - T), text: V, translationSourceText: o.text, translationGroupId: r, translationStartRatio: g / a.length, translationEndRatio: b / a.length });
      }
      if (c < a.length) {
        const p = c, l = a.slice(c), h = f[f.length - 1], d = h ? Math.min(i, h.start + h.duration) : o.start, g = Y(l).trim();
        g && f.push({ start: d, duration: Math.max(0.5, i - d), text: g, translationSourceText: o.text, translationGroupId: r, translationStartRatio: p / a.length, translationEndRatio: 1 });
      }
      if (f.length === 0) { n.push({ ...o, translationSourceText: o.text, translationGroupId: r, translationStartRatio: 0, translationEndRatio: 1 }); continue; }
      n.push(..._t(f));
    }
    return Ie(n);
  }

  function wt(e, t, n) {
    for (let r = 0; r < n.length; r++) {
      if (A(n[r] ?? "") !== A(e[t] ?? "")) continue;
      const o = [];
      let a = t, i = r;
      for (; a < e.length && i < n.length && A(n[i] ?? "") === A(e[a] ?? ""); )
        (o.push(e[a]), a++, i++);
      if (o.length > 0) return o;
    }
    return null;
  }

  function _t(e) {
    const t = [];
    for (const n of e) {
      const r = t[t.length - 1], o = te(n.text).length;
      r && r.translationGroupId === n.translationGroupId && o <= 2 && n.start - (r.start + r.duration) < 0.5
        ? ((r.text = `${r.text} ${n.text}`.trim()), (r.duration = Math.max(r.duration, n.start + n.duration - r.start)), (r.translationEndRatio = n.translationEndRatio))
        : t.push({ ...n });
    }
    return t;
  }

  function Ie(e) {
    const t = e.filter((r) => r.text.trim().length > 0).map((r) => ({ ...r })).sort((r, o) => r.start - o.start || r.duration - o.duration),
      n = [];
    for (let r = 0; r < t.length; r++) {
      const o = t[r], a = t[r + 1], i = o.start + o.duration;
      (a && a.start > o.start && a.start < i && (o.duration = Math.max(0.15, a.start - o.start)),
        !(o.duration <= 0) && n.push(o));
    }
    return n;
  }

  function yt(e, t) {
    const n = e.start, r = e.start + e.duration, o = n + e.duration / 2;
    let a = null;
    for (const i of t) {
      const c = i.start, f = i.start + i.duration,
        p = Math.max(0, Math.min(r, f) - Math.max(n, c)),
        l = o >= c && o < f,
        h = Math.max(Math.abs(o - c), Math.abs(o - f)),
        d = p + (l ? 10 : 0) - h * 0.001;
      d > 0 && (!a || d > a.score) && (a = { cue: i, score: d });
    }
    return a?.cue.text.trim() ?? "";
  }

  function Re(e, t, n, r) {
    const o = t();
    if (!o) return;
    let a = vt(o.tokens, r);
    if ((a === -1 && St(o, r) && (a = xt(o.tokens, r)), a === -1 || a >= o.tokens.length - 1)) {
      a === o.tokens.length - 1 && (se(e, o.start, o.end, o.tokens), n(null));
      return;
    }
    const i = o.tokens.slice(0, a + 1), c = o.tokens.slice(a + 1),
      f = i.length / o.tokens.length, p = o.start + (o.end - o.start) * f;
    (se(e, o.start, p, i), n({ start: p, end: o.end, tokens: c }));
  }

  function vt(e, t) {
    return e.findIndex((n, r) => {
      if (!/[.!?。？！]\s*$/.test(n) || Ae(n, t)) return !1;
      const o = e.slice(r + 1);
      return !(o.length > 0 && Me(e.slice(0, r + 1), o, 0, t));
    });
  }

  function St(e, t) {
    const n = Y(e.tokens);
    return e.tokens.length > t.maxSentenceWords || n.length > t.maxSentenceChars || e.end - e.start > t.maxSentenceDuration;
  }

  function xt(e, t) {
    const n = Math.min(8, e.length - 1), r = Math.min(e.length - 2, t.maxSentenceWords);
    for (let o = r; o >= n; o--) if (/[,;:]\s*$/.test(e[o] ?? "")) return o;
    for (let o = r; o >= n; o--) if (t.softSplitWords.has(A(e[o] ?? ""))) return o;
    return Math.min(r, Math.max(n, e.length - 2));
  }

  function Ae(e, t) {
    const n = e.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}.]+$/gu, "");
    return t.abbreviationRegex.test(n);
  }

  function Me(e, t, n, r) {
    const o = A(e[e.length - 1] ?? ""), a = A(t[0] ?? "");
    return !o || !a || n > r.hardGapSeconds ? !1 : r.endWords.has(o) || r.startWords.has(a);
  }

  function Tt(e, t, n) {
    return e.length === 0 ? [] : e.filter((o) => { const a = o.start + o.duration; return t >= o.start && t < a; }).sort((o, a) => o.start - a.start).slice(-(n ?? 2));
  }

  function kt(e, t) {
    let n = null;
    return (...o) => { (n !== null && clearTimeout(n), (n = setTimeout(() => { (e(...o), (n = null)); }, t))); };
  }

  function ie(e) {
    try {
      const t = new URL(e);
      return (t.hostname === "www.youtube.com" || t.hostname === "m.youtube.com" || t.hostname === "youtube.com") && t.pathname === "/watch" && t.searchParams.has("v");
    } catch { return !1; }
  }

  function P(e) { return e.match(/[?&]v=([a-zA-Z0-9_-]{11})/)?.[1] ?? null; }

  function Et() { return { looping: !1, segment: null, speed: 1 }; }
  function Ct(e, t) { return { ...e, looping: !0, segment: t }; }
  function Lt() { return { looping: !1, segment: null, speed: 1 }; }
  function It(e, t) { return e.looping && e.segment && t >= e.segment.start + e.segment.duration; }

  const Nt = 8;

  function Bt(e, t) {
    const n = e.top - t.top, r = e.left - t.left + e.width / 2, a = t.height - n + Nt, i = 140;
    let c = r - i;
    c < 0 && (c = 0);
    const f = t.width - i * 2;
    return (c > f && (c = f), { bottom: a, left: c });
  }

  function Dt(e, t, n) {
    const r = $(t);
    if ("error" in e) {
      const a = `https://www.google.com/search?q=define+${encodeURIComponent(t)}`;
      return `<div class="word-popup-header"><span class="word-popup-word">${r}</span></div><div class="word-popup-error">Definition not found. <a href="${$(a)}" target="_blank" rel="noopener noreferrer" class="word-popup-google-link">Search on Google</a></div><div class="word-popup-actions"><button class="word-popup-explain-btn" data-word="${pt(t)}">Explain</button><button class="word-popup-save-btn" data-word="${pt(t)}">Save to Vocab</button></div>`;
    }
    const o = [];
    (o.push('<div class="word-popup-header">'), o.push(`<span class="word-popup-word">${$(e.word)}</span>`),
      e.phonetic && o.push(`<span class="word-popup-phonetic">${$(e.phonetic)}</span>`),
      e.audioUrl && o.push(`<button class="word-popup-audio" data-audio-url="${$(e.audioUrl)}" title="Play pronunciation">▶ Play</button>`),
      o.push("</div>"),
      e.meanings.length > 0) && (o.push('<div class="word-popup-meanings">'),
      e.meanings.forEach((a) => { o.push(`<span class="word-popup-pos">${$(a.partOfSpeech)}</span>`); const i = a.definitions[0]; i && (o.push(`<div class="word-popup-definition">${$(i.definition)}</div>`), i.example && o.push(`<div class="word-popup-example">"${$(i.example)}"</div>`)); }),
      o.push("</div>"));
    return (n && o.push(`<div class="word-popup-context-translation">${$(n)}</div>`), o.push('<div class="word-popup-actions"><button class="word-popup-explain-btn" data-word="' + pt(t) + '">Explain</button><button class="word-popup-save-btn" data-word="' + pt(t) + '">Save to Vocab</button></div>'), o.join("\n"));
  }

  const dn = `
  :host {
    all: initial;
    display: block;
    position: absolute;
    bottom: calc(var(--sub-bottom, 24px) + var(--sub-lift, 0px));
    left: 50%;
    transform: translateX(-50%);
    width: max-content;
    max-width: min(64%, 680px);
    z-index: 2147483000;
    pointer-events: none;
    font-family: var(--sub-font-family, 'YouTube Noto', Roboto, 'Segoe UI', Arial, sans-serif);
    --sub-size: 18px;
    --sub-text-color: #ffffff;
    --sub-accent: #34d399;
    --sub-bg-color: rgba(8, 8, 8, var(--sub-bg-opacity, 0.76));
  }

  #langtube-subtitle-container {
    position: relative;
    background: var(--sub-bg-color, rgba(8, 8, 8, 0.76));
    border-radius: 12px;
    padding: 9px 18px 11px;
    text-align: center;
    backdrop-filter: blur(10px) saturate(1.3);
    -webkit-backdrop-filter: blur(10px) saturate(1.3);
    border: 1px solid rgba(255, 255, 255, 0.08);
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.06);
    transition: opacity 0.2s ease, transform 0.2s ease;
    opacity: 1;
    will-change: opacity, transform;
  }

  #langtube-subtitle-container::before {
    content: "";
    position: absolute;
    top: 0;
    left: 22%;
    right: 22%;
    height: 2px;
    border-radius: 0 0 2px 2px;
    background: linear-gradient(90deg, transparent, var(--sub-accent), transparent);
    opacity: 0.45;
    pointer-events: none;
  }

  #langtube-subtitle-container:empty { opacity: 0; }
  #langtube-subtitle-container.fade-out { opacity: 0; transform: translateY(-2px); }

  #langtube-subtitle-container.cue-in { animation: cueIn 0.3s cubic-bezier(0.2, 0.8, 0.2, 1); }

  @keyframes cueIn {
    from { opacity: 0; transform: translateY(8px) scale(0.985); }
    to   { opacity: 1; transform: translateY(0) scale(1); }
  }

  .subtitle-original {
    color: var(--sub-text-color, #ffffff);
    font-size: calc(var(--sub-size) * 0.95);
    line-height: 1.3;
    margin-bottom: 3px;
    font-weight: 500;
    opacity: 0.92;
    text-shadow: 0 2px 5px rgba(0, 0, 0, 0.9);
  }

  .subtitle-translated {
    color: var(--sub-accent);
    font-size: calc(var(--sub-size) * 1.08);
    line-height: 1.4;
    font-weight: 700;
    text-shadow: 0 2px 5px rgba(0, 0, 0, 0.9), 0 0 18px rgba(52, 211, 153, 0.16);
    direction: rtl;
    unicode-bidi: embed;
    animation: subFadeIn 0.26s cubic-bezier(0.2, 0.8, 0.2, 1);
  }

  @keyframes subFadeIn {
    from { opacity: 0; transform: translateY(-3px); }
    to   { opacity: 1; transform: translateY(0); }
  }

  .clickable-word {
    cursor: pointer;
    border-radius: 3px;
    padding: 0 1px;
    transition: background-color 0.12s, color 0.12s;
    color: inherit;
  }
  .clickable-word:hover {
    background-color: rgba(52, 211, 153, 0.25);
    color: #fff;
    text-decoration: underline;
    text-underline-offset: 3px;
    text-decoration-color: var(--sub-accent);
  }

  .loop-icon {
    cursor: pointer;
    opacity: 0.55;
    transition: opacity 0.15s, background 0.15s, color 0.15s;
    display: inline-block;
    margin-left: 10px;
    font-size: 12px;
    vertical-align: middle;
    user-select: none;
    color: #fff;
    font-weight: 500;
    padding: 1px 6px;
    border-radius: 5px;
    background: rgba(255, 255, 255, 0.08);
  }
  .loop-icon:hover { opacity: 1; background: rgba(52, 211, 153, 0.25); }
  .loop-icon.active { opacity: 1; color: var(--sub-accent); background: rgba(52, 211, 153, 0.2); }

  .loop-controls {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 8px;
    margin-top: 8px;
    padding: 5px 10px;
    background: rgba(0, 0, 0, 0.7);
    border-radius: 8px;
    backdrop-filter: blur(6px);
  }
  .loop-controls button {
    all: unset;
    cursor: pointer;
    color: #b0c4de;
    font-size: 12px;
    padding: 3px 10px;
    border-radius: 5px;
    transition: background-color 0.12s, color 0.12s;
    user-select: none;
    font-weight: 500;
  }
  .loop-controls button:hover { background: rgba(255, 255, 255, 0.15); color: #fff; }
  .loop-controls button.active-speed { color: var(--sub-accent); background: rgba(52, 211, 153, 0.18); }
  .loop-controls button.stop-btn { color: #ef5350; }
  .loop-controls button.stop-btn:hover { background: rgba(239, 83, 80, 0.2); }

  :host(.fullscreen) { --sub-lift: 20px; width: max-content; max-width: min(70%, 860px); }
  :host(.fullscreen) .subtitle-original { font-size: calc(var(--sub-size) * 1.22); }
  :host(.fullscreen) .subtitle-translated { font-size: calc(var(--sub-size) * 1.32); }

  /* Lift the subtitles above YouTube's control bar while controls are visible,
     so hovering the mouse never hides them behind the controls. */
  :host-context(#movie_player:not(.ytp-autohide)) {
    --sub-lift: 56px;
  }

  #langtube-word-popup {
    position: absolute;
    background: linear-gradient(150deg, rgba(30, 30, 55, 0.98) 0%, rgba(18, 18, 32, 0.98) 100%);
    border: 1px solid rgba(139, 92, 246, 0.25);
    border-radius: 14px;
    padding: 14px 16px;
    max-width: 300px;
    width: 300px;
    max-height: 240px;
    overflow-y: auto;
    z-index: 65;
    box-shadow: 0 12px 40px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.06);
    backdrop-filter: blur(14px);
    -webkit-backdrop-filter: blur(14px);
    font-family: 'YouTube Noto', Roboto, 'Segoe UI', Arial, sans-serif;
    text-align: left;
    pointer-events: auto;
    animation: popupIn 0.18s ease;
  }
  @keyframes popupIn {
    from { opacity: 0; transform: translateY(6px) scale(0.97); }
    to   { opacity: 1; transform: translateY(0) scale(1); }
  }
  #langtube-word-popup::-webkit-scrollbar { width: 6px; }
  #langtube-word-popup::-webkit-scrollbar-track { background: transparent; }
  #langtube-word-popup::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.15); border-radius: 3px; }

  .word-popup-header { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; flex-wrap: wrap; padding-bottom: 10px; border-bottom: 1px solid rgba(255,255,255,0.08); }
  .word-popup-word { color: #fff; font-size: 19px; font-weight: 700; }
  .word-popup-phonetic { color: #9ca3af; font-size: 13px; font-style: italic; }
  .word-popup-audio { background: rgba(52, 211, 153, 0.15); border: none; cursor: pointer; font-size: 13px; padding: 3px 9px; border-radius: 6px; color: var(--sub-accent); font-weight: 600; transition: background 0.12s; }
  .word-popup-audio:hover { background: rgba(52, 211, 153, 0.3); }
  .word-popup-meanings { margin-bottom: 6px; }
  .word-popup-pos { color: #a78bfa; font-size: 11px; font-style: italic; display: inline-block; margin-bottom: 5px; padding: 1px 7px; background: rgba(167, 139, 250, 0.12); border-radius: 4px; font-weight: 600; }
  .word-popup-definition { color: #e5e7eb; font-size: 13.5px; line-height: 1.5; margin-bottom: 6px; }
  .word-popup-example { color: #9ca3af; font-size: 12.5px; font-style: italic; line-height: 1.45; margin-bottom: 8px; }
  .word-popup-context-translation { color: #b0c4de; font-size: 12px; line-height: 1.45; margin-top: 10px; padding-top: 10px; border-top: 1px solid rgba(255,255,255,0.08); }
  .word-popup-error { color: #9ca3af; font-size: 13.5px; line-height: 1.45; }
  .word-popup-google-link { color: var(--sub-accent); text-decoration: underline; display: block; margin-top: 6px; }
  .word-popup-actions { display: flex; gap: 8px; margin-top: 12px; padding-top: 10px; border-top: 1px solid rgba(255,255,255,0.08); }
  .word-popup-explain-btn, .word-popup-save-btn { background: rgba(139, 92, 246, 0.15); border: 1px solid rgba(139, 92, 246, 0.25); border-radius: 7px; padding: 5px 12px; font-size: 11.5px; color: #c4b5fd; cursor: pointer; font-weight: 600; transition: background 0.15s, color 0.15s; }
  .word-popup-explain-btn:hover, .word-popup-save-btn:hover { background: rgba(139, 92, 246, 0.28); color: #fff; }
  .word-popup-explain-btn.loading { opacity: 0.6; pointer-events: none; }
  .word-popup-explanation { color: #c4b5fd; font-size: 12px; line-height: 1.5; margin-top: 10px; padding: 10px 12px; background: rgba(139, 92, 246, 0.1); border-left: 3px solid rgba(139, 92, 246, 0.5); border-radius: 6px; }

  .subtitle-mixed { color: var(--sub-text-color, #ffffff); font-size: var(--sub-size); line-height: 1.35; font-weight: 600; text-shadow: 0 2px 5px rgba(0,0,0,0.9); text-align: center; }
  .mixed-arabic { color: var(--sub-accent); direction: rtl; unicode-bidi: embed; font-weight: 700; }
  :host(.fullscreen) .subtitle-mixed { font-size: calc(var(--sub-size) * 1.22); }
`;

  let F = null, M = 0, _ = [], B = !1, w = null, v = null, D = null, k = null, X = "",
      E = null, z = null, G = null, q = null, I = nt.targetLanguage, y = Et(), H = null,
      Ge = "not_video_page", ttsEnabled = !1, ttsVoice = null, ttsRate = 1, subDelay = 0,
      _clearTimer = null;

  function x(e, t) {
    Ge = e;
    const n = t != null ? { status: e, progress: t } : e;
    chrome.storage.local.set({ subtitleStatus: n }).catch(() => {});
  }

  function re() {
    const e = document.querySelector("#movie_player");
    if (!e) return !1;
    (pn(), (v = document.createElement("div")), (v.id = "langtube-subtitle-host"), e.appendChild(v), (w = v.attachShadow({ mode: "closed" })));
    const t = document.createElement("style");
    (t.textContent = dn, w.appendChild(t));
    const n = document.createElement("div");
    return ((n.id = "langtube-subtitle-container"), w.appendChild(n), fn(), Mn(), Rn(),
      _syncSubtitleGeometry(), _observeSubtitleGeometry(),
      chrome.storage.local.get(["subtitleFontSize", "sentenceHighlight", "mixedSubtitle"], function (r) {
        if (r.subtitleFontSize && v) v.style.setProperty("--sub-size", r.subtitleFontSize + "px");
        if (r.sentenceHighlight === false && v) v.style.setProperty("--sentence-highlight-border", "none");
        else if (v) v.style.removeProperty("--sentence-highlight-border");
        mixedEnabled = r.mixedSubtitle === !0;
      }), !0);
  }

  // Size and center the subtitles on the visible video area, not the whole
  // player (which can include black letterbox bars).
  function _syncSubtitleGeometry() {
    if (!v) return;
    const player = document.querySelector("#movie_player");
    const video = document.querySelector("video");
    if (!player || !video) return;
    const pr = player.getBoundingClientRect();
    const vr = video.getBoundingClientRect();
    if (!pr.width || !vr.width) return;
    v.style.width = "max-content";
    v.style.maxWidth = `${Math.round(Math.min(680, Math.max(260, vr.width * 0.64)))}px`;
    v.style.left = `${vr.left - pr.left + vr.width / 2}px`;
  }

  function _observeSubtitleGeometry() {
    _geomObserver && _geomObserver.disconnect();
    if (!window.ResizeObserver) return;
    const targets = [document.querySelector("video"), document.querySelector("#movie_player")].filter(Boolean);
    if (!targets.length) return;
    _geomObserver = new ResizeObserver(() => _syncSubtitleGeometry());
    for (const el of targets) _geomObserver.observe(el);
  }
  window.addEventListener("resize", _syncSubtitleGeometry);
  // The <video> element may not exist yet when the host is first mounted, so
  // keep the overlay aligned with the real video area instead of the player box.
  setInterval(() => { if (v) _syncSubtitleGeometry(); }, 1000);

  function pn() { (_geomObserver && (_geomObserver.disconnect(), (_geomObserver = null)), D && (D.disconnect(), (D = null)), v?.parentElement && v.parentElement.removeChild(v), (w = null), (v = null)); }

  function fn() {
    v?.parentElement && ((D = new MutationObserver((e) => {
      for (const t of e)
        for (const n of t.removedNodes)
          if (n === v) { (console.warn("[AraSub] Shadow host removed, remounting..."), D?.disconnect(), (D = null), (w = null), (v = null), re() && k && J(k)); return; }
    })), D.observe(v.parentElement, { childList: !0 }));
  }

  function J(e, t) {
    if (!w) return;
    const n = w.querySelector("#langtube-subtitle-container");
    if (!n) return;
    if (_clearTimer) { (clearTimeout(_clearTimer), (_clearTimer = null)); }
    n.classList.remove("fade-out");
    const translation = (e.translatedText || "").trim();
    n.innerHTML = dt(e.text, translation);
    n.classList.remove("cue-in");
    void n.offsetWidth;
    n.classList.add("cue-in");
    k = e;
  }

  function qe() {
    if (!w) return;
    const e = w.querySelector("#langtube-subtitle-container");
    if (e && e.innerHTML.trim() && !e.classList.contains("fade-out")) {
      e.classList.add("fade-out");
      if (_clearTimer) clearTimeout(_clearTimer);
      _clearTimer = setTimeout(() => {
        _clearTimer = null;
        if (e.classList.contains("fade-out")) e.innerHTML = "";
      }, 200);
    }
    k = null;
    X = "";
    _lastCueKey = "";
    _lastTtsStart = null;
  }

  function He(e) { return `${e.start}:${e.duration}:${e.text}`; }

  function gn(e) {
    const t = Tt(_, e, 1);
    if (t.length === 0) return null;
    const n = t.map(He).join("|");
    if (t.length === 1) return { cue: t[0], key: n };
    const r = Math.min(...t.map((a) => a.start)), o = Math.max(...t.map((a) => a.start + a.duration));
    return { key: n, cue: { start: r, duration: Math.max(0.5, o - r), text: t.map((a) => a.text).join("\n"), translatedText: t.map((a) => a.translatedText ?? "").join("\n") } };
  }

  function de(force) {
    const t = document.querySelector("video");
    if (!t) return;
    const baseTime = _pt ?? t.currentTime;
    const lookupTime = baseTime - (subDelay / 1000);
    const n = gn(lookupTime);
    if (!n) { if (k) qe(); return; }
    const tr = (n.cue.translatedText || "").trim();
    const sig = n.key + "||" + tr;
    if (force || sig !== X) {
      if (n.key !== _lastCueKey) { Z(); _lastCueKey = n.key; }
      X = sig;
      J(n.cue, n.key);
    }
  }

  function pe() {
    Ve();
    const e = document.querySelector("video");
    if (!e) return;
    function t() {
      const n = document.querySelector("video");
      if (!n) { E = null; return; }
      const r = _pt || n.currentTime;
      if (It(y, r) && y.segment) { (n.currentTime = y.segment.start), (E = requestAnimationFrame(t)); return; }
      (de(), n.paused ? (E = null) : (E = requestAnimationFrame(t)));
    }
    (G && e.removeEventListener("play", G), q && e.removeEventListener("seeked", q),
      (G = () => { E === null && (E = requestAnimationFrame(t)); }),
      (q = () => { (k = null), (X = ""), (_lastCueKey = ""), (_lastTtsStart = null), E === null && (E = requestAnimationFrame(t)); }),
      e.addEventListener("play", G), e.addEventListener("seeked", q), e.paused || (E = requestAnimationFrame(t)));
  }

  function Ve() {
    E !== null && (cancelAnimationFrame(E), (E = null));
    const e = document.querySelector("video");
    (e && (G && e.removeEventListener("play", G), q && e.removeEventListener("seeked", q)), (G = null), (q = null));
  }

  function hn() {
    if (!v) return;
    !!document.fullscreenElement ? v.classList.add("fullscreen") : v.classList.remove("fullscreen");
    _syncSubtitleGeometry();
  }
  document.addEventListener("fullscreenchange", hn);

  // ═══════════════════════════════════════════════════════════════
  //  STREAMING TRANSLATION ENGINE v4.0
  // ═══════════════════════════════════════════════════════════════

  function scheduleTranslations(cues, targetLang, token) {
    _sessionCues = cues;
    _sessionTargetLang = targetLang;
    _sessionToken = token;

    _cuesByText = new Map();
    for (const c of cues) {
      const src = c.translationSourceText ?? c.text;
      if (!src) continue;
      if (!_cuesByText.has(src)) _cuesByText.set(src, []);
      _cuesByText.get(src).push(c);
    }

    _translationQueue = buildQueue(cues);
    _batchesInFlight = 0;
    _lastProgress = -1;
    _firstBatchDone = false;
    _stats = { done: 0, gaveUp: 0 };
    _consecutiveFailures = 0;

    console.log(`[AraSub] ▶ scheduleTranslations: ${cues.length} cues, ${_translationQueue.length} unique texts, lang=${targetLang}, token=${token}, M=${M}`);

    if (_translationQueue.length === 0) {
      console.log("[AraSub] ✓ All cues already translated — ready");
      x("ready");
      de(true);
      return;
    }

    x("translating", 0);
    startTranslationPoller();
    pumpTranslation();
  }

  function buildQueue(cues) {
    const map = new Map();
    for (const c of cues) {
      if (c.translatedText) continue;
      const src = c.translationSourceText ?? c.text;
      if (!src) continue;
      const ex = map.get(src);
      if (ex) {
        if (c.start < ex.start) ex.start = c.start;
      } else {
        map.set(src, {
          start: c.start,
          text: src,
          retries: 0,
          inFlight: false,
          translated: false,
          gaveUp: false,
          lastAttempt: 0,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.start - b.start);
  }

  function pumpTranslation() {
    if (_sessionToken !== M) { stopTranslationPoller(); return; }
    if (!_sessionCues) return;

    if (checkCompletion()) return;

    const video = document.querySelector("video");
    const now = video ? (video.currentTime - subDelay / 1000) : 0;

    // Translate everything in the background, nearest to the playhead first.
    // The current sentence is always dispatched before far-away ones.
    while (_batchesInFlight < TRANSLATE_CONCURRENCY) {
      const eligible = [];

      for (const item of _translationQueue) {
        if (item.translated || item.inFlight) continue;

        if (item.retries > 0) {
          const waitTime = RETRY_DELAY * Math.pow(2, item.retries - 1);
          if (Date.now() < item.lastAttempt + waitTime) continue;
        }

        eligible.push(item);
      }

      if (eligible.length === 0) break;

      eligible.sort((a, b) => Math.abs(a.start - now) - Math.abs(b.start - now));
      const batch = eligible.slice(0, TRANSLATE_BATCH_SIZE);
      for (const item of batch) item.inFlight = true;

      _batchesInFlight++;
      const token = _sessionToken;

      translateBatch(batch).then(() => {
        _batchesInFlight--;
        updateProgress();
        if (token === M) pumpTranslation();
      }).catch(() => {
        _batchesInFlight--;
        if (token === M) pumpTranslation();
      });
    }
  }

  async function translateBatch(batch) {
    const lang = _sessionTargetLang;
    const token = _sessionToken;
    const texts = batch.map((item) => String(item.text ?? "").replace(/\n/g, " ").trim());

    try {
      const resp = await chrome.runtime.sendMessage({
        type: "TRANSLATE_BATCH",
        payload: { texts, targetLang: lang }
      });

      if (token !== M) return;

      const translations = Array.isArray(resp?.data?.translations) ? resp.data.translations : [];

      batch.forEach((item, idx) => {
        item.inFlight = false;
        const translated = String(translations[idx] ?? "").trim();
        if (resp?.success && translated) {
          item.translated = true;
          _stats.done++;
          _consecutiveFailures = 0;
          Ke(item.text, translated);
        } else {
          item.retries++;
          item.lastAttempt = Date.now();
          _consecutiveFailures++;
          if (item.retries >= MAX_RETRIES) {
            item.translated = true;
            item.gaveUp = true;
            _stats.gaveUp++;
          }
        }
      });

      if (_stats.done > 0) de();
    } catch {
      if (token !== M) return;
      batch.forEach((item) => {
        item.inFlight = false;
        item.retries++;
        item.lastAttempt = Date.now();
        _consecutiveFailures++;
        if (item.retries >= MAX_RETRIES) {
          item.translated = true;
          item.gaveUp = true;
          _stats.gaveUp++;
        }
      });
    }
  }

  function checkCompletion() {
    if (!_sessionCues) return false;

    if (_consecutiveFailures > CONSECUTIVE_FAILURE_LIMIT && _stats.done === 0) {
      console.error(`[AraSub] ✗✗ ${_consecutiveFailures} consecutive failures, 0 success — engine is down. Stopping.`);
      if (!_firstBatchDone) { _firstBatchDone = true; x("ready"); }
      stopTranslationPoller();
      return true;
    }

    if (_batchesInFlight > 0) return false;

    const allResolved = _translationQueue.every(item => item.translated);
    if (!allResolved) return false;

    console.log(`[AraSub] ✓✓ ALL DONE: ${_stats.done} translated, ${_stats.gaveUp} gave up (of ${_translationQueue.length})`);
    if (!_firstBatchDone) { _firstBatchDone = true; x("ready"); }
    stopTranslationPoller();
    return true;
  }

  function updateProgress() {
    if (!_sessionCues) return;

    if (!_firstBatchDone && _stats.done >= 3) {
      _firstBatchDone = true;
      x("ready");
      return;
    }
    if (_firstBatchDone) return;

    const total = _translationQueue.length;
    if (total === 0) return;
    const resolved = _stats.done + _stats.gaveUp;
    const p = Math.round((resolved / total) * 100);
    if (p !== _lastProgress) {
      _lastProgress = p;
      x("translating", p);
    }
  }

  function startTranslationPoller() {
    stopTranslationPoller();
    _translationPoller = setInterval(() => {
      if (_sessionToken !== M) { stopTranslationPoller(); return; }
      pumpTranslation();
    }, POLL_INTERVAL);
  }

  function stopTranslationPoller() {
    if (_translationPoller) { clearInterval(_translationPoller); _translationPoller = null; }
  }

  function Ke(text, translated) {
    const cues = _cuesByText.get(text);
    if (!cues) return;
    for (const c of cues) c.translatedText = _n(c, translated);
  }

  function _n(e, t) {
    const n = t.trim();
    if (!n || e.translationStartRatio === void 0 || e.translationEndRatio === void 0 || (e.translationStartRatio <= 0 && e.translationEndRatio >= 1)) return n;
    if (/\s/.test(n)) {
      const a = n.split(/\s+/).filter(Boolean), i = Math.floor(a.length * e.translationStartRatio), c = Math.max(i + 1, Math.ceil(a.length * e.translationEndRatio));
      return a.slice(i, c).join(" ");
    }
    const r = Math.floor(n.length * e.translationStartRatio), o = Math.max(r + 1, Math.ceil(n.length * e.translationEndRatio));
    return n.slice(r, o).trim();
  }

  // Split a caption into sentence-sized pieces so the overlay shows one
  // sentence at a time instead of a wall of text.
  const _sentenceRe = /[^.!?؟…۔]+(?:[.!?؟…۔]+["'”’)\]]*|$)/g;

  function _splitLongSegment(seg, maxWords) {
    const words = seg.trim().split(/\s+/).filter(Boolean);
    if (words.length <= maxWords) return [seg.trim()];
    const parts = [];
    let rest = words;
    while (rest.length > maxWords) {
      let cut = -1;
      for (let i = Math.min(maxWords, rest.length - 1); i >= 2; i--) {
        if (/[,;،؛:]$/.test(rest[i - 1])) { cut = i; break; }
      }
      if (cut === -1) cut = maxWords;
      parts.push(rest.slice(0, cut).join(" "));
      rest = rest.slice(cut);
    }
    if (rest.length) parts.push(rest.join(" "));
    return parts;
  }

  function _splitCueText(text) {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    if (!clean) return [];
    const raw = clean.match(_sentenceRe) || [clean];
    const out = [];
    for (const seg of raw) {
      const s = seg.trim();
      if (!s) continue;
      out.push(..._splitLongSegment(s, 12));
    }
    return out.length ? out : [clean];
  }

  function _toSentenceCues(cues) {
    const out = [];
    for (const cue of cues) {
      const parts = _splitCueText(cue.text);
      if (parts.length <= 1) { out.push(cue); continue; }
      const total = parts.reduce((sum, part) => sum + part.length, 0) || 1;
      const span = cue.duration > 0 ? cue.duration : 2.5;
      // Each sentence is translated on its own, so drop the parent-cue
      // translation metadata (which would otherwise duplicate the text).
      const base = { ...cue };
      delete base.translatedText;
      delete base.translationSourceText;
      delete base.translationGroupId;
      delete base.translationStartRatio;
      delete base.translationEndRatio;
      let start = cue.start;
      for (const part of parts) {
        const duration = Math.max(0.35, span * (part.length / total));
        out.push({ ...base, start, duration, text: part, _sentenceSplit: true });
        start += duration;
      }
    }
    return Ie(out);
  }

  async function vn(e, t) {
    if (t.videoId && P(location.href) !== t.videoId) return;
    const payloadKey = `xml|${t.videoId || ""}|${t.languageCode || ""}|${e.length}|${e.slice(0, 80)}`;
    if (payloadKey === _lastPayloadKey) return;
    _lastPayloadKey = payloadKey;
    B = !0;
    console.log(`[AraSub] Received pre-fetched XML (${e.length} bytes) for ${t.languageCode}`);
    const n = ++M;
    try {
      if (((_ = _toSentenceCues(ke(e))), _.length === 0)) { x("no_subtitle"); return; }
      if (_cuesLookArabic(_)) { _ = []; x("arabic_source"); qe(); return; }
      if (n !== M) return;
      if (!w && !(await _ensureHost())) { console.warn("[AraSub] Failed to mount Shadow DOM"); return; }
      pe();
      if (I !== "ar") {
        I = "ar";
        window.postMessage({ type: sl, lang: I }, "*");
      }
      scheduleTranslations(_, I, n);
    } catch (r) { (console.warn("[AraSub] handleSubtitleXML failed:", r), x("no_subtitle")); }
  }

  async function Sn(e, t) {
    if (t.videoId && P(location.href) !== t.videoId) return;
    const payloadKey = `j3|${t.videoId || ""}|${t.languageCode || ""}|${e.length}|${e.slice(0, 80)}`;
    if (payloadKey === _lastPayloadKey) return;
    _lastPayloadKey = payloadKey;
    B = !0;
    console.log(`[AraSub] Received pre-fetched json3 (${e.length} bytes) for ${t.languageCode}`);
    const n = ++M;
    try {
      if (((_ = _toSentenceCues(rt(e))), _.length === 0)) { x("no_subtitle"); return; }
      if (_cuesLookArabic(_)) { _ = []; x("arabic_source"); qe(); return; }
      if (n !== M) return;
      if (!w && !(await _ensureHost())) { console.warn("[AraSub] Failed to mount Shadow DOM"); return; }
      pe();
      if (I !== "ar") {
        I = "ar";
        window.postMessage({ type: sl, lang: I }, "*");
      }
      if (t.translatedJson3) {
        const r = st(_, t.translatedJson3);
        console.log(`[AraSub] YouTube tlang: matched ${r}/${_.length} cues`);
      }
      scheduleTranslations(_, I, n);
    } catch (r) { (console.warn("[AraSub] handleSubtitleJson3 failed:", r), x("no_subtitle")); }
  }

  function _retryCaptions() {
    _lastPayloadKey = "";
    try { window.postMessage({ type: _msgRetry }, "*"); } catch {}
  }

  // Caption data can arrive before YouTube creates #movie_player. Wait for it
  // instead of dropping the subtitles.
  async function _ensureHost() {
    for (let i = 0; i < 40; i++) {
      if (re()) return true;
      await new Promise((r) => setTimeout(r, 250));
    }
    return false;
  }

  async function kn(e) {
    B = !0;
    const t = lt(e);
    if (!t) { (x("no_subtitle"), console.log("[AraSub] No English subtitle track found")); return; }
    console.log(`[AraSub] Selected track: ${t.name.simpleText} (${t.languageCode})`);
    const n = ++M;
    try {
      const r = await fetch(t.baseUrl);
      if (!r.ok) {
        console.warn(`[AraSub] Subtitle fetch failed: HTTP ${r.status}; using transcript panel`);
        x("captions_blocked");
        _retryCaptions();
        return;
      }
      const o = await r.text();
      if (n !== M) return;
      if (((_ = _toSentenceCues(ke(o))), _.length === 0)) {
        x("captions_blocked");
        _retryCaptions();
        return;
      }
      if (_looksArabic(t.languageCode) || _cuesLookArabic(_)) {
        _ = [];
        x("arabic_source");
        qe();
        return;
      }
      if (!w && !(await _ensureHost())) { console.warn("[AraSub] Failed to mount Shadow DOM"); return; }
      pe();
      if (I !== "ar") {
        I = "ar";
        window.postMessage({ type: sl, lang: I }, "*");
      }
      // Try YouTube's own Arabic captions before per-sentence translation.
      try {
        const u = new URL(t.baseUrl, location.href);
        u.searchParams.set("tlang", "ar");
        u.searchParams.set("fmt", "srv3");
        const tr = await fetch(u.toString());
        if (tr.ok) {
          const trText = await tr.text();
          if (n === M && trText) {
            const matched = stXml(_, trText);
            console.log(`[AraSub] YouTube tlang: matched ${matched}/${_.length} cues`);
          }
        }
      } catch {}
      scheduleTranslations(_, I, n);
    } catch (r) {
      console.warn("[AraSub] Caption track processing failed:", r);
      x("captions_blocked");
      _retryCaptions();
    }
  }

  function En() {
    const e = P(location.href);
    if (!ie(location.href)) { (F = null, Ye(), x("not_video_page")); return; }
    if (e !== F) {
      console.log(`[AraSub] Video change detected: ${e}`);
      F = e;
      Ye();
      B = !1;
      me();
    }
  }

  function Ye() {
    M++;
    stopTranslationPoller();
    _sessionCues = null;
    _sessionTargetLang = null;
    _sessionToken = 0;
    _cuesByText = new Map();
    _translationQueue = [];
    _batchesInFlight = 0;
    _lastProgress = -1;
    _firstBatchDone = false;
    _lastCueKey = "";
    _lastPayloadKey = "";
    _lastTtsStart = null;
    _stats = { done: 0, gaveUp: 0 };
    _consecutiveFailures = 0;
    _pt = null;
    be();
    Ve();
    z && (clearTimeout(z), (z = null));
    qe();
    _ = [];
    k = null;
    X = "";
  }

  const ge = kt(En, 300);
  (document.addEventListener("yt-navigate-finish", () => { ge(); }),
    window.addEventListener("popstate", () => { ge(); }));

  let he = null;
  (setInterval(() => { const e = P(location.href); e !== he && ((he = e), ge()); }, 500),
    window.addEventListener("message", (e) => {
      if (e.source !== window) return;
      const t = e.data;
      if (t)
        if (t.type === Ze) { const n = t.payload; vn(n.xml, n.track).catch((r) => { console.warn("[AraSub] handleSubtitleXML error:", r); }); }
        else if (t.type === et) { const n = t.payload; Sn(n.json3, { ...n.track, translatedJson3: n.translatedJson3, translatedTrack: n.translatedTrack }).catch((r) => { console.warn("[AraSub] handleSubtitleJson3 error:", r); }); }
        else if (t.type === "__ARA_TIMING__") { _pt = t.t; _ps = t.ps; }
        else if (t.type === _msgStatus) {
          if (t.status === "arabic_source") { B = !0; z && (clearTimeout(z), (z = null)); Ye(); }
          t.status && x(t.status);
        }
        else if (t.type === Qe) { kn(t.payload).catch((n) => { console.warn("[AraSub] handleCaptionTracks error:", n); }); }
      if (t && (t.type === Ze || t.type === et || t.type === _msgStatus || t.type === Qe)) {
        window.postMessage({ type: _msgAck, videoId: P(location.href) }, "*");
      }
    }));

  function me() {
    const e = P(location.href);
    (setTimeout(() => { !B && P(location.href) === e && (console.log("[AraSub] Fallback: requesting initial player data"), window.postMessage({ type: tt }, "*")); }, Se),
      z && clearTimeout(z),
      (z = setTimeout(() => { (!B && P(location.href) === e && (console.warn("[AraSub] Fallback: no caption data received"), x("no_subtitle")), (z = null)); }, Se + 4e4)));
  }

  function Cn(e) {
    return `<div class="loop-controls">${[0.75, 1, 1.25].map((r) => `<button class="loop-speed-btn ${r === e ? "active-speed" : ""}" data-speed="${r}">${r}x</button>`).join("")}<button class="stop-btn loop-stop-btn">Stop</button></div>`;
  }

  function be() {
    if (y.looping) {
      const e = document.querySelector("video");
      (e && (e.playbackRate = 1), (y = Lt()), k && J(k));
    }
  }

  function Ln(e) {
    const t = document.querySelector("video");
    t && ((y = Ct(y, e)), (t.currentTime = e.start), t.paused && t.play().catch(() => {}), J(e));
  }

  function In(e) {
    const t = document.querySelector("video");
    !t || !y.looping || ((y = { ...y, speed: e }), (t.playbackRate = e), k && J(k));
  }

  function Rn() {
    w && w.addEventListener("click", (e) => {
      const t = e.target;
      if (t.classList.contains("loop-icon")) {
        e.stopPropagation();
        const n = t.dataset.loopStart, r = t.dataset.loopDuration;
        if (!n || !r) return;
        const o = parseFloat(n), a = parseFloat(r), i = _.find((c) => c.start === o && c.duration === a);
        if (!i) return;
        y.looping && y.segment !== null && y.segment.start === i.start && y.segment.duration === i.duration ? be() : Ln(i);
        return;
      }
      if (t.classList.contains("loop-speed-btn")) { e.stopPropagation(); const n = t.dataset.speed; n && In(parseFloat(n)); return; }
      if (t.classList.contains("loop-stop-btn")) { (e.stopPropagation(), be()); return; }
    });
  }

  function Z() {
    H && (H.remove(), console.log("[AraSub] Word popup dismissed"));
    H = null;
  }

  async function Oe(word) {
    const btn = H && H.querySelector(".word-popup-explain-btn");
    if (!btn) return;
    btn.classList.add("loading");
    btn.textContent = "Explaining...";
    try {
      const resp = await chrome.runtime.sendMessage({ type: "EXPLAIN_WORD", payload: { word } });
      let explanation = resp.success ? resp.data.explanation : "Could not generate explanation.";
      const existing = H && H.querySelector(".word-popup-explanation");
      if (existing) existing.remove();
      const div = document.createElement("div");
      div.className = "word-popup-explanation";
      div.textContent = explanation;
      H && H.appendChild(div);
    } catch {}
    if (btn) {
      btn.classList.remove("loading");
      btn.textContent = "Explain";
    }
  }

  async function Ye2(word) {
    try {
      await chrome.runtime.sendMessage({ type: "SAVE_WORD", payload: { word } });
      const btn = H && H.querySelector(".word-popup-save-btn");
      if (btn) { btn.textContent = "Saved!"; btn.style.opacity = "0.6"; btn.disabled = true; }
    } catch {}
  }

  async function An(e) {
    if (!w) return;
    const t = e.dataset.word;
    if (!t) return;
    const n = t.toLowerCase().replace(/^[^a-z]+/, "").replace(/[^a-z']+$/, "");
    if (!n) return;
    const r = document.querySelector("video");
    (r && r.pause(), Z());
    let o;
    try {
      const g = await chrome.runtime.sendMessage({ type: "LOOKUP_WORD", payload: { word: n } });
      g.success && g.data ? (o = g.data) : (o = { error: g.success ? "not found" : g.error || "not found" });
    } catch { o = { error: "not found" }; }
    if (!w || !w.querySelector("#langtube-subtitle-container")) return;
    const i = e.getBoundingClientRect(), c = v?.getBoundingClientRect();
    if (!c) return;
    const f = Bt(i, c);
    const p = document.createElement("div");
    ((p.id = "langtube-word-popup"), (p.innerHTML = Dt(o, n, k?.translatedText)), (p.style.bottom = `${f.bottom}px`), (p.style.left = `${f.left}px`));
    const l = document.querySelector("video");
    if (l) { const g = () => { (Z(), l.removeEventListener("play", g)); }; l.addEventListener("play", g); }
    (w.appendChild(p), (H = p), console.log("[AraSub] Word popup shown for:", n));
    const h = p.querySelector(".word-popup-audio");
    h && h.addEventListener("click", (g) => { g.stopPropagation(); const b = h.dataset.audioUrl; b && new Audio(b).play().catch(() => {}); });
    const xb = p.querySelector(".word-popup-explain-btn");
    xb && xb.addEventListener("click", (g) => { g.stopPropagation(); Oe(n); });
    const sb = p.querySelector(".word-popup-save-btn");
    sb && sb.addEventListener("click", (g) => { g.stopPropagation(); Ye2(n); });
  }

  function Mn() {
    w && (w.addEventListener("click", (e) => {
      const t = e.target;
      if (t.classList.contains("clickable-word")) { (e.stopPropagation(), An(t).catch((n) => { console.warn("[AraSub] Word lookup failed:", n); })); return; }
      H && !H.contains(t) && Z();
    }),
      document.addEventListener("keydown", (e) => { e.key === "Escape" && H && Z(); }));
  }

  // ─── Initial settings load ───────────────────────────────────
  chrome.storage.local.get(["ttsEnabled","ttsVoice","ttsRate","subDelay","fontFamily","textColor","bgColor","bgOpacity","subPosition"], function(st) {
    ttsEnabled = !!st.ttsEnabled;
    ttsVoice = st.ttsVoice || null;
    ttsRate = (st.ttsRate || 10) / 10;
    if (st.subDelay != null) subDelay = parseFloat(st.subDelay) || 0;
    if (v) {
      const root = w?.host;
      if (st.fontFamily && root) root.style.setProperty("--sub-font-family", st.fontFamily);
      if (st.textColor && root) root.style.setProperty("--sub-text-color", st.textColor);
      if (st.bgColor && root) root.style.setProperty("--sub-bg-color", st.bgColor);
      if (st.bgOpacity != null && root) root.style.setProperty("--sub-bg-opacity", (st.bgOpacity / 100).toString());
      if (st.subPosition != null) v.style.setProperty("--sub-bottom", st.subPosition + "px");
    }
  });

  // ─── Bootstrap ────────────────────────────────────────────────
  ((function () {
    ie(location.href) ? ((F = P(location.href)), (he = F), me()) : x("not_video_page");
  })(),
    document.addEventListener("DOMContentLoaded", () => { ie(location.href) && !B && me(); }, { once: !0 }),
    chrome.storage.onChanged.addListener(function (e, t) {
      if (t === "local") {
        if (e.mixedSubtitle) {
          mixedEnabled = e.mixedSubtitle.newValue === !0;
          console.log("[AraSub] mixed toggled:", mixedEnabled);
        }
        if (e.sentenceHighlight && v) {
          if (e.sentenceHighlight.newValue === !1) v.style.setProperty("--sentence-highlight-border", "none");
          else v.style.removeProperty("--sentence-highlight-border");
        }
        if (w) de();
      }
    }),
    chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
      if (msg.type === "STYLE_CHANGED") {
        chrome.storage.local.get(["subtitleFontSize","fontFamily","textColor","bgColor","bgOpacity","subPosition","subDelay","ttsEnabled","ttsVoice","ttsRate"], function(st) {
          if (!v) return;
          const root = w.host;
          if (st.subtitleFontSize) root.style.setProperty("--sub-size", st.subtitleFontSize + "px");
          if (st.textColor) root.style.setProperty("--sub-text-color", st.textColor);
          if (st.bgColor) root.style.setProperty("--sub-bg-color", st.bgColor);
          if (st.bgOpacity != null) root.style.setProperty("--sub-bg-opacity", (st.bgOpacity / 100).toString());
          if (st.subDelay != null) { subDelay = parseFloat(st.subDelay) || 0; de(true); }
          if (st.subPosition != null) v.style.setProperty("--sub-bottom", st.subPosition + "px");
          if (st.fontFamily) root.style.setProperty("--sub-font-family", st.fontFamily);
          if (st.ttsEnabled) { ttsEnabled = true; ttsVoice = st.ttsVoice || null; ttsRate = (st.ttsRate || 10) / 10; }
          else { ttsEnabled = false; speechSynthesis.cancel(); }
        });
        sendResponse({ success: true }); return true;
      }
      if (msg.type === "GET_SUBTITLES") {
        const cues = _.map(function (cue) {
          return {
            start: cue.start,
            duration: cue.duration,
            text: cue.text,
            translatedText: cue.translatedText || ""
          };
        });
        sendResponse({ success: !0, data: cues, videoId: F });
        return !0;
      }
      if (msg.type === "RETRY_CAPTIONS") {
        console.log("[AraSub] Manual caption retry requested");
        x("captions_blocked");
        _retryCaptions();
        sendResponse({ success: !0 });
        return !0;
      }
      if (msg.type === "LANG_CHANGED") {
        I = msg.lang;
        window.postMessage({ type: sl, lang: I }, "*");
        console.log("[AraSub] Language changed to:", I);
        sendResponse({ success: !0 });
      }
    }),
    console.log("[AraSub] Content script loaded — streaming translation v4.0 (retry+backoff+logs)"));
})();