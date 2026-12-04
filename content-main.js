(function () {
  "use strict";
  if (window.__ARA_MAIN__) return;
  window.__ARA_MAIN__ = true;

  const PLAYER_RE = /\/youtubei\/v1\/player/;
  const TIMEDTEXT_RE = /\/api\/timedtext/;
  const MSG_XML = "__ARA_SUBTITLE_XML__";
  const MSG_JSON3 = "__ARA_SUBTITLE_JSON3__";
  const MSG_TRACKS = "__ARA_CAPTION_TRACKS__";
  const MSG_REQ_PLAYER = "__ARA_REQUEST_INITIAL_PLAYER__";
  const MSG_SET_LANG = "__ARA_SET_LANG__";

  let _targetLang = "ar";
  let _handledCurrentVideo = false;
  let _currentVideoId = null;
  let _fetchingPlayer = false;
  let _cachedPayload = null;
  let _pot = null;
  let _fullTimedtextUrl = null;
  let _captionTracks = null;

  const rawFetch = window.fetch;

  function extractVideoId(href) {
    try {
      const u = new URL(href);
      if (u.pathname === "/watch") return u.searchParams.get("v") || null;
      return u.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]+)/)?.[1] || null;
    } catch {
      return null;
    }
  }

  function getTracksFromPlayer(data) {
    try {
      const tracks = data?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
      return Array.isArray(tracks) && tracks.length > 0 ? tracks : null;
    } catch {
      return null;
    }
  }

  function pickEnglishTrack(tracks) {
    const isEn = (t) => {
      const lc = String(t.languageCode || "").toLowerCase();
      const vss = String(t.vssId || "").toLowerCase();
      return lc.startsWith("en") || vss.includes("en-orig");
    };
    const isManual = (t) => t.kind !== "asr" && !String(t.vssId || "").startsWith("a.");
    const isExactEn = (t) => String(t.languageCode || "").toLowerCase() === "en";
    const isOrigEn = (t) => {
      const lc = String(t.languageCode || "").toLowerCase();
      const vss = String(t.vssId || "").toLowerCase();
      return lc === "en-orig" || vss.includes("en-orig");
    };

    return (
      tracks.find((t) => isEn(t) && isManual(t) && isExactEn(t)) ||
      tracks.find((t) => isEn(t) && isManual(t)) ||
      tracks.find((t) => isEn(t) && isOrigEn(t)) ||
      tracks.find((t) => isEn(t) && t.kind === "asr" && isExactEn(t)) ||
      tracks.find((t) => isEn(t) && t.kind === "asr") ||
      null
    );
  }

  function getPlayerVideoId(data) {
    try {
      return data?.videoDetails !== undefined ? data.videoDetails?.videoId : null;
    } catch {
      return null;
    }
  }

  function isValidJson3(str) {
    try {
      const parsed = JSON.parse(str);
      return Array.isArray(parsed?.events);
    } catch {
      return false;
    }
  }

  function withFmt(urlStr, fmt) {
    try {
      const u = new URL(urlStr, location.href);
      u.searchParams.set("fmt", fmt);
      return u.toString();
    } catch {
      const sep = urlStr.includes("?") ? "&" : "?";
      return `${urlStr}${sep}fmt=${encodeURIComponent(fmt)}`;
    }
  }

  function withPot(urlStr) {
    if (!_pot) return urlStr;
    try {
      const u = new URL(urlStr, location.href);
      if (!u.searchParams.get("pot")) u.searchParams.set("pot", _pot);
      return u.toString();
    } catch {
      return urlStr;
    }
  }

  function buildCaptUrl(overrides = {}) {
    if (!_fullTimedtextUrl) return null;
    try {
      const u = new URL(_fullTimedtextUrl, location.href);
      for (const [k, v] of Object.entries(overrides)) {
        if (v === null || v === undefined) u.searchParams.delete(k);
        else u.searchParams.set(k, v);
      }
      return u.toString();
    } catch {
      return null;
    }
  }

  function withQuery(urlStr, overrides) {
    try {
      const u = new URL(urlStr, location.href);
      for (const [k, v] of Object.entries(overrides)) {
        if (v === null || v === undefined) u.searchParams.delete(k);
        else u.searchParams.set(k, v);
      }
      return u.toString();
    } catch {
      return urlStr;
    }
  }

  async function fetchText(url, timeoutMs = 3000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await rawFetch(url, { signal: controller.signal });
      if (!res.ok) return null;
      return await res.text();
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchJson3(url, timeoutMs = 3000) {
    const text = await fetchText(url, timeoutMs);
    return text && isValidJson3(text) ? text : null;
  }

  function decodeXmlEntities(s) {
    return String(s || "")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&#39;/g, "'")
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)));
  }

  // YouTube's translated tracks usually only work as srv3 XML. Convert the
  // events to json3 so the content script can reuse its existing parser.
  function srv3ToJson3(xml) {
    if (!xml || /<html[\s>]/i.test(xml)) return null;
    const events = [];
    const re = /<p\b([^>]*)>([\s\S]*?)<\/p>/g;
    let m;
    while ((m = re.exec(xml)) !== null) {
      const attrs = m[1] || "";
      const inner = m[2] || "";
      const t = attrs.match(/\bt="(-?[\d.]+)"/);
      if (!t) continue;
      const d = attrs.match(/\bd="(-?[\d.]+)"/);
      const text = decodeXmlEntities(inner.replace(/<[^>]*>/g, " "))
        .replace(/\s+/g, " ")
        .trim();
      if (!text) continue;
      events.push({
        tStartMs: Math.round(parseFloat(t[1])),
        dDurationMs: d ? Math.round(parseFloat(d[1])) : 0,
        segs: [{ utf8: text }],
      });
    }
    return events.length > 0 ? JSON.stringify({ events }) : null;
  }

  async function fetchTranslatedSrv3(url, timeoutMs = 3000) {
    const text = await fetchText(url, timeoutMs);
    return text ? srv3ToJson3(text) : null;
  }

  // Prefer an existing Arabic caption track, otherwise ask YouTube for an
  // Arabic machine translation of the English track. This is much faster than
  // translating every sentence one by one.
  async function fetchArabicTranslation(tracks, sourceTrack) {
    const arabic = (tracks || []).filter((t) =>
      String(t.languageCode || "").toLowerCase().startsWith("ar")
    );
    const arabicTrack = arabic.find((t) => t.kind !== "asr") || arabic[0];
    if (arabicTrack) {
      const trackInfo = {
        languageCode: arabicTrack.languageCode,
        name: arabicTrack.name?.simpleText || "Arabic",
      };
      const json3 = await fetchJson3(withPot(withFmt(arabicTrack.baseUrl, "json3")));
      if (json3) return { json3, track: trackInfo };
      const srv3 = await fetchTranslatedSrv3(withPot(withQuery(arabicTrack.baseUrl, { fmt: "srv3" })));
      if (srv3) return { json3: srv3, track: trackInfo };
    }
    if (sourceTrack) {
      // YouTube's machine-translated track works best as srv3.
      const srv3Url = withPot(withQuery(sourceTrack.baseUrl, { tlang: "ar", fmt: "srv3" }));
      const fromSrv3 = await fetchTranslatedSrv3(srv3Url);
      if (fromSrv3) {
        return { json3: fromSrv3, track: { languageCode: "ar", name: "Arabic (YouTube)" } };
      }
      const json3Url = withPot(withQuery(sourceTrack.baseUrl, { tlang: "ar", fmt: "json3" }));
      const fromJson3 = await fetchJson3(json3Url);
      if (fromJson3) {
        return { json3: fromJson3, track: { languageCode: "ar", name: "Arabic (YouTube)" } };
      }
    }
    return null;
  }

  async function fetchArabicFromUrl(urlStr) {
    const srv3Url = withQuery(urlStr, { tlang: "ar", fmt: "srv3" });
    const fromSrv3 = await fetchTranslatedSrv3(srv3Url);
    if (fromSrv3) {
      return { json3: fromSrv3, track: { languageCode: "ar", name: "Arabic (YouTube)" } };
    }
    const json3Url = withQuery(urlStr, { tlang: "ar", fmt: "json3" });
    const json3 = await fetchJson3(json3Url);
    return json3 ? { json3, track: { languageCode: "ar", name: "Arabic (YouTube)" } } : null;
  }

  async function processCaptionTracks(tracks) {
    _captionTracks = tracks;
    const track = pickEnglishTrack(tracks);
    if (!track) {
      const msg = { type: MSG_TRACKS, payload: tracks };
      _cachedPayload = msg;
      window.postMessage(msg, "*");
      return;
    }

    const baseJson3Url = withPot(withFmt(track.baseUrl, "json3"));
    try {
      // Start the Arabic request in parallel with the original captions.
      const translatedPromise = fetchArabicTranslation(tracks, track).catch(() => null);
      const res = await rawFetch(baseJson3Url);
      const body = await res.text();

      if (res.ok && body && isValidJson3(body)) {
        const translated = await translatedPromise;
        const msg = {
          type: MSG_JSON3,
          payload: {
            json3: body,
            track: {
              languageCode: track.languageCode,
              name: track.name?.simpleText || track.languageCode,
            },
            translatedJson3: translated?.json3 || null,
            translatedTrack: translated?.track || null,
          },
        };
        _cachedPayload = msg;
        window.postMessage(msg, "*");
        return;
      }

      if (res.status === 429 && !_pot) {
        for (let i = 0; i < 12 && !_pot; i++) {
          await new Promise((r) => setTimeout(r, 350));
        }
        if (_pot) return processCaptionTracks(tracks);
      }

      const xmlUrl = withPot(track.baseUrl);
      const xmlRes = await rawFetch(xmlUrl);
      const xmlBody = await xmlRes.text();
      if (xmlRes.ok && xmlBody) {
        const msg = {
          type: MSG_XML,
          payload: {
            xml: xmlBody,
            track: {
              languageCode: track.languageCode,
              name: track.name?.simpleText || track.languageCode,
            },
          },
        };
        _cachedPayload = msg;
        window.postMessage(msg, "*");
        return;
      }

      window.postMessage({ type: MSG_TRACKS, payload: tracks }, "*");
    } catch {
      window.postMessage({ type: MSG_TRACKS, payload: tracks }, "*");
    }
  }

  function isInterceptableTimedtext(urlStr, text) {
    if (_handledCurrentVideo || !TIMEDTEXT_RE.test(urlStr) || !isValidJson3(text)) return false;
    try {
      const u = new URL(urlStr, location.href);
      const lang = (u.searchParams.get("lang") || "").toLowerCase();
      const tlang = u.searchParams.get("tlang");
      const fmt = (u.searchParams.get("fmt") || "").toLowerCase();
      const v = u.searchParams.get("v");
      const isEn = lang === "en" || lang.startsWith("en-") || lang === "en-orig";
      return fmt === "json3" && isEn && !tlang && (!_currentVideoId || !v || v === _currentVideoId);
    } catch {
      return false;
    }
  }

  async function handleInterceptedTimedtext(urlStr, text) {
    if (!isInterceptableTimedtext(urlStr, text)) return;
    _handledCurrentVideo = true;
    const translated = await fetchArabicFromUrl(urlStr);
    const msg = {
      type: MSG_JSON3,
      payload: {
        json3: text,
        track: { languageCode: "en", name: "YouTube timedtext English" },
        translatedJson3: translated?.json3 || null,
        translatedTrack: translated?.track || null,
      },
    };
    _cachedPayload = msg;
    window.postMessage(msg, "*");
  }

  async function fetchFreshPlayerTracks(videoId, retries = 2) {
    if (_fetchingPlayer) return;
    _fetchingPlayer = true;
    try {
      let waits = 0;
      while (!window.ytcfg && waits < 15) {
        await new Promise((r) => setTimeout(r, 300));
        waits++;
      }
      const cfg = window.ytcfg;
      if (!cfg?.get) return;

      const apiKey = cfg.get("INNERTUBE_API_KEY") || "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";
      const clientName = cfg.get("INNERTUBE_CLIENT_NAME") || "WEB";
      const clientVersion = cfg.get("INNERTUBE_CLIENT_VERSION") || "2.20260101.01.00";
      const sts = cfg.get("STS");

      const res = await rawFetch(`/youtubei/v1/player?key=${apiKey}&prettyPrint=false`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId,
          context: {
            client: { clientName, clientVersion, hl: "en", gl: "US" },
          },
          ...(sts
            ? { playbackContext: { contentPlaybackContext: { signatureTimestamp: sts } } }
            : {}),
        }),
      });

      if (!res.ok) return;
      const json = await res.json();
      const tracks = getTracksFromPlayer(json);
      if (!tracks) {
        if (retries > 0) {
          await new Promise((r) => setTimeout(r, 900));
          return fetchFreshPlayerTracks(videoId, retries - 1);
        }
        return;
      }
      _handledCurrentVideo = true;
      await processCaptionTracks(tracks);
    } catch {
      // Ignore network errors
    } finally {
      _fetchingPlayer = false;
    }
  }

  window.fetch = async function (...args) {
    const urlStr = typeof args[0] === "string" ? args[0] : args[0]?.url || "";
    if (TIMEDTEXT_RE.test(urlStr)) {
      try {
        _fullTimedtextUrl = urlStr;
        const u = new URL(urlStr, location.href);
        const pot = u.searchParams.get("pot");
        if (pot) _pot = pot;
      } catch {}
    }

    const response = await rawFetch.apply(this, args);

    if (PLAYER_RE.test(urlStr) && !_handledCurrentVideo) {
      response
        .clone()
        .json()
        .then((data) => {
          if (getPlayerVideoId(data) === _currentVideoId) {
            const tracks = getTracksFromPlayer(data);
            if (tracks) {
              _handledCurrentVideo = true;
              processCaptionTracks(tracks).catch(() => {});
            }
          }
        })
        .catch(() => {});
    }

    if (TIMEDTEXT_RE.test(urlStr) && !_handledCurrentVideo) {
      response
        .clone()
        .text()
        .then((txt) => handleInterceptedTimedtext(urlStr, txt))
        .catch(() => {});
    }

    return response;
  };

  try {
    const origOpen = XMLHttpRequest.prototype.open;
    const origSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (method, url, async, user, password) {
      this.__ara_url = String(url || "");
      return origOpen.call(this, method, url, async ?? true, user, password);
    };
    XMLHttpRequest.prototype.send = function (...args) {
      const urlStr = this.__ara_url;
      if (urlStr && (PLAYER_RE.test(urlStr) || TIMEDTEXT_RE.test(urlStr)) && !_handledCurrentVideo) {
        this.addEventListener("load", function () {
          try {
            if (TIMEDTEXT_RE.test(urlStr)) {
              handleInterceptedTimedtext(urlStr, this.responseText);
              return;
            }
            const data = JSON.parse(this.responseText);
            if (getPlayerVideoId(data) === _currentVideoId) {
              const tracks = getTracksFromPlayer(data);
              if (tracks) {
                _handledCurrentVideo = true;
                processCaptionTracks(tracks).catch(() => {});
              }
            }
          } catch {}
        });
      }
      return origSend.apply(this, args);
    };
  } catch {}

  function initForPage() {
    const vid = extractVideoId(location.href);
    if (!vid) return;
    if (vid === _currentVideoId && _handledCurrentVideo) return;
    _currentVideoId = vid;
    _handledCurrentVideo = false;
    _cachedPayload = null;
    fetchFreshPlayerTracks(vid).catch(() => {});
  }

  initForPage();

  document.addEventListener("yt-navigate-finish", () => {
    const vid = extractVideoId(location.href);
    if (vid === _currentVideoId && (_handledCurrentVideo || _fetchingPlayer)) return;
    _currentVideoId = null;
    _handledCurrentVideo = false;
    _cachedPayload = null;
    initForPage();
  });

  window.addEventListener("message", (event) => {
    if (event.source !== window || !event.data) return;
    const data = event.data;
    if (data.type === MSG_REQ_PLAYER) {
      if (_handledCurrentVideo && _cachedPayload) {
        window.postMessage(_cachedPayload, "*");
      } else {
        initForPage();
      }
    } else if (data.type === MSG_SET_LANG && data.lang) {
      _targetLang = data.lang;
    }
  });

  // Player timing loop
  let playerEl = null;
  let rafId = 0;
  let lastTick = 0;

  async function attachPlayerTiming() {
    for (let i = 0; i < 20; i++) {
      playerEl = document.getElementById("movie_player");
      if (playerEl && typeof playerEl.getCurrentTime === "function") {
        bindPlayerEvents();
        return;
      }
      await new Promise((r) => setTimeout(r, 350));
    }
  }

  function bindPlayerEvents() {
    try {
      playerEl.addEventListener("onStateChange", (state) => {
        window.postMessage({ type: "__ARA_TIMING__", ps: state }, "*");
        if (state === 1) startTimingLoop();
        else stopTimingLoop();
      });
      if (typeof playerEl.getPlayerState === "function" && playerEl.getPlayerState() === 1) {
        startTimingLoop();
      }
    } catch {}
  }

  function startTimingLoop() {
    if (rafId) return;
    const step = () => {
      const now = performance.now();
      if (now - lastTick >= 30) {
        lastTick = now;
        try {
          window.postMessage(
            {
              type: "__ARA_TIMING__",
              t: playerEl.getCurrentTime(),
              ps: playerEl.getPlayerState(),
            },
            "*"
          );
        } catch {}
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
  }

  function stopTimingLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  attachPlayerTiming();
})();