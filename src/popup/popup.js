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
  sum.textContent = '\u26A0 ' + _errors.length + ' error' + (_errors.length > 1 ? 's' : '');
  list.innerHTML = _errors.map(e => '<div class="error-item"><span class="ctx">[' + e.ctx + ']</span> <span class="msg">' + escapeHtml(e.msg) + '</span> <span class="time">' + e.time + '</span></div>').join('');
}

function escapeHtml(t) {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

const _errors = [];
const toast = document.getElementById('toast');

function saveSetting(key, val) {
  chrome.storage.local.set({ [key]: val }).catch((e) => {
    Err("SAVE_SETTING_FAILED", e?.message || "Could not save setting", "popup.saveSetting", { key, val });
  });
  showToast("\u2713 Saved");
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
    toast.className = "save-toast" + (msg !== "\u2713 Saved" && msg ? " error" : "");
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 1200);
  } catch (e) { Err("TOAST_FAILED", e?.message || "Toast error", "popup.showToast"); }
}

// --- Tile grid (Win8 Start Menu style) ---
function initTiles() {
  const SERVER = "https://arasub.pages.dev";
  document.querySelectorAll('.tile').forEach((tile) => {
    tile.addEventListener('click', async () => {
      const screen = tile.dataset.screen || 'home';
      const { authToken } = await chrome.storage.local.get('authToken');
      const url = authToken
        ? `${SERVER}/?ext_screen=${screen}&token=${encodeURIComponent(authToken)}`
        : `${SERVER}/?ext_screen=${screen}&ext_auth=true`;
      chrome.tabs.create({ url });
    });
  });
}

// --- Quick settings collapse toggle ---
function initMoreToggle() {
  const btn = document.getElementById('more-toggle');
  const body = document.getElementById('more-body');
  if (!btn || !body) return;
  btn.addEventListener('click', () => {
    const open = body.classList.toggle('open');
    btn.classList.toggle('open', open);
  });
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
    } catch (e) { /* ignore polling errors */ }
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

function refreshAccount() {
  chrome.runtime.sendMessage({ type: "GET_AUTH_STATUS" }, (resp) => {
    const loggedOut = document.getElementById('account-logged-out');
    const loggedIn = document.getElementById('account-logged-in');
    if (!loggedOut || !loggedIn) return;
    if (resp && resp.success && resp.loggedIn) {
      loggedOut.style.display = 'none';
      loggedIn.style.display = 'block';
      const emailEl = document.getElementById('account-email');
      if (emailEl) emailEl.textContent = resp.email || 'Signed in';
      const tierEl = document.getElementById('account-tier');
      if (tierEl) tierEl.textContent = 'Cloud sync enabled';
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

(function initPopup() {
  try {
    const verEl = document.getElementById('version');
    if (verEl) verEl.textContent = 'v' + (chrome.runtime.getManifest().version || '1.2.0');
  } catch (e) { Err("INIT_VERSION_FAILED", e?.message || "Version display error", "popup.initPopup"); }

  // Win8 tile grid + collapsible quick settings
  initTiles();
  initMoreToggle();

  // Refresh account state on popup open
  refreshAccount();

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
        showToast("\u2713 Saved");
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
          } catch (e) {
            failed++;
          }
        }
        if (created > 0) {
          ankiStatus.textContent = "\u2713 Created " + created + " cards in Anki (Deck: AraSub)";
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
      const voices = speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'));
      ttsVoice.innerHTML = voices.map((v) => '<option value="' + v.name + '">' + v.name + ' (' + v.lang + ')</option>').join('');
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
      const v = speechSynthesis.getVoices().find((vv) => vv.name === voiceName);
      if (v) u.voice = v;
    }
    speechSynthesis.speak(u);
  });
})();

function applyLangRestriction(select, sourceLang) {
  if (!select) return;
  const enOption = select.querySelector('option[value="en"]');
  if (!enOption) return;
  if (sourceLang && sourceLang !== "en") {
    enOption.disabled = true;
    enOption.textContent = "English (unavailable \u2014 video is not in English)";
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

chrome.storage.onChanged.addListener((changes, area) => {
  try {
    if (area === 'local' && changes.sourceLanguage) {
      const langSelect = document.getElementById('lang-select');
      if (langSelect) {
        applyLangRestriction(langSelect, changes.sourceLanguage.newValue || "en");
      }
    }
  } catch (e) { Err("STORAGE_CHANGE_FAILED", e?.message || "Storage change handler error", "popup.onChanged"); }
});
