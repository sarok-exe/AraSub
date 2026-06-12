(function () {
  "use strict";
  if (window.__ARA_MAIN__) return;
  window.__ARA_MAIN__ = true;
  const b = /\/youtubei\/v1\/player/,
    f = /\/api\/timedtext/,
    E = "__ARA_SUBTITLE_XML__",
    A = "__ARA_SUBTITLE_JSON3__",
    T = "__ARA_CAPTION_TRACKS__",
    C = "__ARA_REQUEST_INITIAL_PLAYER__";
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
    const t = (o) => {
        const c = o.languageCode.toLowerCase(),
          r = o.vssId?.toLowerCase() ?? "";
        return c.startsWith("en") || r.includes("en-orig");
      },
      n = (o) => o.kind !== "asr" && !o.vssId?.startsWith("a."),
      s = (o) => o.languageCode.toLowerCase() === "en",
      a = (o) => {
        const c = o.languageCode.toLowerCase(),
          r = o.vssId?.toLowerCase() ?? "";
        return c === "en-orig" || r.includes("en-orig");
      };
    return (
      e.find((o) => t(o) && n(o) && s(o)) ||
      e.find((o) => t(o) && n(o)) ||
      e.find((o) => t(o) && a(o)) ||
      e.find((o) => t(o) && o.kind === "asr" && s(o)) ||
      e.find((o) => t(o) && o.kind === "asr") ||
      null
    );
  }
  function m(e) {
    try {
      return e?.videoDetails !== void 0 ? e.videoDetails?.videoId : null;
    } catch {
      return null;
    }
  }
  const d = window.fetch;
  async function I(e) {
    const t = P(e);
    if (!t) {
      console.log("[AraSub] No English track found among", e.length, "tracks");
      const n = { type: T, payload: e };
      ((u = n), window.postMessage(n, "*"));
      return;
    }
    console.log("[AraSub] Fetching subtitle json3/XML for", t.languageCode);
    try {
      const n = S(t.baseUrl, "json3"),
        s = await d(n),
        a = await s.text(),
        o = await M(t.baseUrl);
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
              languageCode: t.languageCode,
              name: t.name?.simpleText || t.languageCode,
            },
            ...(o
              ? {
                  translatedJson3: o,
                  translatedTrack: {
                    languageCode: "ar",
                    name: "YouTube Arabic subtitle",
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
      const c = await d(t.baseUrl),
        r = await c.text();
      if (!c.ok || !r || r.length === 0) {
        (console.warn(
          "[AraSub] Subtitle XML fetch failed:",
          c.status,
          "body:",
          r.length,
        ),
          window.postMessage({ type: T, payload: e }, "*"));
        return;
      }
      console.log("[AraSub] ✅ Got subtitle XML:", r.length, "bytes");
      const h = {
        type: E,
        payload: {
          xml: r,
          track: {
            languageCode: t.languageCode,
            name: t.name?.simpleText || t.languageCode,
          },
        },
      };
      ((u = h), window.postMessage(h, "*"));
    } catch (n) {
      (console.warn("[AraSub] Subtitle XML fetch error:", n),
        window.postMessage({ type: T, payload: e }, "*"));
    }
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
  async function M(e) {
    try {
      const t = R(e, "ar"),
        n = await d(t),
        s = await n.text();
      if (n.ok && s.length > 0 && w(s)) return s;
    } catch (t) {
      console.warn("[AraSub] YouTube tlang json3 fetch failed:", t);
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
        c = n.searchParams.get("v"),
        r = s === "en" || s.startsWith("en-") || s === "en-orig";
      return o === "json3" && r && !a && (!l || !c || c === l);
    } catch {
      return !1;
    }
  }
  async function N(e, t) {
    if (!v(e, t)) return;
    i = !0;
    let n = null;
    try {
      n = await M(e);
    } catch {}
    console.log("[AraSub] Intercepted timedtext json3:", t.length, "bytes");
    const s = {
      type: A,
      payload: {
        json3: t,
        track: { languageCode: "en", name: "YouTube timedtext English" },
        ...(n
          ? {
              translatedJson3: n,
              translatedTrack: {
                languageCode: "ar",
                name: "YouTube Arabic subtitle",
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
      console.warn("[AraSub] Player API call failed:", r);
    }
  }
  window.fetch = async function (...e) {
    const t = await d.apply(this, e),
      n = typeof e[0] == "string" ? e[0] : e[0].url;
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
  function L() {
    const e = _(location.href);
    e &&
      ((e === l && i) ||
        ((l = e),
        (i = !1),
        console.log("[AraSub] Init for video:", e),
        k(e).catch((t) => {
          console.warn("[AraSub] fetchFreshCaptionTracks error:", t);
        })));
  }
  (L(),
    document.addEventListener("yt-navigate-finish", () => {
      if (_(location.href) === l && (i || p)) {
        console.log("[AraSub] SPA navigation — same video, skip re-init");
        return;
      }
      (console.log("[AraSub] SPA navigation — re-init"),
        (l = null),
        (i = !1),
        (u = null),
        L());
    }),
    window.addEventListener("message", (e) => {
      e.source === window &&
        e.data?.type === C &&
        (console.log("[AraSub] Received fallback request from ISOLATED"),
        i && u
          ? (console.log(
              "[AraSub] Re-sending cached subtitle data to ISOLATED",
            ),
            window.postMessage(u, "*"))
          : i || L());
    }));
  // AraSub Player Timing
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
