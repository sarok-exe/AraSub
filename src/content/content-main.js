(function () {
  "use strict";
  if (window.__ARA_MAIN__) return;
  window.__ARA_MAIN__ = true;

  const F_PLAYER = /\/youtubei\/v1\/player/;
  const F_TIMED = /\/api\/timedtext/;
  const F_PANEL = /\/youtubei\/v1\/get_panel/;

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
  let panelWaiter = null;
  let panelLang = "und";
  let panelTrackName = "Transcript";
  let currentTrack = null;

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
      if (Array.isArray(t) && t.length > 0) {
        const usable = t.filter((track) => {
          const base = String(track?.baseUrl || "");
          return /^https?:\/\//i.test(base) || /^\/api\/timedtext/i.test(base) || /timedtext/i.test(base);
        });
        if (usable.length > 0) return usable;
      }
    } catch {}
    return null;
  }

  function pickOriginalTrack(tracks) {
    if (!tracks || tracks.length === 0) return null;
    const manual = tracks.filter((t) => t.kind !== "asr" && !t.vssId?.startsWith("a."));
    const englishManual = manual.find((t) => t.languageCode === "en");
    if (englishManual) return englishManual;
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

  function parseTimestampToSeconds(value) {
    const parts = String(value || "").split(":").map((p) => Number(p.trim()));
    if (!parts.length || parts.some((n) => !Number.isFinite(n))) return null;
    return parts.reduce((acc, n) => acc * 60 + n, 0);
  }

  function extractPanelSegments(json) {
    const out = [];
    const seen = new WeakSet();
    const walk = (node) => {
      if (!node || typeof node !== "object" || seen.has(node)) return;
      seen.add(node);
      if (Array.isArray(node)) {
        node.forEach(walk);
        return;
      }
      if (node.transcriptSegmentViewModel) out.push(node.transcriptSegmentViewModel);
      Object.values(node).forEach((v) => {
        if (v && typeof v === "object") walk(v);
      });
    };
    walk(json);
    return out;
  }

  function segmentsToJson3(segments) {
    const rows = [];
    for (const seg of segments) {
      const text = String(seg?.simpleText || seg?.text || "").replace(/\s+/g, " ").trim();
      const start = parseTimestampToSeconds(seg?.timestamp || seg?.timestampA11yLabel || "");
      if (!text || start === null) continue;
      rows.push({ startMs: Math.round(start * 1000), text });
    }
    rows.sort((a, b) => a.startMs - b.startMs);
    const events = rows.map((row, i) => {
      const next = rows[i + 1]?.startMs;
      const duration = next && next > row.startMs ? Math.min(next - row.startMs, 15000) : 5000;
      return {
        tStartMs: row.startMs,
        dDurationMs: Math.max(500, duration),
        segs: [{ utf8: row.text }],
      };
    });
    return { events };
  }

  function postPanelSegments(segments) {
    if (!videoId || !Array.isArray(segments) || segments.length === 0) return false;
    const json3 = segmentsToJson3(segments);
    if (!json3.events.length) return false;
    const payload = {
      json3: JSON.stringify(json3),
      sourceLang: String(currentTrack?.languageCode || panelLang || "und").replace(/-orig$/, ""),
      trackName: currentTrack?.name?.simpleText || currentTrack?.name || panelTrackName,
    };
    lastPostedPayload = payload;
    post(MSG.SUBTITLE_JSON3, payload);
    if (panelWaiter) {
      const done = panelWaiter;
      panelWaiter = null;
      done(payload);
    }
    return true;
  }

  function walkDom(root, visit) {
    if (!root) return;
    visit(root);
    const nodes = root.querySelectorAll ? root.querySelectorAll("*") : [];
    nodes.forEach((el) => {
      visit(el);
      if (el.shadowRoot) walkDom(el.shadowRoot, visit);
    });
  }

  function scrapePanelDom() {
    const segments = [];
    walkDom(document, (el) => {
      if (!el || !el.classList) return;
      const isNew = el.classList.contains("transcript-segment-view-model") ||
        el.classList.contains("ytwTranscriptSegmentViewModel") ||
        el.classList.contains("ytwTranscriptSegmentViewModelHost") ||
        String(el.tagName || "").toLowerCase() === "transcript-segment-view-model";
      const isClassic = String(el.tagName || "").toLowerCase() === "ytd-transcript-segment-renderer";
      if (!isNew && !isClassic) return;
      const tsEl = el.querySelector(".ytwTranscriptSegmentViewModelTimestamp, .timestamp, #timestamp");
      const a11yEl = el.querySelector(".ytwTranscriptSegmentViewModelTimestampA11yLabel");
      const textEl = el.querySelector('span.ytAttributedStringHost, span[role="text"], .segment-text, #content');
      const timestamp = tsEl?.textContent?.trim() || el.getAttribute?.("data-timestamp") || "";
      let text = textEl?.textContent?.trim() || "";
      if (!text) {
        text = String(el.textContent || "")
          .replace(tsEl?.textContent || "", "")
          .replace(a11yEl?.textContent || "", "")
          .replace(/\s+/g, " ")
          .trim();
      }
      if (timestamp && text) {
        segments.push({ timestamp, simpleText: text });
      }
    });
    return segments;
  }

  function clickTranscriptPanel() {
    const buttons = [];
    walkDom(document, (el) => {
      const tag = String(el.tagName || "").toLowerCase();
      if (tag === "button" || el.getAttribute?.("role") === "button") buttons.push(el);
    });
    const labelOf = (el) => ((el.textContent || "") + " " + (el.getAttribute?.("aria-label") || "")).trim();
    const more = buttons.find((el) => /^(more|\.\.\.more|show more)$/i.test(labelOf(el)) || /expand description/i.test(labelOf(el)));
    if (more) more.click();
    const show = buttons.find((el) => /show transcript/i.test(labelOf(el)) ||
      (/transcript/i.test(labelOf(el)) && /chip|tab/i.test(el.getAttribute?.("role") || "")));
    if (show) show.click();
    return Boolean(show);
  }

  function waitForPanel(track, timeoutMs = 9000) {
    panelLang = String(track?.languageCode || "und").replace(/-orig$/, "");
    panelTrackName = track?.name?.simpleText || track?.name || panelLang;
    return new Promise((resolve) => {
      let settled = false;
      const finish = (payload) => {
        if (settled) return;
        settled = true;
        clearInterval(poll);
        clearTimeout(timer);
        panelWaiter = null;
        resolve(payload);
      };
      panelWaiter = finish;
      let clicks = 0;
      const poll = setInterval(() => {
        const segments = scrapePanelDom();
        console.log("[AraSub] panel poll", segments.length, clicks);
        if (postPanelSegments(segments)) {
          finish(lastPostedPayload);
          return;
        }
        if (clicks < 12) {
          clickTranscriptPanel();
          clicks += 1;
        }
      }, 500);
      const timer = setTimeout(() => {
        console.log("[AraSub] panel timeout");
        finish(null);
      }, timeoutMs);
      clickTranscriptPanel();
    });
  }

  async function loadTrack(track) {
    try {
      const url = json3Url(track.baseUrl);
      console.log("[AraSub] timedtext try", url.slice(0, 120), "base", String(track.baseUrl || "").slice(0, 120));
      const res = await fetch(url, { credentials: "include", signal: AbortSignal.timeout(5000) });
      const text = await res.text();
      if (res.ok && text.trim().startsWith("{")) {
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed.events) && parsed.events.length) return parsed;
      }
    } catch (e) {
      console.warn("[AraSub] timedtext failed:", e?.message);
    }
    console.log("[AraSub] panel fallback start");
    const panelPayload = await waitForPanel(track);
    console.log("[AraSub] panel fallback done", Boolean(panelPayload));
    if (panelPayload) return JSON.parse(panelPayload.json3);
    throw new Error("captions unavailable");
  }

  async function init(tracks) {
    if (busy) return;
    busy = true;
    try {
      const track = pickOriginalTrack(tracks);
      currentTrack = track;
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
      if (url && F_PLAYER.test(url) && !busy && !lastPostedPayload) {
        const clone = res.clone();
        clone.json().then((j) => {
          const tracks = extractTracks(j);
          if (tracks) init(tracks);
        }).catch(() => {});
      } else if (url && F_PANEL.test(url) && res.ok) {
        const clone = res.clone();
        clone.json().then((j) => {
          const segments = extractPanelSegments(j);
          if (segments.length) postPanelSegments(segments);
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
    if (u && (((!busy && !lastPostedPayload) && (F_PLAYER.test(u) || F_TIMED.test(u))) || F_PANEL.test(u))) {
      this.addEventListener("load", function () {
        try {
          if (F_PLAYER.test(u) && !busy) {
            const j = JSON.parse(this.responseText);
            const tracks = extractTracks(j);
            if (tracks) init(tracks);
          } else if (F_PANEL.test(u)) {
            const j = JSON.parse(this.responseText);
            const segments = extractPanelSegments(j);
            if (segments.length) postPanelSegments(segments);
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
    const initialTracks = extractTracks(window.ytInitialPlayerResponse);
    if (initialTracks) init(initialTracks);
    const probe = (n = 0) => {
      if (lastPostedPayload || n > 60) return;
      const initial = extractTracks(window.ytInitialPlayerResponse);
      if (initial) {
        init(initial);
        return;
      }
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
          .then((j) => {
            const t = j && extractTracks(j);
            if (t) init(t);
            else setTimeout(() => probe(n + 1), 500);
          })
          .catch(() => setTimeout(() => probe(n + 1), 500));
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
