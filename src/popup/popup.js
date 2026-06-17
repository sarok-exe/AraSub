// --- Structured Error System ---
function Err(code, message, context, data) {
  const err = {
    type: "ARA_ERROR",
    code: code,
    message: message,
    context: context || "popup.unknown",
    timestamp: Date.now(),
    data: data || null
  };
  console.warn(`[${err.context}] ${err.code}: ${err.message}`, data || "");
  _pushError(err);
  return err;
}

function _pushError(err) {
  const ctx = err.context.split(".")[1] || err.context;
  const msg = err.code + ": " + err.message;
  _errors.push({ ctx, msg, time: new Date().toLocaleTimeString() });
  const bar = document.getElementById('error-bar');
  const sum = document.getElementById('error-summary');
  const list = document.getElementById('error-list');
  if (!bar || !sum || !list) return;
  bar.classList.add('has-errors');
  sum.textContent = '⚠ ' + _errors.length + ' error' + (_errors.length > 1 ? 's' : '');
  list.innerHTML = _errors.map(e => '<div class="error-item"><span class="ctx">[' + e.ctx + ']</span> <span class="msg">' + escapeHtml(e.msg) + '</span> <span class="time">' + e.time + '</span></div>').join('');
}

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
      st.classList.add("error"); btn.disabled = false; btn.textContent = "Download";
      Err("DOWNLOAD_TABS_FAILED", e.message, "popup.handleDownload"); return;
    }
    const tab = tabs[0];
    if (!tab || !tab.url || !tab.url.includes("youtube.com")) {
      st.textContent = "Open a YouTube video first";
      st.classList.add("error"); btn.disabled = false; btn.textContent = "Download";
      Err("DOWNLOAD_NOT_YOUTUBE", "Not on a YouTube page", "popup.handleDownload"); return;
    }
    let resp;
    try { resp = await chrome.tabs.sendMessage(tab.id, { type: "GET_SUBTITLES" }); } catch (e) {
      st.textContent = "AraSub not active. Refresh the YouTube page.";
      st.classList.add("error"); btn.disabled = false; btn.textContent = "Download";
      Err("DOWNLOAD_NO_CONTENT_SCRIPT", e.message, "popup.handleDownload"); return;
    }
    if (!resp || !resp.success || !resp.data || resp.data.length === 0) {
      st.textContent = "No subtitle data. Open a video with English CC.";
      st.classList.add("error"); btn.disabled = false; btn.textContent = "Download";
      Err("DOWNLOAD_NO_SUBTITLES", "No subtitle data available", "popup.handleDownload"); return;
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
    Err("DOWNLOAD_FAILED", e.message || "Could not download", "popup.handleDownload");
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
        <p style="color:#888;font-size:11px;margin-top:2px;margin-bottom:12px">Translations are live</p>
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
            <label class="radio-label"><input type="radio" name="ct" value="both" checked> English + Translation</label>
            <label class="radio-label"><input type="radio" name="ct" value="en"> English only</label>
            <label class="radio-label"><input type="radio" name="ct" value="ar"> Translation only</label>
          </div>
        </div>
        <button class="btn btn-primary" id="btn-download">Download</button>
        <div class="download-status" id="download-status"></div>
      </div>`;
    default:
      return `<div class="state-empty"><p class="state-text">Status: ${escapeHtml(status)}</p></div>`;
  }
}
const toast = document.getElementById('toast');
const main = document.getElementById('main-content');
const _errors = [];
function saveSetting(key, val) {
  chrome.storage.local.set({ [key]: val }).catch((e) => {
    Err("SAVE_SETTING_FAILED", e?.message || "Could not save setting", "popup.saveSetting", { key, val });
  });
  showToast("✓ Saved");
}
function notifyStyleChange() {
  chrome.tabs.query({ url: "*://www.youtube.com/*" }, (tabs) => {
    for (const tab of tabs)
      chrome.tabs.sendMessage(tab.id, { type: "STYLE_CHANGED" }).catch((e) => {
        Err("STYLE_NOTIFY_FAILED", e?.message || "Could not notify tab", "popup.notifyStyleChange");
      });
  });
}
function logError(ctx, err) {
  return Err("POPUP_ERROR", err?.message || String(err || "unknown"), "popup." + ctx);
}
document.getElementById('error-bar')?.addEventListener('click', function() {
  const list = document.getElementById('error-list');
  if (list) list.classList.toggle('open');
});

function showToast(msg) {
  if (!toast) return;
  try {
    toast.textContent = msg;
    toast.className = "save-toast" + (msg !== "✓ Saved" && msg ? " error" : "");
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 1200);
  } catch (e) { Err("TOAST_FAILED", e?.message || "Toast error", "popup.showToast"); }
}

function switchTab(name) {
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === name));
  document.querySelectorAll('.tab-content').forEach(t => t.classList.toggle('active', t.id === 'tab-' + name));
  if (name === 'vocab') loadVocab();
  if (name === 'practice') showPracticeTab();
  if (name === 'account') refreshAccount();
}

// --- Firebase Auth ---
const FIREBASE_API_KEY = "AIzaSyBoAtpKSU4VNISTfMa06jyKKdTUJxbzrX0";
const AUTH_BASE = "https://identitytoolkit.googleapis.com/v1";
const EXT_AUTH_URL = "https://arasub.pages.dev/?ext_auth=true";

async function firebaseRequest(endpoint, body) {
  const res = await fetch(`${AUTH_BASE}/${endpoint}?key=${FIREBASE_API_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error?.message || data.error || "Request failed");
  return data;
}

async function handleEmailSignUp() {
  const email = document.getElementById('auth-email')?.value?.trim();
  const password = document.getElementById('auth-password')?.value;
  if (!email || !password) { authMessage('Please fill in email and password', true); return; }
  if (password.length < 6) { authMessage('Password must be at least 6 characters', true); return; }
  authMessage('Creating account...');
  try {
    const data = await firebaseRequest("accounts:signUp", { email, password, returnSecureToken: true });
    const idToken = data.idToken;
    const firebaseUid = data.localId;
    const userEmail = data.email;
    chrome.runtime.sendMessage({ type: "LOGIN", payload: { token: idToken, firebaseUid, email: userEmail } }, () => {
      authMessage('Account created! Welcome ' + userEmail);
      setTimeout(refreshAccount, 500);
    });
  } catch (e) {
    authMessage(e.message, true);
    Err("FIREBASE_SIGNUP_FAILED", e.message, "popup.auth");
  }
}

async function handleEmailSignIn() {
  const email = document.getElementById('auth-email')?.value?.trim();
  const password = document.getElementById('auth-password')?.value;
  if (!email || !password) { authMessage('Please fill in email and password', true); return; }
  authMessage('Signing in...');
  try {
    const data = await firebaseRequest("accounts:signInWithPassword", { email, password, returnSecureToken: true });
    const idToken = data.idToken;
    const firebaseUid = data.localId;
    const userEmail = data.email;
    chrome.runtime.sendMessage({ type: "LOGIN", payload: { token: idToken, firebaseUid, email: userEmail } }, () => {
      authMessage('Signed in as ' + userEmail);
      setTimeout(refreshAccount, 500);
    });
  } catch (e) {
    authMessage(e.message, true);
    Err("FIREBASE_SIGNIN_FAILED", e.message, "popup.auth");
  }
}

// Google sign-in through website
let googleAuthTabId = null;
let googleAuthPoll = null;

async function handleGoogleSignIn() {
  const tab = await chrome.tabs.create({ url: EXT_AUTH_URL });
  googleAuthTabId = tab.id;
  authMessage('Waiting for Google sign-in...');
  document.getElementById('btn-google-signin').disabled = true;
  googleAuthPoll = setInterval(async () => {
    try {
      const t = await chrome.tabs.get(googleAuthTabId);
      if (!t || !t.url) { clearGoogleAuthPoll(); return; }
      const url = new URL(t.url);
      if (url.hash && url.hash.startsWith('#token=')) {
        const token = decodeURIComponent(url.hash.slice(7));
        const email = url.searchParams.get('email') || '';
        const firebaseUid = url.searchParams.get('uid') || '';
        clearGoogleAuthPoll();
        chrome.tabs.remove(googleAuthTabId);
        googleAuthTabId = null;
        document.getElementById('btn-google-signin').disabled = false;
        chrome.runtime.sendMessage({ type: "LOGIN", payload: { token, firebaseUid, email } }, () => {
          authMessage('Signed in with Google');
          setTimeout(refreshAccount, 500);
        });
      }
    } catch(e) {}
  }, 800);
}

function clearGoogleAuthPoll() {
  if (googleAuthPoll) {
    clearInterval(googleAuthPoll);
    googleAuthPoll = null;
  }
  document.getElementById('btn-google-signin').disabled = false;
  googleAuthTabId = null;
}

// --- Auth ---
function refreshAccount() {
  chrome.runtime.sendMessage({ type: "GET_AUTH_STATUS" }, (resp) => {
    const loggedOut = document.getElementById('account-logged-out');
    const loggedIn = document.getElementById('account-logged-in');
    if (!loggedOut || !loggedIn) return;
    if (resp.success && resp.loggedIn) {
      loggedOut.style.display = 'none';
      loggedIn.style.display = 'block';
      const emailEl = document.getElementById('account-email');
      if (emailEl) emailEl.textContent = resp.email || 'Signed in';

      const tierEl = document.getElementById('account-tier');
      const upgradeEl = document.getElementById('account-upgrade');
      const quotaEl = document.getElementById('account-quota');
      const avatarEl = document.getElementById('account-avatar');
      if (avatarEl) {
        avatarEl.textContent = (resp.email || 'U')[0].toUpperCase();
      }
      if (tierEl) {
        tierEl.textContent = 'Cloud sync enabled';
      }
      if (upgradeEl) upgradeEl.style.display = 'none';
      if (quotaEl) {
        chrome.runtime.sendMessage({ type: "GET_VOCAB" }, (vr) => {
          const count = (vr.success && vr.data?.vocab?.length) || 0;
          quotaEl.textContent = 'Vocabulary: ' + count + ' words synced';
        });
      }
    } else {
      loggedOut.style.display = 'block';
      loggedIn.style.display = 'none';
    }
  });
}

function authMessage(msg, isError) {
  const el = document.getElementById('auth-message');
  if (el) { el.textContent = msg; el.style.color = isError ? '#ef5350' : '#4CAF50'; }
}
function authMessageIn(msg, isError) {
  const el = document.getElementById('auth-message-in');
  if (el) { el.textContent = msg; el.style.color = isError ? '#ef5350' : '#4CAF50'; }
}

function showPracticeTab() {
  chrome.runtime.sendMessage({ type: "GET_VOCAB" }, (resp) => {
    const btn = document.getElementById('btn-open-practice');
    const card = btn?.closest('.card');
    if (!btn || !card) return;
    const count = (resp?.success && resp.data?.vocab?.length) || 0;
    if (count === 0) {
      btn.textContent = 'Save words first!';
      btn.disabled = true;
    } else {
      btn.textContent = 'Open Practice (' + count + ' words)';
      btn.disabled = false;
    }
  });
  chrome.runtime.sendMessage({ type: "GET_AUTH_STATUS" }, (s) => {
    const tierEl = document.getElementById('practice-tier-info');
    if (!tierEl) return;
    if (s.success && s.loggedIn) {
      tierEl.textContent = 'AI quizzes powered by Groq';
      tierEl.style.color = '#4CAF50';
    } else {
      tierEl.textContent = 'Sign in to sync your progress across devices';
      tierEl.style.color = '#888';
    }
  });
}

function loadVocab() {
  chrome.runtime.sendMessage({ type: "GET_VOCAB" }, (resp) => {
    const list = document.getElementById('vocab-list');
    if (!list) return;
    if (!resp.success || !resp.data.vocab.length) {
      list.innerHTML = '<div class="vocab-empty">No words saved yet.<br>Click a subtitle word, then "Save to Vocab".</div>';
      return;
    }
    chrome.runtime.sendMessage({ type: "GET_AUTH_STATUS" }, (s) => {
      const tier = s.success && s.loggedIn ? (s.tier || 'free') : 'free';
      const limit = tier === 'free' ? resp.data.vocab.length + ' / 20' : resp.data.vocab.length + ' (unlimited)';
      list.innerHTML = '<div style="font-size:11px;color:#666;margin-bottom:8px">' + limit + ' words saved</div>' +
        resp.data.vocab.sort((a, b) => b.added - a.added).map(v => {
          const d = new Date(v.added);
          const dateStr = d.toLocaleDateString();
          return `<div class="vocab-item"><span><span class="vocab-word">${escapeHtml(v.word)}</span> <span class="vocab-date">${dateStr}</span></span><span class="vocab-remove" data-word="${escapeHtml(v.word)}">✕</span></div>`;
        }).join('');
      list.querySelectorAll('.vocab-remove').forEach(el => {
        el.addEventListener('click', () => {
          const word = el.dataset.word;
          chrome.runtime.sendMessage({ type: "REMOVE_VOCAB", payload: { word } }, () => loadVocab());
        });
      });
    });
  });
}

(function initPopup() {
  try {
    const verEl = document.getElementById('version');
    if (verEl) verEl.textContent = 'v' + (chrome.runtime.getManifest().version || '1.0.0');
  } catch (e) { Err("INIT_VERSION_FAILED", e?.message || "Version display error", "popup.initPopup"); }

  // Tab switching
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab));
  });

  // Extension toggle (on/off)
  const extToggle = document.getElementById('extension-toggle');
  if (extToggle) {
    chrome.storage.local.get('enabled', (r) => {
      const enabled = r.enabled !== false;
      extToggle.classList.toggle('on', enabled);
    });
    extToggle.addEventListener('click', () => {
      const on = extToggle.classList.toggle('on');
      chrome.storage.local.set({ enabled: on }, () => {
        showToast(on ? "AraSub enabled" : "AraSub disabled");
        chrome.tabs.query({ url: "*://www.youtube.com/*" }, (tabs) => {
          for (const tab of tabs) {
            chrome.tabs.sendMessage(tab.id, { type: "STYLE_CHANGED" }).catch((e) => {
              Err("TOGGLE_NOTIFY_FAILED", e?.message || "Could not toggle", "popup.initPopup.toggle");
            });
          }
        });
      });
    });
  }

  // Language selector with source-language restriction
  const langSelect = document.getElementById('lang-select');
  if (langSelect) {
    chrome.storage.sync.get("targetLanguage", (r) => {
      if (r.targetLanguage) langSelect.value = r.targetLanguage;
    });
    chrome.storage.local.get("sourceLanguage", (r) => {
      const srcLang = r.sourceLanguage || "en";
      applyLangRestriction(langSelect, srcLang);
    });
    langSelect.addEventListener('change', () => {
      chrome.storage.sync.set({ targetLanguage: langSelect.value }, () => {
        showToast("✓ Saved");
        chrome.storage.local.get("sourceLanguage", (r) => {
          const srcLang = r.sourceLanguage || "en";
          chrome.tabs.query({ url: "*://www.youtube.com/*" }, (tabs) => {
            for (const tab of tabs) {
              chrome.tabs.sendMessage(tab.id, { type: "LANG_CHANGED", lang: langSelect.value, sourceLang: srcLang }).catch((e) => {
                Err("LANG_NOTIFY_FAILED", e?.message || "Could not notify language change", "popup.initPopup.langChange");
              });
            }
          });
        });
      });
    });
  }

  function applyLangRestriction(select, sourceLang) {
    const enOption = select.querySelector('option[value="en"]');
    if (!enOption) return;
    if (sourceLang && sourceLang !== "en") {
      enOption.disabled = true;
      enOption.textContent = "English (unavailable — video is not in English)";
      if (select.value === "en") {
        const firstNonEn = select.querySelector('option:not([value="en"]):not([disabled])');
        if (firstNonEn) {
          select.value = firstNonEn.value;
          chrome.storage.sync.set({ targetLanguage: select.value });
          chrome.tabs.query({ url: "*://www.youtube.com/*" }, (tabs) => {
            for (const tab of tabs) {
              chrome.tabs.sendMessage(tab.id, { type: "LANG_CHANGED", lang: select.value, sourceLang: sourceLang }).catch((e) => {
                Err("LANG_RESTRICT_NOTIFY_FAILED", e?.message, "popup.applyLangRestriction");
              });
            }
          });
        }
      }
    } else {
      enOption.disabled = false;
      enOption.textContent = "English (no translation)";
    }
  }

  // AI Features status
  const groqStatus = document.getElementById('groq-status-card');
  if (groqStatus) {
    groqStatus.innerHTML = '<h2>AI Features</h2><p style="font-size:12px;color:#4CAF50;margin-bottom:4px">✓ AI explanations and training active</p><p style="font-size:11px;color:#888">Powered by Groq AI</p>';
    groqStatus.style.display = 'block';
  }

  // Auth buttons
  document.getElementById('btn-login')?.addEventListener('click', handleEmailSignIn);
  document.getElementById('btn-signup')?.addEventListener('click', handleEmailSignUp);
  document.getElementById('btn-google-signin')?.addEventListener('click', handleGoogleSignIn);
  document.getElementById('btn-logout')?.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: "LOGOUT" }, () => {
      authMessageIn('Signed out');
      refreshAccount();
    });
  });

  // Open Practice button
  const openPracticeBtn = document.getElementById('btn-open-practice');
  if (openPracticeBtn) {
    openPracticeBtn.addEventListener('click', () => {
      chrome.tabs.create({ url: chrome.runtime.getURL('src/training/training.html') });
    });
  }

  // Anki export
  const ankiBtn = document.getElementById('anki-export');
  const ankiStatus = document.getElementById('anki-status');
  if (ankiBtn && ankiStatus) {
    ankiBtn.addEventListener('click', async () => {
      ankiStatus.className = "anki-status";
      ankiStatus.textContent = "Fetching vocabulary...";
      try {
        const resp = await chrome.runtime.sendMessage({ type: "GET_VOCAB" });
        if (!resp.success || !resp.data.vocab.length) {
          ankiStatus.textContent = "No vocabulary to export. Save words first.";
          ankiStatus.classList.add("error");
          return;
        }
        ankiStatus.textContent = "Creating Anki cards...";
        let created = 0, failed = 0;
        for (const v of resp.data.vocab) {
          try {
            const fe = await fetch("http://127.0.0.1:8765", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "addNote",
                version: 6,
                params: {
                  note: {
                    deckName: "AraSub",
                    modelName: "Basic",
                    fields: { Front: v.word, Back: v.word + "\n\n(added: " + new Date(v.added).toLocaleDateString() + ")" },
                    tags: ["AraSub"],
                  },
                },
              }),
            });
            const result = await fe.json();
            result.error ? failed++ : created++;
          } catch {
            failed++;
          }
        }
        if (created > 0) {
          ankiStatus.textContent = "✓ Created " + created + " cards in Anki (AnkiDecK: AraSub)";
          ankiStatus.classList.add("success");
          if (failed > 0) ankiStatus.textContent += " (" + failed + " failed)";
        } else {
          ankiStatus.textContent = "Failed. Is Anki running with Anki-Connect plugin?";
          ankiStatus.classList.add("error");
          Err("ANKI_EXPORT_FAILED", "All cards failed. Is Anki running?", "popup.ankiExport");
        }
      } catch (e) {
        ankiStatus.textContent = "Error: " + (e.message || "Could not connect to Anki");
        ankiStatus.classList.add("error");
        Err("ANKI_CONNECT_FAILED", e.message || "Could not connect to Anki", "popup.ankiExport");
      }
    });
  }

  // Promo counter
  chrome.runtime.sendMessage({ type: "GET_PROMO" }, (resp) => {
    if (resp && resp.success) {
      const card = document.getElementById('promo-card');
      const count = document.getElementById('promo-count');
      if (card && count) {
        count.textContent = resp.count;
        const shouldShow = resp.count > 0 && resp.count % resp.interval === 0;
        card.style.display = shouldShow ? 'block' : 'none';
        if (shouldShow) {
          document.querySelector('[data-tab="subtitles"]')?.click();
        }
      }
    }
  });

  // Subtitle controls
  function setupSlider(id, displayId, settingKey, formatFn, clearThemeOnChange) {
    const slider = document.getElementById(id);
    const display = document.getElementById(displayId);
    if (!slider || !display) return;
    chrome.storage.local.get(settingKey, (r) => {
      const val = r[settingKey] ?? slider.defaultValue ?? slider.value;
      slider.value = val;
      display.textContent = formatFn ? formatFn(val) : val;
    });
    slider.addEventListener('input', () => {
      const val = slider.value;
      display.textContent = formatFn ? formatFn(val) : val;
      saveSetting(settingKey, parseFloat(val));
      if (clearThemeOnChange !== false) clearTheme();
      notifyStyleChange();
    });
  }
  setupSlider('fontSize', 'sizeDisplay', 'subtitleFontSize', (v) => v + 'px');
  setupSlider('bg-opacity', 'opacityDisplay', 'bgOpacity', (v) => v + '%');
  setupSlider('sub-position', 'positionDisplay', 'subPosition', (v) => v + 'px');
  setupSlider('sub-delay', 'delayDisplay', 'subDelay', (v) => v + 'ms', false);
  setupSlider('tts-rate', 'rateDisplay', 'ttsRate', (v) => (v / 10).toFixed(1));

  const THEMES = {
    default: { name: "Default Dark", bgColor: "#080808", bgOpacity: 76, textColor: "#ffffff", border: "none", borderRadius: "8px", boxShadow: "0 2px 8px rgba(0,0,0,0.35)" },
    glass: { name: "Minimal Glass", bgColor: "#000000", bgOpacity: 35, textColor: "#ffffff", border: "1px solid rgba(255,255,255,0.12)", borderRadius: "10px", boxShadow: "0 4px 16px rgba(0,0,0,0.25)" },
    neon: { name: "Neon Glow", bgColor: "#080808", bgOpacity: 80, textColor: "#ffffff", border: "2px solid #4FC3F7", borderRadius: "8px", boxShadow: "0 0 12px rgba(79,195,247,0.3)" },
    green: { name: "Subtle Green", bgColor: "#0a0f0a", bgOpacity: 78, textColor: "#ffffff", border: "2px solid #4CAF50", borderRadius: "6px", boxShadow: "0 2px 8px rgba(76,175,80,0.15)" },
    amber: { name: "Warm Amber", bgColor: "#1a0f00", bgOpacity: 78, textColor: "#ffffff", border: "2px solid #FFB300", borderRadius: "8px", boxShadow: "0 2px 8px rgba(255,179,0,0.15)" },
    clean: { name: "Clean White", bgColor: "#ffffff", bgOpacity: 90, textColor: "#1a1a1a", border: "1px solid #cccccc", borderRadius: "8px", boxShadow: "0 2px 8px rgba(0,0,0,0.1)" },
    cinema: { name: "Cinema Black", bgColor: "#000000", bgOpacity: 90, textColor: "#ffffff", border: "1px solid #2a2a2a", borderRadius: "4px", boxShadow: "none" },
    blue: { name: "Soft Blue", bgColor: "#001428", bgOpacity: 75, textColor: "#ffffff", border: "2px solid #42A5F5", borderRadius: "8px", boxShadow: "0 2px 8px rgba(66,165,245,0.15)" },
    red: { name: "Retro Red", bgColor: "#1a0000", bgOpacity: 78, textColor: "#ffffff", border: "2px solid #EF5350", borderRadius: "8px", boxShadow: "0 2px 8px rgba(239,83,80,0.15)" },
    nobg: { name: "No Background", bgColor: "#000000", bgOpacity: 0, textColor: "#ffffff", border: "none", borderRadius: "0px", boxShadow: "none" },
    sleek: { name: "Sleek Minimal", bgColor: "#080808", bgOpacity: 60, textColor: "#ffffff", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "12px", boxShadow: "0 4px 12px rgba(0,0,0,0.3)" },
    ocean: { name: "Ocean Depths", bgColor: "#001a1a", bgOpacity: 78, textColor: "#ffffff", border: "2px solid #26A69A", borderRadius: "8px", boxShadow: "0 2px 8px rgba(26,166,154,0.15)" },
  };
  function applyTheme(themeId) {
    const t = THEMES[themeId];
    if (!t) return;
    const textColor = document.getElementById('text-color');
    const bgColor = document.getElementById('bg-color');
    const bgOpacitySlider = document.getElementById('bg-opacity');
    const opacityDisplay = document.getElementById('opacityDisplay');
    if (textColor) { textColor.value = t.textColor; saveSetting('textColor', t.textColor); }
    if (bgColor) { bgColor.value = t.bgColor; saveSetting('bgColor', t.bgColor); }
    if (bgOpacitySlider) { bgOpacitySlider.value = t.bgOpacity; if (opacityDisplay) opacityDisplay.textContent = t.bgOpacity + '%'; saveSetting('bgOpacity', t.bgOpacity); }
    saveSetting('subBorder', t.border);
    saveSetting('subBorderRadius', t.borderRadius);
    saveSetting('subBoxShadow', t.boxShadow);
    saveSetting('subTheme', themeId);
    notifyStyleChange();
  }
  function clearTheme() {
    saveSetting('subTheme', 'custom');
    const themeSelect = document.getElementById('sub-theme');
    if (themeSelect) themeSelect.value = 'custom';
  }

  const fontFamily = document.getElementById('font-family');
  if (fontFamily) {
    chrome.storage.local.get('fontFamily', (r) => { if (r.fontFamily) fontFamily.value = r.fontFamily; });
    fontFamily.addEventListener('change', () => { saveSetting('fontFamily', fontFamily.value); notifyStyleChange(); clearTheme(); });
  }

  const textColor = document.getElementById('text-color');
  const bgColor = document.getElementById('bg-color');
  if (textColor) {
    chrome.storage.local.get('textColor', (r) => { if (r.textColor) textColor.value = r.textColor; });
    textColor.addEventListener('input', () => { saveSetting('textColor', textColor.value); notifyStyleChange(); clearTheme(); });
  }
  if (bgColor) {
    chrome.storage.local.get('bgColor', (r) => { if (r.bgColor) bgColor.value = r.bgColor; });
    bgColor.addEventListener('input', () => { saveSetting('bgColor', bgColor.value); notifyStyleChange(); clearTheme(); });
  }

  const themeSelect = document.getElementById('sub-theme');
  if (themeSelect) {
    chrome.storage.local.get('subTheme', (r) => {
      if (r.subTheme && r.subTheme !== 'custom' && THEMES[r.subTheme]) {
        themeSelect.value = r.subTheme;
        applyTheme(r.subTheme);
      }
    });
    themeSelect.addEventListener('change', () => {
      if (themeSelect.value === 'custom') clearTheme();
      else applyTheme(themeSelect.value);
    });
  }

  // Subtitle Animation
  setupSlider('sub-animation-speed', 'animSpeedDisplay', 'subAnimationSpeed', (v) => v + 'ms');
  const animSelect = document.getElementById('sub-animation');
  if (animSelect) {
    chrome.storage.local.get('subAnimation', (r) => { if (r.subAnimation) animSelect.value = r.subAnimation; });
    animSelect.addEventListener('change', () => { saveSetting('subAnimation', animSelect.value); notifyStyleChange(); });
  }

  // TTS
  const ttsToggle = document.getElementById('tts-toggle');
  const ttsVoice = document.getElementById('tts-voice');
  if (ttsToggle) {
    chrome.storage.local.get('ttsEnabled', (r) => {
      if (r.ttsEnabled) ttsToggle.classList.add('on');
    });
    ttsToggle.addEventListener('click', () => {
      const on = ttsToggle.classList.toggle('on');
      saveSetting('ttsEnabled', on);
      notifyStyleChange();
    });
  }
  if (ttsVoice) {
    function populateVoices() {
      const voices = speechSynthesis.getVoices().filter(v => v.lang.startsWith('en'));
      ttsVoice.innerHTML = voices.map(v => `<option value="${v.name}">${v.name} (${v.lang})</option>`).join('');
    }
    speechSynthesis.addEventListener('voiceschanged', populateVoices);
    populateVoices();
    chrome.storage.local.get('ttsVoice', (r) => { if (r.ttsVoice) ttsVoice.value = r.ttsVoice; });
    ttsVoice.addEventListener('change', () => saveSetting('ttsVoice', ttsVoice.value));
  }
  document.getElementById('test-tts')?.addEventListener('click', () => {
    const u = new SpeechSynthesisUtterance("Hello, this is a test of the subtitle reader.");
    const rate = parseFloat(document.getElementById('tts-rate')?.value || '10') / 10;
    u.rate = rate;
    const voiceName = document.getElementById('tts-voice')?.value;
    if (voiceName) {
      const v = speechSynthesis.getVoices().find(vv => vv.name === voiceName);
      if (v) u.voice = v;
    }
    speechSynthesis.speak(u);
  });

  // Status display
  try {
    chrome.storage.local.get('subtitleStatus', (r) => {
      try {
        const s = typeof r.subtitleStatus === 'object' ? r.subtitleStatus?.status : (r.subtitleStatus || 'not_video_page');
        const p = typeof r.subtitleStatus === 'object' ? r.subtitleStatus?.progress : undefined;
        if (main) main.innerHTML = renderContent(s, p);
        document.getElementById('btn-open-youtube')?.addEventListener('click', () => {
          chrome.tabs.create({ url: 'https://www.youtube.com' });
        });
        document.getElementById('btn-download')?.addEventListener('click', handleDownload);
      } catch (e) { Err("INIT_RENDER_FAILED", e?.message || "Status render error", "popup.initPopup.renderContent"); }
    });
  } catch (e) { Err("INIT_STORAGE_FAILED", e?.message || "Storage access error", "popup.initPopup"); }
})();
chrome.storage.onChanged.addListener((changes, area) => {
  try {
    if (area === 'local') {
      if (changes.subtitleStatus) {
        const s = changes.subtitleStatus.newValue;
        const status = typeof s === 'object' ? s?.status : (s || 'not_video_page');
        const progress = typeof s === 'object' ? s?.progress : undefined;
        if (main) main.innerHTML = renderContent(status, progress);
        document.getElementById('btn-download')?.addEventListener('click', handleDownload);
      }
      if (changes.sourceLanguage) {
        const langSelect = document.getElementById('lang-select');
        if (langSelect) {
          applyLangRestriction(langSelect, changes.sourceLanguage.newValue || "en");
        }
      }
    }
  } catch (e) { Err("STORAGE_CHANGE_FAILED", e?.message || "Storage change handler error", "popup.onChanged"); }
});
