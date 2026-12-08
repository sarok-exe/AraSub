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
  const MSG_RETRY = "__ARA_RETRY_CAPTIONS__";
  const MSG_STATUS = "__ARA_STATUS__";
  const MSG_ACK = "__ARA_ACK__";
  const DEFAULT_API_KEY = "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";

  let _targetLang = "ar";
  let _handledCurrentVideo = false;
  let _sourceIsArabic = false;
  let _postedVideoId = null;
  let _ackedVideoId = null;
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

  const ARABIC_LANG_RE = /^ar(?:[-_]|$)/;

  function normalizeLangCode(code) {
    return String(code || "").trim().toLowerCase().replace(/_/g, "-");
  }

  // Arabic covers every dialect (ar-EG, ar-IQ, ar-MA, ...); they all begin with "ar".
  function isArabicLang(code) {
    return ARABIC_LANG_RE.test(normalizeLangCode(code));
  }

  function getDefaultAudioLanguage(data) {
    try {
      const c = data?.captions?.playerCaptionsTracklistRenderer;
      const idx = c?.defaultAudioTrackIndex;
      const audioTrack =
        Array.isArray(c?.audioTracks) && Number.isInteger(idx) ? c.audioTracks[idx] : null;
      const idLang = String(audioTrack?.audioTrackId || "").split(".")[0];
      return (
        normalizeLangCode(idLang) ||
        normalizeLangCode(data?.videoDetails?.defaultAudioLanguage) ||
        normalizeLangCode(data?.microformat?.playerMicroformatRenderer?.defaultAudioLanguage)
      );
    } catch {
      return "";
    }
  }

  // Decides whether the video's own language is Arabic. The default audio
  // language is authoritative; caption tracks are the fallback when YouTube
  // does not expose audio metadata.
  function hasArabicSource(data, tracks) {
    const audioLang = getDefaultAudioLanguage(data);
    if (audioLang) return isArabicLang(audioLang);

    const list = Array.isArray(tracks) ? tracks : [];
    if (!list.length) return false;
    const asr = list.filter(
      (t) => t.kind === "asr" || String(t.vssId || "").startsWith("a.")
    );
    const source = asr.length ? asr : list;
    return source.every((t) => isArabicLang(t.languageCode));
  }

  const ARABIC_SCRIPT_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g;
  const LETTER_RE = /[A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF\u0600-\u06FF\u0900-\u097F\u0E00-\u0E7F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/g;

  function looksLikeArabicText(text) {
    const s = String(text || "");
    if (!s) return false;
    const arabic = (s.match(ARABIC_SCRIPT_RE) || []).length;
    const letters = (s.match(LETTER_RE) || []).length;
    return arabic >= 4 && arabic / Math.max(1, letters) >= 0.5;
  }

  function json3ToPlainText(json3) {
    try {
      const parsed = JSON.parse(json3);
      return (parsed?.events || [])
        .map((ev) => (ev.segs || []).map((seg) => seg.utf8 || "").join(""))
        .join(" ")
        .trim();
    } catch {
      return "";
    }
  }

  function markArabicSource() {
    _handledCurrentVideo = true;
    _sourceIsArabic = true;
    const msg = { type: MSG_STATUS, status: "arabic_source" };
    _cachedPayload = msg;
    window.postMessage(msg, "*");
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

  // YouTube embeds the first player response in the page. It is the most
  // reliable source on a fresh page load (the page itself may not issue a
  // player request we can intercept).
  function getEmbeddedPlayerData(videoId) {
    try {
      const data = window.ytInitialPlayerResponse;
      if (data && videoId && getPlayerVideoId(data) === videoId) return data;
    } catch {}
    return null;
  }

  async function waitForEmbeddedPlayer(videoId, timeoutMs = 2000) {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const data = getEmbeddedPlayerData(videoId);
      if (data || Date.now() >= deadline) return data;
      await new Promise((r) => setTimeout(r, 200));
    }
  }

  function hasArabicEmbeddedSource(videoId) {
    const data = getEmbeddedPlayerData(videoId);
    return !!(data && hasArabicSource(data, getTracksFromPlayer(data)));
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

  function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    return rawFetch(url, { ...options, signal: controller.signal }).finally(() =>
      clearTimeout(timer)
    );
  }

  function promiseWithTimeout(promise, timeoutMs) {
    return Promise.race([
      promise,
      new Promise((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ]);
  }

  // /api/timedtext is often rate-limited (HTTP 429) for extension traffic.
  // YouTube's own transcript panel uses the get_panel Innertube endpoint,
  // which is not affected by that limit and returns the full transcript.
  function buildPanelParams(videoId) {
    const idBytes = Array.from(String(videoId)).map((c) => c.charCodeAt(0));
    const bytes = [0xaa, 0x09, 0x0f, 0x0a, 0x0b, ...idBytes, 0x18, 0x01];
    return btoa(String.fromCharCode(...bytes));
  }

  function panelTimestampToSeconds(value) {
    const parts = String(value || "").trim().split(":").map(Number);
    if (!parts.length || parts.some((n) => !Number.isFinite(n))) return 0;
    return parts.reduce((total, n) => total * 60 + n, 0);
  }

  function extractPanelSegments(json) {
    const found = [];
    const walk = (node) => {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) {
        for (const item of node) walk(item);
        return;
      }
      const vm = node.transcriptSegmentViewModel;
      if (vm) {
        const runs = Array.isArray(vm.snippet?.runs)
          ? vm.snippet.runs.map((r) => r.text || "").join("")
          : "";
        const text = String(vm.simpleText || runs || "").replace(/\s+/g, " ").trim();
        if (text) found.push({ start: panelTimestampToSeconds(vm.timestamp), text });
      }
      const renderer = node.transcriptSegmentRenderer;
      if (renderer) {
        const runs = Array.isArray(renderer.snippet?.runs)
          ? renderer.snippet.runs.map((r) => r.text || "").join("")
          : "";
        const text = String(runs || renderer.snippet?.simpleText || "")
          .replace(/\s+/g, " ")
          .trim();
        if (text) found.push({ start: panelTimestampToSeconds(renderer.startTimeText?.simpleText), text });
      }
      for (const value of Object.values(node)) walk(value);
    };
    walk(json);

    const segments = [];
    for (const seg of found) {
      const prev = segments[segments.length - 1];
      if (prev && prev.text === seg.text && Math.abs(prev.start - seg.start) < 0.001) continue;
      segments.push(seg);
    }
    return segments;
  }

  function panelToJson3(segments) {
    if (!segments.length) return null;
    const events = segments.map((seg, i) => {
      const next = segments[i + 1];
      let duration = next ? next.start - seg.start : 5;
      if (!(duration > 0)) duration = 5;
      duration = Math.max(0.8, Math.min(duration, 8));
      return {
        tStartMs: Math.round(seg.start * 1000),
        dDurationMs: Math.round(duration * 1000),
        segs: [{ utf8: seg.text }],
      };
    });
    return JSON.stringify({ events });
  }

  async function fetchPanelTranscript(videoId) {
    if (!videoId) return null;
    const cfg = window.ytcfg;
    const getCfg = (key) => {
      try {
        return cfg?.get?.(key);
      } catch {
        return null;
      }
    };
    const apiKey = getCfg("INNERTUBE_API_KEY") || DEFAULT_API_KEY;
    const clientVersion = getCfg("INNERTUBE_CLIENT_VERSION") || "2.20260101.01.00";
    const context = getCfg("INNERTUBE_CONTEXT") || {};
    const visitorData =
      getCfg("VISITOR_DATA") || context?.client?.visitorData || "";
    const hl = getCfg("HL") || context?.client?.hl || "en";
    const gl = getCfg("GL") || context?.client?.gl || "US";

    const headers = {
      "Content-Type": "application/json",
      "X-Youtube-Client-Name": "1",
      "X-Youtube-Client-Version": clientVersion,
    };
    if (visitorData) headers["X-Goog-Visitor-Id"] = visitorData;

    const body = {
      context: {
        client: {
          clientName: "WEB",
          clientVersion,
          hl,
          gl,
          ...(visitorData ? { visitorData } : {}),
        },
      },
      panelId: "PAmodern_transcript_view",
      params: buildPanelParams(videoId),
    };

    try {
      const res = await fetchWithTimeout(
        `/youtubei/v1/get_panel?key=${encodeURIComponent(apiKey)}&prettyPrint=false`,
        { method: "POST", headers, body: JSON.stringify(body) },
        8000
      );
      if (!res.ok) return null;
      const json = await res.json();
      return panelToJson3(extractPanelSegments(json));
    } catch {
      return null;
    }
  }

  function postJson3(json3, track, translated, videoId, force = false) {
    const payloadVideoId = videoId || _currentVideoId || extractVideoId(location.href);
    // Several caption sources (page interception, player request, transcript
    // panel) can resolve for the same video. Only the first one should be
    // rendered and translated.
    if (!force && _postedVideoId === payloadVideoId) return;
    if (!force && hasArabicEmbeddedSource(payloadVideoId)) {
      _postedVideoId = payloadVideoId;
      markArabicSource();
      return;
    }
    _postedVideoId = payloadVideoId;
    _handledCurrentVideo = true;
    const msg = {
      type: MSG_JSON3,
      payload: {
        json3,
        track: { ...track, videoId: payloadVideoId },
        translatedJson3: translated?.json3 || null,
        translatedTrack: translated?.track || null,
      },
    };
    _cachedPayload = msg;
    window.postMessage(msg, "*");
  }

  async function retryPanelTranscript(videoId) {
    if (_sourceIsArabic) {
      markArabicSource();
      return;
    }
    for (let i = 0; i < 3; i++) {
      const panel = await fetchPanelTranscript(videoId);
      if (panel) {
        if (looksLikeArabicText(json3ToPlainText(panel))) {
          markArabicSource();
          return;
        }
        _handledCurrentVideo = true;
        postJson3(panel, { languageCode: "en", name: "YouTube transcript" }, null, videoId);
        return;
      }
      await new Promise((r) => setTimeout(r, 800 * (i + 1)));
    }
    window.postMessage({ type: MSG_STATUS, status: "captions_unavailable" }, "*");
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

  let _processingVideoId = null;

  async function processCaptionTracks(tracks, meta) {
    const videoId = _currentVideoId;
    if (_processingVideoId === videoId) return;
    _processingVideoId = videoId;
    try {
      return await _processCaptionTracks(tracks, videoId, meta);
    } finally {
      if (_processingVideoId === videoId) _processingVideoId = null;
    }
  }

  async function _processCaptionTracks(tracks, videoId, meta) {
    _captionTracks = tracks;
    const embedded = getEmbeddedPlayerData(videoId);
    if (embedded && hasArabicSource(embedded, getTracksFromPlayer(embedded))) {
      markArabicSource();
      return;
    }
    if (hasArabicSource(meta, tracks)) {
      markArabicSource();
      return;
    }
    const track = pickEnglishTrack(tracks);
    if (!track) {
      const panel = await fetchPanelTranscript(videoId);
      if (panel) {
        if (looksLikeArabicText(json3ToPlainText(panel))) {
          markArabicSource();
          return;
        }
        _handledCurrentVideo = true;
        postJson3(panel, { languageCode: "en", name: "YouTube transcript" }, null, videoId);
        return;
      }
      const msg = { type: MSG_TRACKS, payload: tracks };
      _cachedPayload = msg;
      window.postMessage(msg, "*");
      return;
    }

    const trackInfo = {
      languageCode: track.languageCode,
      name: track.name?.simpleText || track.languageCode,
    };
    const baseJson3Url = withPot(withFmt(track.baseUrl, "json3"));
    try {
      // Start the Arabic request in parallel with the original captions.
      const translatedPromise = fetchArabicTranslation(tracks, track).catch(() => null);
      const res = await fetchWithTimeout(baseJson3Url, {}, 8000);
      const body = res ? await res.text() : "";

      if (res?.ok && body && isValidJson3(body)) {
        postJson3(body, trackInfo, await translatedPromise, videoId);
        return;
      }

      // timedtext is blocked/rate-limited: use the transcript panel instead.
      // This is the same source YouTube's own transcript UI uses.
      const panel = await fetchPanelTranscript(videoId);
      if (panel) {
        postJson3(
          panel,
          { languageCode: "en", name: "YouTube transcript" },
          await promiseWithTimeout(translatedPromise, 2000),
          videoId
        );
        return;
      }

      if (res?.status === 429 && !_pot) {
        for (let i = 0; i < 4 && !_pot; i++) {
          await new Promise((r) => setTimeout(r, 350));
        }
        if (_pot) return _processCaptionTracks(tracks, videoId, meta);
      }

      const xmlUrl = withPot(track.baseUrl);
      const xmlRes = await fetchWithTimeout(xmlUrl, {}, 8000);
      const xmlBody = xmlRes ? await xmlRes.text() : "";
      if (xmlRes?.ok && xmlBody) {
        const msg = {
          type: MSG_XML,
          payload: {
            xml: xmlBody,
            track: { ...trackInfo, videoId },
          },
        };
        _cachedPayload = msg;
        window.postMessage(msg, "*");
        return;
      }

      window.postMessage({ type: MSG_TRACKS, payload: tracks }, "*");
    } catch {
      const panel = await fetchPanelTranscript(videoId).catch(() => null);
      if (panel) {
        postJson3(panel, { languageCode: "en", name: "YouTube transcript" }, null, videoId);
        return;
      }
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
    const videoId = _currentVideoId || extractVideoId(location.href);
    if (hasArabicEmbeddedSource(videoId)) {
      _postedVideoId = videoId;
      markArabicSource();
      return;
    }
    _handledCurrentVideo = true;
    const translated = await fetchArabicFromUrl(urlStr);
    const msg = {
      type: MSG_JSON3,
      payload: {
        json3: text,
        track: {
          languageCode: "en",
          name: "YouTube timedtext English",
          videoId: _currentVideoId || extractVideoId(location.href),
        },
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
      const embedded = await waitForEmbeddedPlayer(videoId);
      if (embedded) {
        const embeddedTracks = getTracksFromPlayer(embedded);
        if (hasArabicSource(embedded, embeddedTracks)) {
          markArabicSource();
          return;
        }
        if (embeddedTracks) {
          await processCaptionTracks(embeddedTracks, embedded);
          return;
        }
      }
      const cfg = window.ytcfg;
      if (!cfg?.get) {
        const panel = await fetchPanelTranscript(videoId);
        if (panel) {
          if (looksLikeArabicText(json3ToPlainText(panel))) {
            markArabicSource();
            return;
          }
          postJson3(panel, { languageCode: "en", name: "YouTube transcript" }, null, videoId);
        }
        return;
      }

      const apiKey = cfg.get("INNERTUBE_API_KEY") || DEFAULT_API_KEY;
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
      if (hasArabicSource(json, tracks)) {
        markArabicSource();
        return;
      }
      if (!tracks) {
        const panel = await fetchPanelTranscript(videoId);
        if (panel) {
          if (looksLikeArabicText(json3ToPlainText(panel))) {
            markArabicSource();
            return;
          }
          _handledCurrentVideo = true;
          postJson3(panel, { languageCode: "en", name: "YouTube transcript" }, null, videoId);
          return;
        }
        if (retries > 0) {
          await new Promise((r) => setTimeout(r, 900));
          return fetchFreshPlayerTracks(videoId, retries - 1);
        }
        return;
      }
      _handledCurrentVideo = true;
      await processCaptionTracks(tracks, json);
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
            if (hasArabicSource(data, tracks)) {
              markArabicSource();
              return;
            }
            if (tracks) {
              _handledCurrentVideo = true;
              processCaptionTracks(tracks, data).catch(() => {});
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
              if (hasArabicSource(data, tracks)) {
                markArabicSource();
                return;
              }
              if (tracks) {
                _handledCurrentVideo = true;
                processCaptionTracks(tracks, data).catch(() => {});
              }
            }
          } catch {}
        });
      }
      return origSend.apply(this, args);
    };
  } catch {}

  function resetCaptionState() {
    _handledCurrentVideo = false;
    _sourceIsArabic = false;
    _postedVideoId = null;
    _ackedVideoId = null;
    _cachedPayload = null;
    _captionTracks = null;
    _fullTimedtextUrl = null;
    _pot = null;
    _processingVideoId = null;
  }

  function initForPage() {
    const vid = extractVideoId(location.href);
    if (!vid) return;
    if (vid === _currentVideoId && (_handledCurrentVideo || _fetchingPlayer)) return;
    _currentVideoId = vid;
    resetCaptionState();
    fetchFreshPlayerTracks(vid).catch(() => {});
  }

  initForPage();

  document.addEventListener("yt-navigate-finish", () => {
    const vid = extractVideoId(location.href);
    if (vid === _currentVideoId && (_handledCurrentVideo || _fetchingPlayer)) return;
    _currentVideoId = null;
    resetCaptionState();
    initForPage();
  });

  window.addEventListener("message", (event) => {
    if (event.source !== window || !event.data) return;
    const data = event.data;
    if (data.type === MSG_REQ_PLAYER) {
      if (_handledCurrentVideo && _cachedPayload) {
        if (_ackedVideoId !== _currentVideoId) window.postMessage(_cachedPayload, "*");
      } else {
        initForPage();
      }
    } else if (data.type === MSG_ACK) {
      if (data.videoId) _ackedVideoId = data.videoId;
    } else if (data.type === MSG_SET_LANG && data.lang) {
      _targetLang = data.lang;
    } else if (data.type === MSG_RETRY) {
      const vid = _currentVideoId || extractVideoId(location.href);
      if (vid) retryPanelTranscript(vid).catch(() => {});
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