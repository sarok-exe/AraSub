function escapeHtml(t) {
  return t.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
}
function pad(n) { return String(n).padStart(2, "0"); }
function pad3(n) { return String(n).padStart(3, "0"); }
function formatTime(t) {
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = Math.floor(t % 60), ms = Math.floor((t % 1) * 1000);
  return pad(h) + ":" + pad(m) + ":" + pad(s) + "," + pad3(ms);
}
function toSRT(cues, content) {
  let r = "", i = 1;
  for (const c of cues) {
    const end = c.start + c.duration;
    r += i + "\n" + formatTime(c.start) + " --> " + formatTime(end) + "\n";
    if (content === "en" || content === "both") r += c.text;
    if (content === "both") r += "\n" + (c.translatedText || "");
    else if (content === "ar") r += c.translatedText || "";
    r += "\n\n";
    i++;
  }
  return r;
}
function toTXT(cues, content) {
  let r = "";
  for (const c of cues) {
    if (content === "en" || content === "both") r += c.text;
    if (content === "both") r += " / " + (c.translatedText || "");
    else if (content === "ar") r += c.translatedText || "";
    r += "\n";
  }
  return r;
}
async function handleDownload() {
  const fmt = document.querySelector('input[name="fmt"]:checked').value;
  const ct = document.querySelector('input[name="ct"]:checked').value;
  const st = document.getElementById("download-status");
  const btn = document.getElementById("btn-download");
  st.className = "download-status";
  st.textContent = "Fetching subtitle data...";
  btn.disabled = true;
  btn.textContent = "Downloading...";
  try {
    let tabs;
    try { tabs = await chrome.tabs.query({ active: true, currentWindow: true }); } catch (e) {
      st.textContent = "Cannot access tabs. Check extension permissions.";
      st.classList.add("error"); btn.disabled = false; btn.textContent = "Download"; return;
    }
    const tab = tabs[0];
    if (!tab || !tab.url || !tab.url.includes("youtube.com")) {
      st.textContent = "Open a YouTube video first";
      st.classList.add("error"); btn.disabled = false; btn.textContent = "Download"; return;
    }
    let resp;
    try { resp = await chrome.tabs.sendMessage(tab.id, { type: "GET_SUBTITLES" }); } catch (e) {
      st.textContent = "AraSub not active. Refresh the YouTube page.";
      st.classList.add("error"); btn.disabled = false; btn.textContent = "Download"; return;
    }
    if (!resp || !resp.success || !resp.data || resp.data.length === 0) {
      st.textContent = "No subtitle data. Open a video with English CC.";
      st.classList.add("error"); btn.disabled = false; btn.textContent = "Download"; return;
    }
    const output = fmt === "srt" ? toSRT(resp.data, ct) : toTXT(resp.data, ct);
    const filename = "AraSub_" + (resp.videoId || "subtitles") + (fmt === "srt" ? ".srt" : ".txt");
    const blob = new Blob([output], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    st.textContent = "Downloaded: " + filename;
    st.classList.add("success");
  } catch (e) {
    st.textContent = "Error: " + (e.message || "Could not download");
    st.classList.add("error");
    logError("download", e);
  }
  btn.disabled = false;
  btn.textContent = "Download";
}
function renderContent(status, progress) {
  switch (status) {
    case 'not_video_page':
      return `<div class="state-empty">
        <div class="state-icon">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#888" stroke-width="1.5">
            <path d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33A2.78 2.78 0 0 0 3.4 19.13C5.12 19.56 12 19.56 12 19.56s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.25 29 29 0 0 0-.46-5.43z"/>
            <polygon points="9.75 15.02 15.5 11.75 9.75 8.48 9.75 15.02" fill="#888"/>
          </svg>
        </div>
        <p class="state-text">Navigate to a YouTube video to get started</p>
        <button class="btn btn-primary" id="btn-open-youtube">Open YouTube</button>
      </div>`;
    case 'no_subtitle':
      return `<div class="state-empty">
        <div class="state-icon">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="1.5">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
            <line x1="12" y1="9" x2="12" y2="13"/>
            <line x1="12" y1="17" x2="12.01" y2="17"/>
          </svg>
        </div>
        <p class="state-text">No English subtitles available for this video</p>
        <p class="state-hint">Try a video with English CC or auto-generated subtitles.</p>
      </div>`;
    case 'translating': {
      const p = Math.max(0, Math.min(100, progress ?? 0));
      return `<div class="state-translating">
        <p class="state-text">Translating... ${p}%</p>
        <div class="progress-track">
          <div class="progress-bar" style="width:${p}%"></div>
        </div>
      </div>`;
    }
    case 'ready':
      return `<div class="ready-header">
        <p style="color:#4CAF50;font-weight:600">✓ Subtitles ready</p>
        <p style="color:#888;font-size:11px;margin-top:2px;margin-bottom:12px">Arabic translations are live</p>
      </div>
      <div class="card">
        <h2>Download Subtitles</h2>
        <div class="form-group">
          <label>Format</label>
          <div class="radio-group">
            <label class="radio-label"><input type="radio" name="fmt" value="srt" checked> SRT</label>
            <label class="radio-label"><input type="radio" name="fmt" value="txt"> TXT</label>
          </div>
        </div>
        <div class="form-group">
          <label>Content</label>
          <div class="radio-group">
            <label class="radio-label"><input type="radio" name="ct" value="both" checked> English + Arabic</label>
            <label class="radio-label"><input type="radio" name="ct" value="en"> English only</label>
            <label class="radio-label"><input type="radio" name="ct" value="ar"> Arabic only</label>
          </div>
        </div>
        <button class="btn btn-primary" id="btn-download">Download</button>
        <div class="download-status" id="download-status"></div>
      </div>`;
    default:
      return `<div class="state-empty"><p class="state-text">Status: ${escapeHtml(status)}</p></div>`;
  }
}
const slider = document.getElementById('fontSize');
const sizeDisplay = document.getElementById('sizeDisplay');
const preview = document.getElementById('preview');
const previewEn = document.getElementById('previewEn');
const previewAr = document.getElementById('previewAr');
const toast = document.getElementById('toast');
const sentenceToggle = document.getElementById('sentenceToggle');
const mixedToggle = document.getElementById('mixedToggle');
const settingsBody = document.getElementById('settings-body');
const main = document.getElementById('main-content');
const _errors = [];
function logError(ctx, err) {
  const msg = err?.message || String(err || "unknown");
  _errors.push({ ctx, msg, time: new Date().toLocaleTimeString() });
  const bar = document.getElementById('error-bar');
  const sum = document.getElementById('error-summary');
  const list = document.getElementById('error-list');
  if (!bar || !sum || !list) { console.warn(ctx, msg); return; }
  bar.classList.add('has-errors');
  sum.textContent = '⚠ ' + _errors.length + ' error' + (_errors.length > 1 ? 's' : '');
  list.innerHTML = _errors.map(e => '<div class="error-item"><span class="ctx">[' + e.ctx + ']</span> <span class="msg">' + escapeHtml(e.msg) + '</span> <span class="time">' + e.time + '</span></div>').join('');
}
document.getElementById('error-bar')?.addEventListener('click', function() {
  const list = document.getElementById('error-list');
  if (list) list.classList.toggle('open');
});

function applySize(px) {
  try {
    if (sizeDisplay) sizeDisplay.textContent = px;
    if (previewEn) previewEn.style.fontSize = px + 'px';
    if (previewAr) previewAr.style.fontSize = Math.round(px * 1.17) + 'px';
  } catch (e) { logError("applySize", e); }
}
function showToast(msg) {
  if (!toast) return;
  try {
    toast.textContent = msg;
    toast.className = "save-toast" + (msg !== "✓ Saved" && msg ? " error" : "");
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 1200);
  } catch (e) { logError("showToast", e); }
}
if (slider) slider.addEventListener('input', () => {
  const val = parseInt(slider.value);
  applySize(val);
  chrome.storage.local.set({ subtitleFontSize: val }).catch(() => { showToast("Failed to save"); });
});
if (sentenceToggle) sentenceToggle.addEventListener('click', () => {
  const on = sentenceToggle.classList.toggle('on');
  chrome.storage.local.set({ sentenceHighlight: on }).catch(() => { showToast("Failed to save"); });
  showToast("✓ Saved");
});
if (mixedToggle) mixedToggle.addEventListener('click', () => {
  const on = mixedToggle.classList.toggle('on');
  chrome.storage.local.set({ mixedSubtitle: on }).catch(() => { showToast("Failed to save"); });
  showToast("✓ Saved");
});
(function initPopup() {
  try {
    const verEl = document.getElementById('version');
    if (verEl) verEl.textContent = 'v' + (chrome.runtime.getManifest().version || '1.0.0');
  } catch (e) { logError("version", e); }
  try {
    chrome.storage.local.get(['subtitleFontSize', 'sentenceHighlight', 'mixedSubtitle', 'subtitleStatus'], (r) => {
      try {
        const fs = r.subtitleFontSize || 18;
        if (slider) slider.value = fs;
        applySize(fs);
        if (r.sentenceHighlight === false && sentenceToggle) sentenceToggle.classList.remove('on');
        if (r.mixedSubtitle === true && mixedToggle) mixedToggle.classList.add('on');
        const s = typeof r.subtitleStatus === 'object' ? r.subtitleStatus?.status : (r.subtitleStatus || 'not_video_page');
        const p = typeof r.subtitleStatus === 'object' ? r.subtitleStatus?.progress : undefined;
        if (main) main.innerHTML = renderContent(s, p);
        document.getElementById('btn-open-youtube')?.addEventListener('click', () => {
          chrome.tabs.create({ url: 'https://www.youtube.com' });
        });
        document.getElementById('btn-download')?.addEventListener('click', handleDownload);
      } catch (e) { logError("init-storage", e); }
    });
  } catch (e) { logError("storage-get", e); }
})();
chrome.storage.onChanged.addListener((changes, area) => {
  try {
    if (area === 'local' && changes.subtitleStatus) {
      const s = changes.subtitleStatus.newValue;
      const status = typeof s === 'object' ? s?.status : (s || 'not_video_page');
      const progress = typeof s === 'object' ? s?.progress : undefined;
      if (main) main.innerHTML = renderContent(status, progress);
      document.getElementById('btn-download')?.addEventListener('click', handleDownload);
    }
  } catch (e) { logError("onChanged", e); }
});
