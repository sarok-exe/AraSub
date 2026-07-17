(function () {
  "use strict";

  // --- Structured Error System ---
  function ERR(code, message, context, data) {
    const err = {
      type: "ARA_ERROR",
      code: code,
      message: message,
      context: context || "content.unknown",
      timestamp: Date.now(),
      data: data || null
    };
    console.warn(`[${err.context}] ${err.code}: ${err.message}`, data || "");
    return err;
  }

  try {
    const e = document.createElement("script");
    e.src = chrome.runtime.getURL("src/content/content-main.js");
    e.onload = function() { e.remove(); };
    (document.head || document.documentElement || document).appendChild(e);
  } catch (e) {
    ERR("INJECT_FAILED", e.message, "content.init");
  }

  const ee = "__ARA_",
    Qe = `${ee}CAPTION_TRACKS__`,
    Ze = `${ee}SUBTITLE_XML__`,
    et = `${ee}SUBTITLE_JSON3__`,
    tt = `${ee}REQUEST_INITIAL_PLAYER__`,
    sl = `${ee}SET_LANG__`,
    TR = `${ee}REQUEST_TRANSCRIPT__`,
    TS = `${ee}TRANSCRIPT_RESULT__`,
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

  let _pt = null, _ps = null, mixedEnabled = !1, _enabled = !0, _sourceLang = "en";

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

  function at(e) { return Ie(Ee(e)); }

  function st(e, t) {
    const n = at(t);
    if (n.length === 0) return 0;
    let r = 0;
    for (const o of e) {
      const a = yt(o, n);
      a && ((o.translatedText = a), r++);
    }
    return r;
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
    const t = (l) => {
        const h = l.languageCode ? l.languageCode.toLowerCase() : "";
        return h.length > 0;
      },
      n = (l) => l.kind !== "asr" && !l.vssId?.startsWith("a."),
      r = (l) => t(l) && n(l);
    let a = e.find(r);
    if (a) return a;
    const i = e.find((l) => t(l) && l.kind === "asr");
    if (i) return i;
    return e.find((l) => t(l)) || null;
  }

  function ut(e) { return e.trim() ? e.split(/\s+/).filter((t) => t.length > 0) : []; }

  function dt(e, t, cue) {
    if (!mixedEnabled || !t || !t.trim() || !/[\u0600-\u06FF]/.test(t)) {
      const r = e.split(/\n+/).map((a) => ut(a).map((i) => { const c = i.toLowerCase().replace(/[^a-z'-]/g, ""); return `<span class="clickable-word aw-word" data-word="${pt(c)}">${Ce(i)}</span>`; }).join(" ")).join("<br>");
      const o = Ce(t).replace(/\n/g, "<br>");
      return `<div class="subtitle-original">${r}</div><div class="subtitle-translated">${o}</div>`;
    }
    const en = ut(e).filter(Boolean), ar = ut(t).filter(Boolean);
    if (ar.length === 0) {
      const r = en.map((i) => { const c = i.toLowerCase().replace(/[^a-z'-]/g, ""); return `<span class="clickable-word aw-word" data-word="${pt(c)}">${Ce(i)}</span>`; }).join(" ");
      return `<div class="subtitle-original">${r}</div>`;
    }
    const parts = [];
    while (en.length || ar.length) {
      if (en.length && (!ar.length || Math.random() < 0.5)) {
        const w = en.shift();
        const c = w.toLowerCase().replace(/[^a-z'-]/g, "");
        parts.push(`<span class="clickable-word aw-word" data-word="${pt(c)}">${Ce(w)}</span>`);
      } else if (ar.length) {
        parts.push(`<span class="mixed-arabic">${Ce(ar.shift())}</span>`);
      }
    }
    return `<div class="subtitle-mixed">${parts.join(" ")}</div>`;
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

  function Ne() {
    try { return chrome.runtime?.getManifest?.().version ?? null; } catch { return null; }
  }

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
      e.audioUrl && o.push(`<button class="word-popup-audio" data-audio-url="${$(e.audioUrl)}" title="Play pronunciation">Play</button>`),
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
    bottom: 24px;
    left: 50%;
    transform: translateX(-50%);
    max-width: 88%;
    z-index: 61;
    pointer-events: auto;
    font-family: var(--sub-font-family, 'YouTube Noto', Roboto, Arial, sans-serif);
    --sub-size: 18px;
    --sub-text-color: #ffffff;
    --sub-bg-color: rgba(8, 8, 8, var(--sub-bg-opacity, 0.76));
  }

  #langtube-subtitle-container {
    background: var(--sub-bg-color, rgba(8, 8, 8, 0.76));
    border: var(--sub-border, none);
    border-radius: var(--sub-border-radius, 8px);
    padding: 8px 18px 10px;
    text-align: center;
    border-left: var(--sentence-highlight-border, 3px solid #4CAF50);
    padding-left: 16px;
    transition: border-left 0.15s ease, border 0.15s ease, box-shadow 0.15s ease;
    box-shadow: var(--sub-box-shadow, 0 2px 8px rgba(0, 0, 0, 0.35));
  }

  @keyframes anm-fade-in { from { opacity: 0; } to { opacity: 1; } }
  @keyframes anm-fade-out { from { opacity: 1; } to { opacity: 0; } }
  @keyframes anm-slide-up-in { from { transform: translateY(16px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
  @keyframes anm-slide-up-out { from { transform: translateY(0); opacity: 1; } to { transform: translateY(-16px); opacity: 0; } }
  @keyframes anm-slide-down-in { from { transform: translateY(-16px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
  @keyframes anm-slide-down-out { from { transform: translateY(0); opacity: 1; } to { transform: translateY(16px); opacity: 0; } }
  @keyframes anm-scale-in { from { transform: scale(0.7); opacity: 0; } to { transform: scale(1); opacity: 1; } }
  @keyframes anm-scale-out { from { transform: scale(1); opacity: 1; } to { transform: scale(0.7); opacity: 0; } }

  #langtube-subtitle-container.anm { animation-fill-mode: forwards; animation-duration: var(--anm-duration, 0.15s); }
  #langtube-subtitle-container.anm-fade.anm-leave { animation-name: anm-fade-out; }
  #langtube-subtitle-container.anm-fade.anm-enter { animation-name: anm-fade-in; }
  #langtube-subtitle-container.anm-slide-up.anm-leave { animation-name: anm-slide-up-out; }
  #langtube-subtitle-container.anm-slide-up.anm-enter { animation-name: anm-slide-up-in; }
  #langtube-subtitle-container.anm-slide-down.anm-leave { animation-name: anm-slide-down-out; }
  #langtube-subtitle-container.anm-slide-down.anm-enter { animation-name: anm-slide-down-in; }
  #langtube-subtitle-container.anm-scale.anm-leave { animation-name: anm-scale-out; }
  #langtube-subtitle-container.anm-scale.anm-enter { animation-name: anm-scale-in; }

  .subtitle-original {
    color: var(--sub-text-color, #ffffff);
    font-size: var(--sub-size);
    line-height: 1.22;
    margin-bottom: 3px;
    font-weight: 600;
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.85);
  }

  .subtitle-translated {
    color: #4CAF50;
    font-size: calc(var(--sub-size) * 1.17);
    line-height: 1.2;
    font-weight: 700;
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.85);
    direction: rtl;
    unicode-bidi: embed;
  }

  .aw-sentence-current { border-left: 3px solid #4CAF50; }

  .clickable-word {
    cursor: pointer;
    border-radius: 2px;
    transition: background-color 0.1s;
  }

  .clickable-word:hover {
    background-color: rgba(255, 255, 255, 0.2);
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  .loop-icon {
    cursor: pointer;
    opacity: 0.6;
    transition: opacity 0.15s;
    display: inline-block;
    margin-left: 8px;
    font-size: 14px;
    vertical-align: middle;
    user-select: none;
  }

  .loop-icon:hover { opacity: 1; }
  .loop-icon.active { opacity: 1; color: #4FC3F7; }

  .loop-controls {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 6px;
    margin-top: 6px;
    padding: 4px 8px;
    background: rgba(0, 0, 0, 0.85);
    border-radius: 6px;
  }

  .loop-controls button {
    all: unset;
    cursor: pointer;
    color: #B0C4DE;
    font-size: 12px;
    padding: 2px 8px;
    border-radius: 4px;
    transition: background-color 0.1s, color 0.1s;
    user-select: none;
  }

  .loop-controls button:hover { background: rgba(255, 255, 255, 0.15); }
  .loop-controls button.active-speed { color: #4FC3F7; background: rgba(79, 195, 247, 0.15); }
  .loop-controls button.stop-btn { color: #EF5350; }
  .loop-controls button.stop-btn:hover { background: rgba(239, 83, 80, 0.15); }

  :host(.fullscreen) { bottom: 34px; max-width: 90%; }
  :host(.fullscreen) .subtitle-original { font-size: calc(var(--sub-size) * 1.25); }
  :host(.fullscreen) .subtitle-translated { font-size: calc(var(--sub-size) * 1.42); }

  #langtube-word-popup {
    position: absolute;
    background: #1a1a2e;
    border-radius: 8px;
    padding: 12px;
    max-width: 280px;
    width: 280px;
    max-height: 200px;
    overflow-y: auto;
    z-index: 65;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
    font-family: 'YouTube Noto', Roboto, Arial, sans-serif;
    text-align: left;
    pointer-events: auto;
  }

  .word-popup-header { display: flex; align-items: center; gap: 6px; margin-bottom: 8px; flex-wrap: wrap; }
  .word-popup-word { color: #ffffff; font-size: 18px; font-weight: bold; }
  .word-popup-phonetic { color: #888888; font-size: 14px; }
  .word-popup-audio { background: none; border: none; cursor: pointer; font-size: 16px; padding: 2px 4px; border-radius: 4px; color: #ffffff; }
  .word-popup-audio:hover { background: rgba(255, 255, 255, 0.15); }
  .word-popup-meanings { margin-bottom: 8px; }
  .word-popup-pos { color: #4CAF50; font-size: 12px; font-style: italic; display: block; margin-bottom: 4px; }
  .word-popup-definition { color: #ffffff; font-size: 14px; line-height: 1.4; margin-bottom: 4px; }
  .word-popup-example { color: #aaaaaa; font-size: 13px; font-style: italic; line-height: 1.3; }
  .word-popup-context-translation { color: #B0C4DE; font-size: 12px; line-height: 1.3; margin-top: 8px; padding-top: 8px; border-top: 1px solid rgba(255, 255, 255, 0.1); }
  .word-popup-error { color: #aaaaaa; font-size: 14px; line-height: 1.4; }
  .word-popup-google-link { color: #4CAF50; text-decoration: underline; display: block; margin-top: 4px; }
  .word-popup-actions { display: flex; gap: 6px; margin-top: 8px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.1); }
  .word-popup-explain-btn, .word-popup-save-btn { background: #2a2a4a; border: none; border-radius: 4px; padding: 4px 10px; font-size: 11px; color: #B0C4DE; cursor: pointer; transition: background 0.15s; }
  .word-popup-explain-btn:hover, .word-popup-save-btn:hover { background: #3a3a6a; color: #fff; }
  .word-popup-explain-btn.loading { opacity: 0.6; pointer-events: none; }
  .word-popup-explanation { color: #B0C4DE; font-size: 12px; line-height: 1.4; margin-top: 8px; padding: 8px; background: rgba(0,0,0,0.3); border-radius: 4px; }

  .subtitle-mixed { color: #ffffff; font-size: var(--sub-size); line-height: 1.22; font-weight: 600; text-shadow: 0 1px 2px rgba(0,0,0,0.85); text-align: center; }
  .mixed-arabic { color: #4CAF50; direction: rtl; unicode-bidi: embed; font-weight: 700; }
  :host(.fullscreen) .subtitle-mixed { font-size: calc(var(--sub-size) * 1.25); }
`;

  let _animType = "fade", _animSpeed = 150;
  let F = null, M = 0, _ = [], B = !1, w = null, v = null, D = null, k = null, X = "", E = null, z = null, G = null, q = null, I = nt.targetLanguage, y = Et(), H = null, Ge = "not_video_page", ttsEnabled = !1, ttsVoice = null, ttsRate = 1;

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
      chrome.storage.local.get(["subtitleFontSize", "sentenceHighlight", "mixedSubtitle", "subBorder", "subBorderRadius", "subBoxShadow"], function (r) {
        if (r.subtitleFontSize && v) v.style.setProperty("--sub-size", r.subtitleFontSize + "px");
        if (r.sentenceHighlight === false && v) v.style.setProperty("--sentence-highlight-border", "none");
        else if (v) v.style.removeProperty("--sentence-highlight-border");
        if (r.subBorder && v) v.style.setProperty("--sub-border", r.subBorder);
        if (r.subBorderRadius && v) v.style.setProperty("--sub-border-radius", r.subBorderRadius);
        if (r.subBoxShadow && v) v.style.setProperty("--sub-box-shadow", r.subBoxShadow);
        mixedEnabled = r.mixedSubtitle === !0;
      }), !0);
  }

  function pn() { (D && (D.disconnect(), (D = null)), v?.parentElement && v.parentElement.removeChild(v), (w = null), (v = null)); }

  function fn() {
    v?.parentElement && ((D = new MutationObserver((e) => {
      for (const t of e)
        for (const n of t.removedNodes)
          if (n === v) { (console.warn("[AraSub] Shadow host removed, remounting..."), D?.disconnect(), (D = null), (w = null), (v = null), re() && k && J(k)); return; }
    })), D.observe(v.parentElement, { childList: !0 }));
  }

  function J(e, t) {
    if (!w || !_enabled) return;
    const n = w.querySelector("#langtube-subtitle-container");
    n && (Z(),
      n.style.setProperty("--anm-duration", (_animSpeed / 1000) + "s"),
      (function() {
        const o = (e.translatedText ?? "") || (Ge === "translating" ? e.text : "");
        let a = dt(e.text, o, e);
        const i = y.looping && y.segment !== null && y.segment.start === e.start && y.segment.duration === e.duration;
        (a += `<span class="${i ? "loop-icon active" : "loop-icon"}" data-loop-start="${e.start}" data-loop-duration="${e.duration}" title="Loop this sentence">Loop</span>`);
        i && (a += Cn(y.speed));
        if (_animType !== "none") {
          n.classList.remove("anm", "anm-" + _animType, "anm-leave", "anm-enter");
          n.classList.add("anm", "anm-" + _animType, "anm-leave");
          setTimeout(() => {
            n.innerHTML = a;
            n.classList.replace("anm-leave", "anm-enter");
            setTimeout(() => n.classList.remove("anm", "anm-" + _animType, "anm-enter"), _animSpeed);
          }, _animSpeed);
        } else {
          n.innerHTML = a;
        }
      })(), (k = e), (X = t ?? He(e)));
    if (ttsEnabled && e.text) {
      const txt = (e.translatedText && !/[\u0600-\u06FF]/.test(e.translatedText) ? e.text + ". " + e.translatedText : e.text).replace(/<[^>]*>/g, "").trim();
      if (txt) {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(txt);
        u.rate = ttsRate;
        u.lang = "en-US";
        if (ttsVoice) { const vv = speechSynthesis.getVoices().find(v => v.name === ttsVoice); if (vv) u.voice = vv; }
        speechSynthesis.speak(u);
      }
    }
  }

  function qe() {
    if (!w) return;
    const e = w.querySelector("#langtube-subtitle-container");
    (e && (e.innerHTML = ""), (k = null), (X = ""));
  }

  function He(e) { return `${e.start}:${e.duration}:${e.text}`; }

  function gn(e) {
    const t = Tt(_, e, 2);
    if (t.length === 0) return null;
    const n = t.map(He).join("|");
    if (t.length === 1) return { cue: t[0], key: n };
    const r = Math.min(...t.map((a) => a.start)), o = Math.max(...t.map((a) => a.start + a.duration));
    return { key: n, cue: { start: r, duration: Math.max(0.5, o - r), text: t.map((a) => a.text).join("\n"), translatedText: t.map((a) => a.translatedText ?? "").join("\n") } };
  }

  function de(e) {
    if (!_enabled) return;
    const t = document.querySelector("video");
    if (!t) return;
    const n = gn(_pt || t.currentTime);
    n && (e || n.key !== X) ? J(n.cue, n.key) : !n && k && qe();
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
      (q = () => { (k = null), (X = ""), E === null && (E = requestAnimationFrame(t)); }),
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
  }
  document.addEventListener("fullscreenchange", hn);

  const je = 15, mn = 0;

  async function fe(e, t, n) {
    const r = wn(e);
    if (r.length === 0) { x("ready"), de(!0); return; }
    x("translating", 0);
    const o = [];
    for (let c = 0; c < r.length; c += je) o.push(r.slice(c, c + je));
    let a = 0, i = 0;
    for (const c of o) {
      if (n !== M) { console.log("[AraSub] Translation cancelled: video changed"); return; }
      try {
        const s = c.map(l => l.replace(/\n/g, ' '));
        const p = await chrome.runtime.sendMessage({ type: "TRANSLATE", payload: { texts: s, targetLang: t, sourceLang: _sourceLang } });
        if (p.success && p.data) {
          const h = p.data.translated.split("\n");
          h.length === c.length ? h.forEach((d, idx) => Ke(e, c[idx], d.trim())) : (console.warn(`[AraSub] Batch line mismatch: expected ${c.length}, got ${h.length}`), (await bn(e, c, t, n)) === 0 && i++);
        } else i++;
      } catch (p) { (i++, ERR("TRANSLATE_BATCH_FAILED", p?.message || "Batch failed", "content.translate")); }
      (de(!0), a++);
      const f = Math.round((a / o.length) * 100);
      (x("translating", f), await yn(mn));
    }
    if (n === M) x("ready");
  }

  async function bn(e, t, n, r) {
    let o = 0;
    const CON = 10;
    for (let i = 0; i < t.length; i += CON) {
      const batch = t.slice(i, i + CON);
      const results = await Promise.all(batch.map(async (a) => {
        if (r !== M) return null;
        try {
          const p = await chrome.runtime.sendMessage({ type: "TRANSLATE", payload: { texts: [a], targetLang: n, sourceLang: _sourceLang } });
          if (p.success && p.data) return { text: a, translated: p.data.translated.trim() };
    } catch (e) { ERR("SAVE_WORD_CRASH", e?.message || "Save word exception", "content.saveWord", { word }); }
        return null;
      }));
      for (const res of results) {
        if (res) { Ke(e, res.text, res.translated); o++; }
      }
    }
    return o;
  }

  function We(e) { return e.translationSourceText ?? e.text; }

  function wn(e) {
    const t = [], n = new Set();
    for (const r of e) {
      if (r.translatedText) continue;
      const o = We(r);
      !o || n.has(o) || (n.add(o), t.push(o));
    }
    return t;
  }

  function Ke(e, t, n) {
    for (const r of e) We(r) === t && (r.translatedText = _n(r, n));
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

  function yn(e) { return new Promise((t) => setTimeout(t, e)); }

  async function vn(e, t) {
    (B = !0, console.log(`[AraSub] Received pre-fetched XML (${e.length} bytes) for ${t.languageCode}`));
    const n = ++M;
    try {
      if (((_ = ke(e)), _.length === 0)) { x("no_subtitle"); return; }
      if ((console.log(`[AraSub] Parsed ${_.length} subtitle cues from pre-fetched XML`), n !== M)) return;
      if (!_enabled) { console.log("[AraSub] Disabled, skipping render"); return; }
      if (!w && !re()) { console.warn("[AraSub] Failed to mount Shadow DOM — #movie_player not found"); return; }
      pe();
      try {
        const r = await chrome.storage.sync.get("targetLanguage");
        if (r.targetLanguage && r.targetLanguage !== I) {
          I = r.targetLanguage;
          window.postMessage({ type: sl, lang: I, sourceLang: _sourceLang }, "*");
        }
      } catch {}
      await fe(_, I, n);
    } catch (r) { ERR("SUBTITLE_XML_FAILED", r?.message || "XML processing error", "content.handleSubtitleXML", { bytes: e.length }); x("no_subtitle"); }
  }

  async function Sn(e, t) {
    (B = !0, console.log(`[AraSub] Received pre-fetched json3 (${e.length} bytes) for ${t.languageCode}`));
    const n = ++M;
    try {
      if (((_ = rt(e)), _.length === 0)) { x("no_subtitle"); return; }
      if ((console.log(`[AraSub] Parsed ${_.length} display-timed cues from pre-fetched json3`), n !== M)) return;
      if (!_enabled) { console.log("[AraSub] Disabled, skipping render"); return; }
      if (!w && !re()) { console.warn("[AraSub] Failed to mount Shadow DOM — #movie_player not found"); return; }
      pe();
      try {
        const r = await chrome.storage.sync.get("targetLanguage");
        if (r.targetLanguage && r.targetLanguage !== I) {
          I = r.targetLanguage;
          window.postMessage({ type: sl, lang: I, sourceLang: _sourceLang }, "*");
        }
      } catch {}
      if (t.translatedJson3 && xn(I)) {
        const r = Tn(_, t.translatedJson3);
        console.log(`[AraSub] tlang: matched ${r}/${_.length} cues (${t.translatedTrack?.languageCode ?? "ar"})`);
      } else console.log("[AraSub] tlang: skipped — translatedJson3=" + !!t.translatedJson3 + " xn(I)=" + xn(I));
      await fe(_, I, n);
    } catch (r) { ERR("SUBTITLE_JSON3_FAILED", r?.message || "json3 processing error", "content.handleSubtitleJson3", { bytes: e.length }); x("no_subtitle"); }
  }

  function xn(e) { return true; }
  function Tn(e, t) { return st(e, t); }

  async function kn(e) {
    B = !0;
    const t = lt(e);
    if (!t) { (x("no_subtitle"), console.log("[AraSub] No subtitle track found")); return; }
    _sourceLang = t.languageCode ? t.languageCode.replace(/-orig$/, "") : "en";
    chrome.storage.local.set({ sourceLanguage: _sourceLang }).catch(() => {});
    console.log(`[AraSub] Selected track: ${t.name?.simpleText || t.languageCode} (${_sourceLang})`);
    const n = ++M;
    try {
      const r = await fetch(t.baseUrl);
      if (!r.ok) { (console.warn(`[AraSub] Subtitle XML fetch failed: HTTP ${r.status}`), x("no_subtitle")); return; }
      const o = await r.text();
      if (n !== M) return;
      if (((_ = ke(o)), _.length === 0)) { x("no_subtitle"); return; }
      if ((console.log(`[AraSub] Parsed ${_.length} subtitle cues`), !_enabled)) { console.log("[AraSub] Disabled, skipping render"); return; }
      if (!w && !re()) { console.warn("[AraSub] Failed to mount Shadow DOM — #movie_player not found"); return; }
      pe();
      try {
        const a = await chrome.storage.sync.get("targetLanguage");
        if (a.targetLanguage && a.targetLanguage !== I) {
          I = a.targetLanguage;
          window.postMessage({ type: sl, lang: I, sourceLang: _sourceLang }, "*");
        }
      } catch {}
      await fe(_, I, n);
    } catch (r) { ERR("CAPTION_TRACK_FAILED", r?.message || "Caption track error", "content.captionTrack"); x("no_subtitle"); }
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
      chrome.runtime.sendMessage({ type: "VIDEO_LOADED" }).catch(() => {});
    }
  }

  function Ye() { (M++, be(), Ve(), z && (clearTimeout(z), (z = null)), qe(), (_ = []), (k = null), (X = "")); }

  const ge = kt(En, 300);
  (document.addEventListener("yt-navigate-finish", () => { ge(); }),
    window.addEventListener("popstate", () => { ge(); }));

  let he = null;
  (setInterval(() => { const e = P(location.href); e !== he && ((he = e), ge()); }, 500),
    window.addEventListener("message", (e) => {
      if (e.source !== window) return;
      const t = e.data;
      if (t)
        if (t.type === Ze) {
          const n = t.payload;
          _sourceLang = n.sourceLang || _sourceLang;
          chrome.storage.local.set({ sourceLanguage: _sourceLang }).catch(() => {});
          vn(n.xml, n.track).catch((r) => { ERR("POST_XML_FAILED", r?.message || "XML message error", "content.postMessage.xml"); });
        }
        else if (t.type === et) {
          const n = t.payload;
          _sourceLang = n.sourceLang || _sourceLang;
          chrome.storage.local.set({ sourceLanguage: _sourceLang }).catch(() => {});
          Sn(n.json3, { ...n.track, translatedJson3: n.translatedJson3, translatedTrack: n.translatedTrack }).catch((r) => { console.warn("[AraSub] handleSubtitleJson3 error:", r); });
        }
        else if (t.type === TR) {
          const vid = t.videoId, rid = t.requestId;
          if (!vid) return;
          const respond = (data) => window.postMessage({ type: TS, data, requestId: rid }, "*");
          chrome.runtime.sendMessage({ type: "PROXY_TRANSCRIPT", payload: { videoId: vid } })
            .then((r) => respond(r.success && r.data ? r.data.raw : null))
            .catch(() => respond(null));
        }
        else if (t.type === "__ARA_TIMING__") { _pt = t.t; _ps = t.ps; }
        else t.type === Qe && kn(t.payload).catch((n) => { console.warn("[AraSub] handleCaptionTracks error:", n); });
    }));

  function me() {
    const e = P(location.href);
    (setTimeout(() => { !B && P(location.href) === e && (console.log("[AraSub] Fallback: requesting initial player data"), window.postMessage({ type: tt }, "*")); }, Se),
      z && clearTimeout(z),
      (z = setTimeout(() => { (!B && P(location.href) === e && (console.warn("[AraSub] Fallback: no caption data received, marking no_subtitle"), x("no_subtitle")), (z = null)); }, Se + 4e4)));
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
    } catch (e) {
      ERR("EXPLAIN_WORD_CRASH", e?.message || "Explain word exception", "content.explainWord", { word });
    }
    if (btn) {
      btn.classList.remove("loading");
      btn.textContent = "Explain";
    }
  }

  async function _saveWord(word) {
    try {
      await chrome.runtime.sendMessage({ type: "SAVE_WORD", payload: { word } });
      const btn = H && H.querySelector(".word-popup-save-btn");
      if (btn) { btn.textContent = "Saved!"; btn.style.opacity = "0.6"; btn.disabled = true; }
      setTimeout(() => Z(), 300);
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
    } catch (e) { ERR("WORD_LOOKUP_CRASH", e?.message || "Word lookup exception", "content.wordPopup"); o = { error: "not found" }; }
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
    sb && sb.addEventListener("click", (g) => { g.stopPropagation(); _saveWord(n); });
    p.addEventListener("mouseleave", () => { H && (H._leaveTimer = setTimeout(() => { H && H._leaveTimer && Z(); }, 400)); });
    p.addEventListener("mouseenter", () => { if (H && H._leaveTimer) { clearTimeout(H._leaveTimer); H._leaveTimer = null; } });
  }

  function Mn() {
    w && (w.addEventListener("click", (e) => {
      const t = e.target;
      if (t.classList.contains("clickable-word")) { (e.stopPropagation(), An(t).catch((n) => { ERR("WORD_CLICK_FAILED", n?.message || "Word click error", "content.clickableWord"); })); return; }
      H && !H.contains(t) && Z();
    }),
      document.addEventListener("keydown", (e) => { e.key === "Escape" && H && Z(); }));
  }

  chrome.storage.local.get(["ttsEnabled","ttsVoice","ttsRate","subDelay","fontFamily","textColor","bgColor","bgOpacity","subPosition","subAnimation","subAnimationSpeed","subBorder","subBorderRadius","subBoxShadow","enabled","sourceLanguage"], function(st) {
    _enabled = st.enabled !== false;
    _sourceLang = st.sourceLanguage || "en";
    ttsEnabled = !!st.ttsEnabled;
    ttsVoice = st.ttsVoice || null;
    ttsRate = (st.ttsRate || 10) / 10;
    if (st.subDelay) window.__araSubDelay = parseFloat(st.subDelay);
    if (st.subAnimation) _animType = st.subAnimation;
    if (st.subAnimationSpeed != null) _animSpeed = st.subAnimationSpeed;
    if (v) {
      const root = w?.host;
      if (st.fontFamily && root) root.style.setProperty("--sub-font-family", st.fontFamily);
      if (st.textColor && root) root.style.setProperty("--sub-text-color", st.textColor);
      if (st.bgColor && root) root.style.setProperty("--sub-bg-color", st.bgColor);
      if (st.bgOpacity != null && root) root.style.setProperty("--sub-bg-opacity", (st.bgOpacity / 100).toString());
      if (st.subPosition != null) v.style.bottom = st.subPosition + "px";
      if (st.subBorder && root) root.style.setProperty("--sub-border", st.subBorder);
      if (st.subBorderRadius && root) root.style.setProperty("--sub-border-radius", st.subBorderRadius);
      if (st.subBoxShadow && root) root.style.setProperty("--sub-box-shadow", st.subBoxShadow);
    }
  });
  ((function () {
    ie(location.href) ? ((F = P(location.href)), (he = F), me()) : x("not_video_page");
  })(),
    document.addEventListener("DOMContentLoaded", () => { ie(location.href) && !B && me(); }, { once: !0 }),
    chrome.storage.onChanged.addListener(function (e, t) {
      if (t === "local") {
        if (e.enabled) {
          const wasEnabled = _enabled;
          _enabled = e.enabled.newValue !== false;
          if (wasEnabled && !_enabled) {
            console.log("[AraSub] Disabled — clearing subtitles");
            qe();
            Ve();
            be();
            pn();
          } else if (!wasEnabled && _enabled && F && ie(location.href)) {
            console.log("[AraSub] Enabled — re-initializing");
            B = !1;
            me();
          }
        }
        if (e.mixedSubtitle) {
          mixedEnabled = e.mixedSubtitle.newValue === !0;
          console.log("[AraSub] mixed toggled:", mixedEnabled);
        }
        if (e.sentenceHighlight && v) {
          if (e.sentenceHighlight.newValue === !1) v.style.setProperty("--sentence-highlight-border", "none");
          else v.style.removeProperty("--sentence-highlight-border");
        }
        if (w) de(!0);
      }
    }),
    chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
      if (msg.type === "STYLE_CHANGED") {
        chrome.storage.local.get(["subtitleFontSize","fontFamily","textColor","bgColor","bgOpacity","subPosition","subDelay","ttsEnabled","ttsVoice","ttsRate","subAnimation","subAnimationSpeed","subBorder","subBorderRadius","subBoxShadow"], function(st) {
          if (!v) return;
          const root = w.host;
          if (st.subtitleFontSize) root.style.setProperty("--sub-size", st.subtitleFontSize + "px");
          if (st.textColor) root.style.setProperty("--sub-text-color", st.textColor);
          if (st.bgColor) root.style.setProperty("--sub-bg-color", st.bgColor);
          if (st.bgOpacity != null) root.style.setProperty("--sub-bg-opacity", (st.bgOpacity / 100).toString());
          if (st.subPosition != null) v.style.bottom = st.subPosition + "px";
          if (st.fontFamily) root.style.setProperty("--sub-font-family", st.fontFamily);
          if (st.subBorder) root.style.setProperty("--sub-border", st.subBorder);
          if (st.subBorderRadius) root.style.setProperty("--sub-border-radius", st.subBorderRadius);
          if (st.subBoxShadow) root.style.setProperty("--sub-box-shadow", st.subBoxShadow);
          if (st.ttsEnabled) { ttsEnabled = true; ttsVoice = st.ttsVoice || null; ttsRate = (st.ttsRate || 10) / 10; }
          else { ttsEnabled = false; speechSynthesis.cancel(); }
          if (st.subAnimation) _animType = st.subAnimation;
          if (st.subAnimationSpeed != null) _animSpeed = st.subAnimationSpeed;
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
      if (msg.type === "LANG_CHANGED") {
        I = msg.lang;
        _sourceLang = msg.sourceLang || _sourceLang;
        window.postMessage({ type: sl, lang: I, sourceLang: _sourceLang }, "*");
        console.log("[AraSub] Language changed to:", I, "source:", _sourceLang);
        sendResponse({ success: !0 });
      }
    }),
    console.log("[AraSub] Content script (isolated) loaded"));
})();
