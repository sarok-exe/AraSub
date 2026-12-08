function escapeHtml(t) {
  return String(t ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function pad(n) {
  return String(n).padStart(2, "0");
}

function formatTime(t) {
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t % 1) * 1000);
  return `${pad(h)}:${pad(m)}:${pad(s)},${String(ms).padStart(3, "0")}`;
}

function toSRT(cues, content) {
  let out = "";
  let idx = 1;
  for (const c of cues) {
    const end = c.start + c.duration;
    out += `${idx}\n${formatTime(c.start)} --> ${formatTime(end)}\n`;
    if (content === "en") {
      out += c.text || "";
    } else if (content === "ar") {
      out += c.translatedText || "";
    } else {
      out += `${c.text || ""}\n${c.translatedText || ""}`.trim();
    }
    out += "\n\n";
    idx++;
  }
  return out;
}

async function handleDownload(mode) {
  const st = document.getElementById("download-status");
  const buttons = document.querySelectorAll(".download-btn");
  if (!st) return;

  st.className = "download-status";
  st.textContent = "Preparing subtitles...";
  buttons.forEach((b) => (b.disabled = true));

  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = tabs?.[0];
    if (!tab || !tab.url || !tab.url.includes("youtube.com")) {
      st.textContent = "Open a YouTube video first.";
      st.classList.add("error");
      return;
    }

    const resp = await chrome.tabs.sendMessage(tab.id, { type: "GET_SUBTITLES" });
    if (!resp?.success || !Array.isArray(resp.data) || resp.data.length === 0) {
      st.textContent = "No subtitle data available for this video.";
      st.classList.add("error");
      return;
    }

    const translatedCount = resp.data.filter((c) => (c.translatedText || "").trim()).length;
    if (translatedCount === 0) {
      st.textContent = "Arabic is still loading. Try again in a moment.";
      st.classList.add("error");
      return;
    }
    if (mode === "ar" && translatedCount < resp.data.length * 0.95) {
      const pct = Math.round((translatedCount / resp.data.length) * 100);
      st.textContent = `Arabic is still loading (${pct}%). Try again in a moment.`;
      st.classList.add("error");
      return;
    }

    const content = toSRT(resp.data, mode);
    const suffix = mode === "ar" ? "arabic" : "bilingual";
    const filename = `AraSub_${resp.videoId || "subtitles"}_${suffix}.srt`;
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);

    st.textContent = `Downloaded: ${filename}`;
    st.classList.add("success");
  } catch (err) {
    st.textContent = `Error: ${err?.message || "Could not download"}`;
    st.classList.add("error");
  } finally {
    buttons.forEach((b) => (b.disabled = false));
  }
}

function renderContent(status, progress) {
  switch (status) {
    case "not_video_page":
      return `
        <div class="card">
          <div class="state">
            <div class="icon">▶</div>
            <p class="text">Open a YouTube video</p>
            <p class="hint">Arabic subtitles appear automatically while the video plays.</p>
            <button class="btn btn-primary" id="btn-open-youtube" style="margin-top:14px">Open YouTube</button>
          </div>
        </div>`;
    case "captions_blocked":
      return `
        <div class="card">
          <div class="state">
            <div class="icon pulse">⏳</div>
            <p class="text">Fetching captions…</p>
            <p class="hint">YouTube is rate-limiting the direct request. AraSub is switching to the transcript source automatically.</p>
            <button class="btn btn-secondary" id="btn-retry-captions" style="margin-top:14px">Retry now</button>
          </div>
        </div>`;
    case "captions_unavailable":
      return `
        <div class="card">
          <div class="state">
            <div class="icon pulse">🔄</div>
            <p class="text">YouTube blocked the caption request</p>
            <p class="hint">Reload the video (F5), or retry here. AraSub will read the captions from YouTube's transcript source.</p>
            <button class="btn btn-primary" id="btn-retry-captions" style="margin-top:14px">Retry captions</button>
          </div>
        </div>`;
    case "no_subtitle":
      return `
        <div class="card">
          <div class="state">
            <div class="icon">⚠</div>
            <p class="text">No captions found</p>
            <p class="hint">This video has no CC or auto-generated subtitles. If it does, reload the video (F5) once.</p>
            <button class="btn btn-secondary" id="btn-retry-captions" style="margin-top:14px">Retry captions</button>
          </div>
        </div>`;
    case "arabic_source":
      return `
        <div class="card">
          <div class="state">
            <div class="icon">🇸🇦</div>
            <p class="text">This video is already in Arabic</p>
            <p class="hint">AraSub skips Arabic-language videos and Arabic subtitle tracks, including regional dialects such as Egyptian, Iraqi and Moroccan.</p>
          </div>
        </div>`;
    case "translating": {
      const p = Math.max(0, Math.min(100, progress ?? 0));
      return `
        <div class="card">
          <div class="state" style="padding-bottom:6px">
            <div class="icon pulse">🌐</div>
            <p class="text">Translating to Arabic</p>
            <p class="hint">Sentences are shown as soon as each one is ready.</p>
          </div>
          <div class="progress-track"><div class="progress-bar" style="width:${p}%"></div></div>
          <div class="progress-label" style="text-align:center">${p}%</div>
        </div>`;
    }
    case "ready":
      return `
        <div class="card">
          <div class="state" style="padding:8px 0 14px">
            <div class="icon pop">✓</div>
            <p class="text" style="color:#34d399">Arabic subtitles ready</p>
            <p class="hint">Live translation is active on the video.</p>
          </div>
          <button class="btn btn-primary download-btn" data-mode="ar">Download Arabic SRT</button>
          <button class="btn btn-secondary download-btn" data-mode="both">Download English + Arabic</button>
          <div class="download-status" id="download-status"></div>
        </div>`;
    default:
      return `<div class="card"><div class="state"><p class="text">${escapeHtml(status)}</p></div></div>`;
  }
}

const toast = document.getElementById("toast");
const main = document.getElementById("main-content");

function showToast(msg = "✓ Saved", isError = false) {
  if (!toast) return;
  toast.textContent = msg;
  toast.className = `save-toast${isError ? " error" : ""}`;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 1100);
}

function saveSetting(key, val) {
  chrome.storage.local.set({ [key]: val }).catch(() => {});
  showToast("✓ Saved");
}

function notifyStyleChange() {
  chrome.tabs.query({ url: "*://www.youtube.com/*" }, (tabs) => {
    for (const tab of tabs) {
      chrome.tabs.sendMessage(tab.id, { type: "STYLE_CHANGED" }).catch(() => {});
    }
  });
}

function bindContentActions() {
  document.getElementById("btn-open-youtube")?.addEventListener("click", () => {
    chrome.tabs.create({ url: "https://www.youtube.com" });
  });
  document.getElementById("btn-retry-captions")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = "Retrying…";
    try {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const tab = tabs?.[0];
      if (tab?.id) await chrome.tabs.sendMessage(tab.id, { type: "RETRY_CAPTIONS" });
    } catch {}
    setTimeout(() => {
      if (btn.isConnected) {
        btn.disabled = false;
        btn.textContent = "Retry captions";
      }
    }, 1200);
  });
  document.querySelectorAll(".download-btn").forEach((btn) => {
    btn.addEventListener("click", () => handleDownload(btn.dataset.mode || "ar"));
  });
}

let lastRenderedStatus = null;

function render(status, progress) {
  if (!main) return;
  if (status === "translating" && lastRenderedStatus === "translating") {
    const bar = main.querySelector(".progress-bar");
    const label = main.querySelector(".progress-label");
    if (bar && label) {
      const p = Math.max(0, Math.min(100, progress ?? 0));
      bar.style.width = `${p}%`;
      label.textContent = `${p}%`;
      return;
    }
  }
  lastRenderedStatus = status;
  main.innerHTML = renderContent(status, progress);
  bindContentActions();
}

function setupSlider(id, displayId, settingKey, formatFn) {
  const slider = document.getElementById(id);
  const display = document.getElementById(displayId);
  if (!slider || !display) return;
  chrome.storage.local.get(settingKey, (r) => {
    const val = r[settingKey] ?? slider.value;
    slider.value = val;
    display.textContent = formatFn ? formatFn(val) : val;
  });
  slider.addEventListener("input", () => {
    const val = slider.value;
    display.textContent = formatFn ? formatFn(val) : val;
    saveSetting(settingKey, parseFloat(val));
    notifyStyleChange();
  });
}

(function initPopup() {
  const verEl = document.getElementById("version");
  if (verEl) verEl.textContent = `v${chrome.runtime.getManifest().version || "1.4.5"}`;

  // Arabic is the only target language in this simple build.
  chrome.storage.sync.set({ targetLanguage: "ar" }).catch(() => {});

  setupSlider("fontSize", "sizeDisplay", "subtitleFontSize", (v) => `${v}px`);
  setupSlider("sub-position", "positionDisplay", "subPosition", (v) => `${v}px`);

  chrome.storage.local.get("subtitleStatus", (r) => {
    const st = typeof r.subtitleStatus === "object" ? r.subtitleStatus?.status : r.subtitleStatus || "not_video_page";
    const pr = typeof r.subtitleStatus === "object" ? r.subtitleStatus?.progress : undefined;
    render(st, pr);
  });
})();

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.subtitleStatus) {
    const val = changes.subtitleStatus.newValue;
    const st = typeof val === "object" ? val?.status : val || "not_video_page";
    const pr = typeof val === "object" ? val?.progress : undefined;
    render(st, pr);
  }
});
