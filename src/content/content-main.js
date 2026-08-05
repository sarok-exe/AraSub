(function () {
  "use strict";
  if (window.__ARA_MAIN__) return;
  window.__ARA_MAIN__ = true;

  const F_PLAYER = /\/youtubei\/v1\/player/;
  const F_TIMED = /\/api\/timedtext/;

  const MSG = {
    CAPTION_TRACKS: "__ARA_CAPTION_TRACKS__",
    SUBTITLE_JSON3: "__ARA_SUBTITLE_JSON3__",
    REQUEST_TRANSCRIPT: "__ARA_REQUEST_TRANSCRIPT__",
    TRANSCRIPT_RESULT: "__ARA_TRANSCRIPT_RESULT__",
    SET_LANG: "__ARA_SET_LANG__",
  };

  let targetLang = "en";
  let videoId = null;
  let busy = false;
  let lastPostedPayload = null;

  function getVideoIdFromUrl() {
    try {
      const u = new URL(location.href);
      if (u.pathname === "/watch") return u.searchParams.get("v");
      const m = u.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]+)/);
      return m ? m[1] : null;
    } catch {
      return null;
    }
  }

  function extractTracks(playerJson) {
    try {
      const t = playerJson?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
      if (Array.isArray(t) && t.length > 0) return t;
    } catch {}
    return null;
  }

  function pickOriginalTrack(tracks) {
    if (!tracks || tracks.length === 0) return null;
    const manual = tracks.filter((t) => t.kind !== "asr" && !t.vssId?.startsWith("a."));
    if (manual.length > 0) return manual[0];
    const nonAsr = tracks.filter((t) => t.kind !== "asr");
    if (nonAsr.length > 0) return nonAsr[0];
    const asr = tracks.filter((t) => t.kind === "asr");
    if (asr.length > 0) return asr[0];
    return tracks[0];
  }

  function json3Url(baseUrl) {
    try {
      const u = new URL(baseUrl, location.href);
      u.searchParams.set("fmt", "json3");
      return u.toString();
    } catch {
      const sep = baseUrl.includes("?") ? "&" : "?";
      return `${baseUrl}${sep}fmt=json3`;
    }
  }

  async function loadTrack(track) {
    const url = json3Url(track.baseUrl);
    const res = await fetch(url, { credentials: "include" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const text = await res.text();
    let parsed;
    try { parsed = JSON.parse(text); } catch { throw new Error("bad json"); }
    if (!Array.isArray(parsed.events)) throw new Error("no events");
    return parsed;
  }

  async function init(tracks) {
    if (busy) return;
    busy = true;
    try {
      const track = pickOriginalTrack(tracks);
      if (!track) {
        post(MSG.CAPTION_TRACKS, { tracks: [], sourceLang: null });
        return;
      }
      const sourceLang = (track.languageCode || "en").replace(/-orig$/, "");
      const json3 = await loadTrack(track);
      const payload = {
        json3: JSON.stringify(json3),
        sourceLang,
        trackName: track.name?.simpleText || sourceLang,
      };
      lastPostedPayload = payload;
      post(MSG.SUBTITLE_JSON3, payload);
    } catch (e) {
      console.warn("[AraSub] loadTrack failed:", e?.message);
      post(MSG.CAPTION_TRACKS, { tracks, error: String(e?.message || e) });
    } finally {
      busy = false;
    }
  }

  function post(type, payload) {
    window.postMessage({ type, payload, videoId }, "*");
  }

  const origFetch = window.fetch;
  window.fetch = async function (...args) {
    const url = typeof args[0] === "string" ? args[0] : args[0]?.url;
    const res = await origFetch.apply(this, args);
    try {
      if (url && F_PLAYER.test(url) && !busy) {
        const clone = res.clone();
        clone.json().then((j) => {
          const tracks = extractTracks(j);
          if (tracks) init(tracks);
        }).catch(() => {});
      }
    } catch {}
    return res;
  };

  const XHROpen = XMLHttpRequest.prototype.open;
  const XHRSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, u, ...rest) {
    this.__ara_url = String(u);
    return XHROpen.call(this, m, u, ...rest);
  };
  XMLHttpRequest.prototype.send = function (...args) {
    const u = this.__ara_url;
    if (u && !busy && (F_PLAYER.test(u) || F_TIMED.test(u))) {
      this.addEventListener("load", function () {
        try {
          if (F_PLAYER.test(u)) {
            const j = JSON.parse(this.responseText);
            const tracks = extractTracks(j);
            if (tracks) init(tracks);
          }
        } catch {}
      }, { once: true });
    }
    return XHRSend.apply(this, args);
  };

  function start(video) {
    if (!video) return;
    videoId = video;
    busy = false;
    lastPostedPayload = null;
    console.log("[AraSub] init for", video);
    init([]);
    const probe = (n = 0) => {
      if (n > 30) return;
      if (window.ytcfg && window.ytcfg.get) {
        const key = window.ytcfg.get("INNERTUBE_API_KEY") || "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";
        const clientName = window.ytcfg.get("INNERTUBE_CLIENT_NAME") || "WEB";
        const clientVer = window.ytcfg.get("INNERTUBE_CLIENT_VERSION") || "2.20260101.01.00";
        const sts = window.ytcfg.get("STS");
        fetch(`/youtubei/v1/player?key=${key}&prettyPrint=false`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            videoId: video,
            context: { client: { clientName, clientVersion: clientVer, hl: "en", gl: "US" } },
            ...(sts ? { playbackContext: { contentPlaybackContext: { signatureTimestamp: sts } } } : {}),
          }),
        }).then((r) => r.ok ? r.json() : null)
          .then((j) => { const t = j && extractTracks(j); if (t) init(t); })
          .catch(() => {});
      } else {
        setTimeout(() => probe(n + 1), 200);
      }
    };
    probe();
  }

  window.addEventListener("message", (e) => {
    if (e.source !== window) return;
    const d = e.data;
    if (!d || typeof d !== "object") return;
    if (d.type === MSG.SET_LANG) {
      targetLang = d.lang || "en";
      console.log("[AraSub] target lang →", targetLang);
    } else if (d.type === "__ARA_REQUEST_LAST__" && lastPostedPayload) {
      post(MSG.SUBTITLE_JSON3, lastPostedPayload);
    }
  });

  document.addEventListener("yt-navigate-finish", () => {
    const v = getVideoIdFromUrl();
    if (v && v !== videoId) start(v);
  });

  const v = getVideoIdFromUrl();
  if (v) start(v);
})();
