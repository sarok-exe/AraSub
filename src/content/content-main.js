(function () {
  "use strict";
  if (window.__ARA_MAIN__) return;
  window.__ARA_MAIN__ = true;

  // --- Structured Error System ---
  function ERR(code, message, context, data) {
    const err = {
      type: "ARA_ERROR",
      code: code,
      message: message,
      context: context || "contentMain.unknown",
      timestamp: Date.now(),
      data: data || null
    };
    console.warn(`[${err.context}] ${err.code}: ${err.message}`, data || "");
    return err;
  }
  const b = /\/youtubei\/v1\/player/,
    f = /\/api\/timedtext/,
    E = "__ARA_SUBTITLE_XML__",
    A = "__ARA_SUBTITLE_JSON3__",
    T = "__ARA_CAPTION_TRACKS__",
    C = "__ARA_REQUEST_INITIAL_PLAYER__",
    SL = "__ARA_SET_LANG__",
    RT = "__ARA_REQUEST_TRANSCRIPT__",
    RS = "__ARA_TRANSCRIPT_RESULT__";
  let _targetLang = "ar";
  let _sourceLang = "en";
  function _(e) {
    try {
      const t = new URL(e);
      return t.pathname === "/watch"
        ? (t.searchParams.get("v") ?? null)
        : (t.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]+)/)?.[1] ?? null);
    } catch {
      return null;
    }
  }
  function y(e) {
    try {
      const a = e?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
      if (Array.isArray(a) && a.length > 0) return a;
    } catch {}
    return null;
  }
  function P(e) {
    const t = e.filter(n => n.kind !== "asr" && !n.vssId?.startsWith("a."));
    if (t.length > 0) return t[0];
    const n = e.filter(r => r.kind !== "asr");
    if (n.length > 0) return n[0];
    const o = e.filter(r => r.kind === "asr");
    if (o.length > 0) return o[0];
    return e[0] || null;
  }
  function m(e) {
    try {
      return e?.videoDetails !== void 0 ? e.videoDetails?.videoId : null;
    } catch {
      return null;
    }
  }
  const d = window.fetch;
  function potUrl(e) {
    return _pot ? addPot(e) : e;
  }
  let _iBusy = false;
  async function I(e, _internal) {
    if (!_internal && _iBusy) { console.log("[AraSub] I() already in progress, skipping"); return; }
    if (!_internal) _iBusy = true;
    _captionTracks = e;
    try {
    const t = P(e);
    if (!t) {
      console.log("[AraSub] No subtitle track found among", e.length, "tracks");
      const n = { type: T, payload: e.map(r => r.baseUrl && _pot ? {...r, baseUrl: addPot(r.baseUrl)} : r) };
      ((u = n), window.postMessage(n, "*"));
      return;
    }
    _sourceLang = t.languageCode ? t.languageCode.replace(/-orig$/, "") : "en";
    const pageData = X();
    if (pageData) {
      console.log("[AraSub] Using preloaded transcript from page data, sourceLang:", _sourceLang);
      const g = { type: A, payload: { json3: JSON.stringify(pageData), track: { languageCode: _sourceLang, name: t.name?.simpleText || _sourceLang }, sourceLang: _sourceLang } };
      ((u = g), window.postMessage(g, "*"));
      return;
    }
    console.log("[AraSub] Fetching subtitle json3/XML for", _sourceLang);
    try {
      const json3Url = captUrl({ fmt: "json3", lang: _sourceLang }) || S(potUrl(t.baseUrl), "json3"),
        tlangUrl = captUrl({ fmt: "json3", lang: _sourceLang, tlang: _targetLang }),
        s = await d(json3Url),
        a = await s.text(),
        o = tlangUrl ? await M(tlangUrl, true) : await M(potUrl(t.baseUrl));
      if (s.ok && a && a.length > 0 && w(a)) {
        (console.log("[AraSub] ✅ Got subtitle json3:", a.length, "bytes"),
          o &&
            console.log(
              "[AraSub] ✅ Got YouTube tlang json3:",
              o.length,
              "bytes",
            ));
        const g = {
          type: A,
          payload: {
            json3: a,
            track: {
              languageCode: _sourceLang,
              name: t.name?.simpleText || _sourceLang,
            },
            sourceLang: _sourceLang,
            ...(o
              ? {
                  translatedJson3: o,
                  translatedTrack: {
                    languageCode: _targetLang,
                    name: "YouTube translated subtitle",
                    source: "youtube-tlang",
                  },
                }
              : {}),
          },
        };
        ((u = g), window.postMessage(g, "*"));
        return;
      }
      console.warn(
        "[AraSub] json3 fetch unavailable, falling back to XML:",
        s.status,
        "body:",
        a.length,
      );
      if (s.status === 429 && !_pot) {
        console.log("[AraSub] 429 without pot, waiting for YouTube player request...");
        for (let w = 0; w < 20 && !_pot; w++)
          await new Promise((r) => setTimeout(r, 500));
        if (_pot) return I(e, true);
      }
      const xmlUrl = captUrl({ fmt: "srv1", lang: _sourceLang }) || potUrl(t.baseUrl),
        c = await d(xmlUrl),
        r = await c.text();
      if (!c.ok || !r || r.length === 0) {
        console.warn("[AraSub] Subtitle XML fetch failed:", c.status, "body:", r.length);
        const g = await Y(l);
        if (g) {
          console.log("[AraSub] Recovered via youtubetranscript.com");
          const w = { type: A, payload: { json3: JSON.stringify(g), track: { languageCode: _sourceLang, name: t.name?.simpleText || _sourceLang }, sourceLang: _sourceLang } };
          ((u = w), window.postMessage(w, "*"));
          return;
        }
        window.postMessage({ type: T, payload: e.map(r => r.baseUrl && _pot ? {...r, baseUrl: addPot(r.baseUrl)} : r) }, "*");
        return;
      }
      console.log("[AraSub] ✅ Got subtitle XML:", r.length, "bytes");
      const h = {
        type: E,
        payload: {
          xml: r,
          track: {
            languageCode: _sourceLang,
            name: t.name?.simpleText || _sourceLang,
          },
          sourceLang: _sourceLang,
        },
      };
      ((u = h), window.postMessage(h, "*"));
    } catch (n) {
      console.warn("[AraSub] Subtitle fetch error:", n);
      const g = await Y(l);
      if (g) {
        console.log("[AraSub] Recovered via youtubetranscript.com (catch)");
        const w = { type: A, payload: { json3: JSON.stringify(g), track: { languageCode: _sourceLang, name: t.name?.simpleText || _sourceLang }, sourceLang: _sourceLang } };
        ((u = w), window.postMessage(w, "*"));
        return;
      }
      window.postMessage({ type: T, payload: e.map(r => r.baseUrl && _pot ? {...r, baseUrl: addPot(r.baseUrl)} : r) }, "*");
    }
  } finally {
    _iBusy = false;
  }
}
  let _Yrq = {};
  let _Yrid = 0;
  function Z(e, rid) {
    const t = _Yrq[rid];
    delete _Yrq[rid];
    if (t) t(e);
  }
  async function Y(e) {
    if (!e) return null;
    const rid = ++_Yrid;
    console.log("[AraSub] Requesting transcript via ISOLATED for:", e, "(rid:", rid, ")");
    window.postMessage({ type: RT, videoId: e, requestId: rid }, "*");
    const t = await Promise.race([
      new Promise((n) => { _Yrq[rid] = n; }),
      new Promise((_, n) => setTimeout(() => n(new Error("Transcript timeout")), 1e4)),
    ]);
    try {
      const n = JSON.parse(t);
      if (!n?.segments || !n.segments.length) { console.warn("[AraSub] youtubetranscript.com: 0 segments"); return null; }
      console.log("[AraSub] Got", n.segments.length, "segments from youtubetranscript.com");
      return { events: n.segments.map((r) => ({ tStartMs: Math.round((r.start || 0) * 1e3), dDurationMs: Math.round(((r.duration || 0) || 1) * 1e3), segs: [{ utf8: r.text || "" }] })) };
    } catch (r) { console.warn("[AraSub] youtubetranscript.com error:", r); return null; }
  }
  function X(e) {
    try {
      const t = window.ytInitialData;
      if (!t) return null;
      const n = t?.engagementPanels ?? [];
      for (const r of n) {
        const o = r?.engagementPanelSectionListRenderer;
        if (!o || o?.panelIdentifier !== "engagement-panel-searchable-transcript") continue;
        const a = o?.content?.sectionListRenderer?.contents?.[0]?.transcriptSegmentListRenderer?.initialSegments ?? [];
        if (!a.length) continue;
        const i = a.map((c) => {
          const f = c?.transcriptSegmentRenderer;
          if (!f) return null;
          const p = parseInt(f?.startMs ?? "0"), l = parseInt(f?.endMs ?? "0"), h = f?.snippet?.runs?.map((d) => d.text).join("") || f?.snippet?.text || "";
          return h.trim() ? { tStartMs: p, dDurationMs: Math.max(l - p, 100) || 100, segs: [{ utf8: h.trim() }] } : null;
        }).filter(Boolean);
        if (i.length > 0) { console.log("[AraSub] Extracted", i.length, "segments from page data"); return { events: i }; }
      }
    } catch (r) { ERR("PAGE_EXTRACTION_FAILED", r?.message || "Page data extraction error", "contentMain.extractPageData"); }
    return null;
  }
  function S(e, t) {
    try {
      const n = new URL(e);
      return (n.searchParams.set("fmt", t), n.toString());
    } catch {
      const n = e.includes("?") ? "&" : "?";
      return `${e}${n}fmt=${encodeURIComponent(t)}`;
    }
  }
  function R(e, t) {
    try {
      const n = new URL(e);
      return (
        n.searchParams.set("fmt", "json3"),
        n.searchParams.set("tlang", t),
        n.toString()
      );
    } catch {
      const n = e.includes("?") ? "&" : "?";
      return `${e}${n}fmt=json3&tlang=${encodeURIComponent(t)}`;
    }
  }
  async function M(e, prebuilt = false) {
    try {
      const t = prebuilt ? e : R(potUrl(e), _targetLang),
        n = await d(t),
        s = await n.text();
      if (n.ok && s.length > 0 && w(s)) return s;
    } catch (t) {
      ERR("TLANG_FETCH_FAILED", t?.message || "tlang json3 fetch error", "contentMain.fetchTlang");
    }
    return null;
  }
  function w(e) {
    try {
      const t = JSON.parse(e);
      return Array.isArray(t.events);
    } catch {
      return !1;
    }
  }
  function v(e, t) {
    if (i || !f.test(e) || !w(t)) return !1;
    try {
      const n = new URL(e, location.href),
        s = (n.searchParams.get("lang") ?? "").toLowerCase(),
        a = n.searchParams.get("tlang"),
        o = (n.searchParams.get("fmt") ?? "").toLowerCase(),
        c = n.searchParams.get("v");
      return o === "json3" && !a && (!l || !c || c === l);
    } catch {
      return !1;
    }
  }
  async function N(e, t) {
    if (!v(e, t)) return;
    i = !0;
    let n = null;
    try {
      n = await M(captUrl({ fmt: "json3", lang: _sourceLang, tlang: _targetLang }) || addTlang(e, _targetLang), true);
    } catch {}
    console.log("[AraSub] Intercepted timedtext json3:", t.length, "bytes");
    const s = {
      type: A,
      payload: {
        json3: t,
        track: { languageCode: _sourceLang, name: "YouTube timedtext" },
        sourceLang: _sourceLang,
        ...(n
          ? {
              translatedJson3: n,
              translatedTrack: {
                languageCode: _targetLang,
                name: "YouTube translated subtitle",
                source: "youtube-tlang",
              },
            }
          : {}),
      },
    };
    ((u = s), window.postMessage(s, "*"));
  }
  let i = !1,
    l = null,
    p = !1,
    u = null;
  async function k(e) {
    if (p) {
      console.log("[AraSub] Fetch already in progress, skipping duplicate");
      return;
    }
    p = !0;
    try {
      await U(e);
    } finally {
      p = !1;
    }
  }
  async function U(e, t = 2) {
    let n = 0;
    for (; !window.ytcfg && n < 20; )
      (await new Promise((r) => setTimeout(r, 500)), n++);
    const s = window.ytcfg;
    if (!s?.get) {
      console.warn("[AraSub] ytcfg not available after waiting");
      return;
    }
    const a =
        s.get("INNERTUBE_API_KEY") || "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8",
      o = s.get("INNERTUBE_CLIENT_NAME") || "WEB",
      c = s.get("INNERTUBE_CLIENT_VERSION") || "2.20260101.01.00",
      l = s.get("STS");
    console.log("[AraSub] POST /youtubei/v1/player for video:", e);
    try {
      const u = await d(`/youtubei/v1/player?key=${a}&prettyPrint=false`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId: e,
          context: {
            client: { clientName: o, clientVersion: c, hl: "en", gl: "US" },
          },
          ...(l
            ? {
                playbackContext: {
                  contentPlaybackContext: { signatureTimestamp: l },
                },
              }
            : {}),
        }),
      });
      if (!u.ok) {
        console.warn("[AraSub] Player API returned", u.status);
        return;
      }
      const p = await u.json(),
        h = y(p);
      if (!h) {
        if (t > 0) {
          console.log("[AraSub] No captionTracks, retrying in 1.5s...");
          await new Promise((r) => setTimeout(r, 1500));
          return U(e, t - 1);
        }
        console.log("[AraSub] No captionTracks after retries");
        return;
      }
      (console.log("[AraSub] Got", h.length, "fresh tracks from player API"),
        (i = !0),
        await I(h));
    } catch (r) {
      ERR("PLAYER_API_FAILED", r?.message || "Player API call error", "contentMain.fetchPlayer");
    }
  }
  let _pot = null;
  let _fullTimedtextUrl = null;
  let _captionTracks = null;
  function captUrl(overrides = {}) {
    if (!_fullTimedtextUrl) return null;
    try {
      const t = new URL(_fullTimedtextUrl);
      if (!t.searchParams.get("pot")) return null;
      for (const [k, v] of Object.entries(overrides))
        t.searchParams.set(k, v);
      return t.toString();
    } catch { return null; }
  }
  function addPot(e) {
    try {
      const t = new URL(e, location.href);
      t.searchParams.set("pot", _pot);
      return t.toString();
    } catch {
      return e;
    }
  }
  function addTlang(e, t) {
    try {
      const n = new URL(e);
      return (n.searchParams.set("tlang", t), n.toString());
    } catch {
      const n = e.includes("?") ? "&" : "?";
      return `${e}${n}tlang=${encodeURIComponent(t)}`;
    }
  }
  window.fetch = async function (...e) {
    const n = typeof e[0] == "string" ? e[0] : e[0].url;
    if (f.test(n))
      try {
        _fullTimedtextUrl = n;
        const s = new URL(n, location.href), p = s.searchParams.get("pot");
        p && (_pot = p);
      } catch {}
    const t = await d.apply(this, e);
    if (b.test(n) && !i) {
      const s = t.clone();
      try {
        const a = await s.json();
        if (m(a) === l) {
          const c = y(a);
          c &&
            (console.log(
              "[AraSub] Intercepted player API for current video, got",
              c.length,
              "tracks",
            ),
            (i = !0),
            I(c).catch(() => {}));
        }
      } catch {}
    }
    return (
      f.test(n) &&
        !i &&
        t
          .clone()
          .text()
          .then((a) => N(n, a))
          .catch(() => {}),
      t
    );
  };
  try {
    const x = XMLHttpRequest.prototype.open,
      j = XMLHttpRequest.prototype.send;
    ((XMLHttpRequest.prototype.open = function (e, t, n, s, a) {
      return (
        (this.__ara_url = String(t)),
        x.call(this, e, t, n ?? !0, s, a)
      );
    }),
      (XMLHttpRequest.prototype.send = function (...e) {
        const t = this.__ara_url;
        return (
          t &&
            (b.test(t) || f.test(t)) &&
            !i &&
            this.addEventListener("load", function () {
              try {
                if (f.test(t)) {
                  N(t, this.responseText).catch(() => {});
                  return;
                }
                const n = JSON.parse(this.responseText);
                if (m(n) === l) {
                  const a = y(n);
                  a && ((i = !0), I(a).catch(() => {}));
                }
              } catch {}
            }),
          j.apply(this, e)
        );
      }));
  } catch (e) {
    ERR("XHR_PATCH_FAILED", e?.message || "XHR patching error", "contentMain.init");
  }
  function L() {
    const e = _(location.href);
    e && !p && ((l = e), (i = !1), (u = null), console.log("[AraSub] Init for video:", e),
      k(e).catch((t) => { console.warn("[AraSub] fetchFreshCaptionTracks error:", t); }));
  }
  (L(),
    document.addEventListener("yt-navigate-finish", () => {
      console.log("[AraSub] SPA navigation — re-init");
      L();
    }),
    window.addEventListener("message", (e) => {
      if (e.source !== window) return;
      const d = e.data;
      if (d?.type === C) {
        console.log("[AraSub] Received fallback request from ISOLATED");
        i && u
          ? (console.log("[AraSub] Re-sending cached subtitle data to ISOLATED"), window.postMessage(u, "*"))
          : i || L();
      } else if (d?.type === RS) {
        Z(d.data, d.requestId);
      } else if (d?.type === SL && d.lang) {
        _targetLang = d.lang;
        _sourceLang = d.sourceLang || _sourceLang;
        console.log("[AraSub] Target language set to:", _targetLang, "source:", _sourceLang);
        i = false;
        u = null;
        if (_captionTracks) I(_captionTracks);
        else L();
      }
    }));
  let _p = null;
  let _rid = 0;
  let _lt = 0;
  async function _gp() {
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 500));
      _p = document.getElementById("movie_player");
      if (_p && _p.getCurrentTime) {
        _ip();
        return;
      }
    }
  }
  function _ip() {
    try {
      _p.addEventListener("onStateChange", function (s) {
        window.postMessage({ type: "__ARA_TIMING__", ps: s }, "*");
        if (s === 1) _st();
        else _ct();
      });
      if (_p.getPlayerState && _p.getPlayerState() === 1) _st();
    } catch (e) {}
  }
  function _st() {
    if (_rid) return;
    function l() {
      const n = performance.now();
      if (n - _lt >= 30) {
        _lt = n;
        try {
          window.postMessage(
            {
              type: "__ARA_TIMING__",
              t: _p.getCurrentTime(),
              ps: _p.getPlayerState(),
            },
            "*",
          );
        } catch (e) {}
      }
      _rid = requestAnimationFrame(l);
    }
    _rid = requestAnimationFrame(l);
  }
  function _ct() {
    if (_rid) {
      cancelAnimationFrame(_rid);
      _rid = 0;
    }
  }
  _gp();
})();
