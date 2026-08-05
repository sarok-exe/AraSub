const LANGS = [
  ["ar", "Arabic"],
  ["en", "English"],
  ["es", "Spanish"],
  ["fr", "French"],
  ["de", "German"],
  ["ja", "Japanese"],
  ["ko", "Korean"],
  ["pt", "Portuguese"],
  ["ru", "Russian"],
  ["tr", "Turkish"],
  ["zh", "Chinese"],
  ["hi", "Hindi"],
  ["id", "Indonesian"],
  ["vi", "Vietnamese"],
  ["it", "Italian"],
  ["nl", "Dutch"],
  ["pl", "Polish"],
  ["sv", "Swedish"],
  ["th", "Thai"],
  ["he", "Hebrew"],
  ["fa", "Persian"],
  ["ur", "Urdu"],
  ["bn", "Bengali"],
  ["ta", "Tamil"],
  ["uk", "Ukrainian"],
  ["cs", "Czech"],
  ["el", "Greek"],
  ["fi", "Finnish"],
  ["no", "Norwegian"],
  ["da", "Danish"],
  ["ro", "Romanian"],
  ["hu", "Hungarian"],
];

const $ = (id) => document.getElementById(id);

function showToast(msg, isError) {
  const t = $("toast");
  if (!t) return;
  t.textContent = msg;
  t.className = "toast" + (isError ? " error" : "");
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 1400);
}

function fillSelect(sel, current, withAuto) {
  if (!sel) return;
  sel.innerHTML = "";
  if (withAuto) {
    const a = document.createElement("option");
    a.value = "auto";
    a.textContent = "Auto-detect";
    sel.appendChild(a);
  }
  for (const [code, name] of LANGS) {
    const o = document.createElement("option");
    o.value = code;
    o.textContent = name;
    sel.appendChild(o);
  }
  if (current) sel.value = current;
}

function save(key, val) {
  chrome.storage.local.set({ [key]: val });
}

async function getActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0] || null;
}

async function sendToActive(type, payload) {
  const tab = await getActiveTab();
  if (!tab || !tab.url || !tab.url.startsWith("https://www.youtube.com/")) return null;
  try {
    return await chrome.tabs.sendMessage(tab.id, { type, ...(payload || {}) });
  } catch {
    return null;
  }
}

async function requestCues() {
  return await sendToActive("__ARA_REQUEST_CUES__");
}

function formatSrtTime(sec) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const ms = Math.round(sec * 1000);
  const h = String(Math.floor(ms / 3600000)).padStart(2, "0");
  const m = String(Math.floor((ms % 3600000) / 60000)).padStart(2, "0");
  const s = String(Math.floor((ms % 60000) / 1000)).padStart(2, "0");
  const milli = String(ms % 1000).padStart(3, "0");
  return `${h}:${m}:${s},${milli}`;
}

function buildSrt(cues) {
  return cues.map((c, i) => `${i + 1}\n${formatSrtTime(c.start)} --> ${formatSrtTime(c.end)}\n${c.text}\n`).join("\n");
}

function buildVtt(cues) {
  const body = cues.map((c) => `${formatSrtTime(c.start).replace(",", ".")} --> ${formatSrtTime(c.end).replace(",", ".")}\n${c.text}`).join("\n\n");
  return `WEBVTT\n\n${body}\n`;
}

function sanitize(name) {
  return String(name || "subtitles").replace(/[\\/:*?"<>|]+/g, "_").slice(0, 80);
}

async function downloadSubs(format) {
  const resp = await requestCues();
  if (!resp || !resp.cues || resp.cues.length === 0) {
    showToast("Open a YouTube video first", true);
    return;
  }
  const text = format === "vtt" ? buildVtt(resp.cues) : buildSrt(resp.cues);
  const dataUrl = "data:text/" + format + ";charset=utf-8," + encodeURIComponent(text);
  const filename = `${sanitize(resp.title)}-${resp.lang || "subs"}.${format}`;
  chrome.downloads.download({ url: dataUrl, filename, saveAs: false }, (id) => {
    if (chrome.runtime.lastError) showToast("Download failed", true);
    else showToast("Downloaded " + filename);
  });
}

async function loadStats() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: "GET_STATS" }, (resp) => {
      if (resp && resp.success) {
        const d = resp.data;
        $("stat-vocab").textContent = d.vocabCount;
        $("stat-streak").textContent = d.streak?.count || 0;
        $("stat-today").textContent = `${d.todayRight}/${d.todayRight + d.todayWrong}`;
      }
      resolve(resp);
    });
  });
}

async function loadVocab() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: "GET_VOCAB" }, (resp) => {
      const list = (resp && resp.success) ? (resp.data.vocab || []) : [];
      const box = $("vocab-list");
      if (!box) return;
      if (list.length === 0) {
        box.innerHTML = '<div class="empty-vocab">No saved words yet. Click a word in the subtitles to save.</div>';
        box.style.display = "block";
        return resolve(list);
      }
      box.innerHTML = list.slice(-50).reverse().map((v) => `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:4px 0;border-bottom:1px solid #1f1f1f;font-size:12px">
          <span>${escapeHtml(v.word)} <span style="color:#666;font-size:10px">×${v.seenCount || 1}</span></span>
          <button class="btn btn-secondary" data-word="${escapeHtml(v.word)}" style="padding:3px 8px;font-size:10px">×</button>
        </div>
      `).join("");
      box.style.display = "block";
      box.querySelectorAll("button[data-word]").forEach((b) => {
        b.addEventListener("click", () => {
          chrome.runtime.sendMessage({ type: "REMOVE_WORD", payload: { word: b.dataset.word } }, () => {
            loadVocab();
            loadStats();
            showToast("Removed");
          });
        });
      });
      resolve(list);
    });
  });
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
}

function applyModeUI(mode) {
  document.querySelectorAll("#mode label").forEach((l) => {
    l.classList.toggle("on", l.dataset.mode === mode);
  });
}

function applyEnabledUI(on) {
  const t = $("enabled-toggle");
  if (!t) return;
  t.classList.toggle("on", on);
  $("onoff-label").textContent = on ? "ON" : "OFF";
}

function init() {
  chrome.storage.local.get(
    {
      nativeLang: null,
      targetLang: "ar",
      fromLang: "auto",
      enabled: true,
      mode: "bilingual",
      subtitleFontSize: 18,
      subPosition: 24,
      onboardingDone: false,
    },
    (r) => {
      if (!r.onboardingDone || !r.nativeLang) {
        showOnboarding();
        return;
      }
      fillSelect($("native-lang"), r.nativeLang);
      fillSelect($("from-lang"), r.fromLang, true);
      fillSelect($("target-lang"), r.targetLang);
      applyModeUI(r.mode);
      applyEnabledUI(r.enabled !== false);
      $("font-size").value = r.subtitleFontSize;
      $("font-size-val").textContent = r.subtitleFontSize;
      $("sub-position").value = r.subPosition;
      $("sub-position-val").textContent = r.subPosition;
    }
  );

  $("native-lang")?.addEventListener("change", (e) => {
    save("nativeLang", e.target.value);
    chrome.runtime.sendMessage({ type: "SET_NATIVE_LANG", payload: { lang: e.target.value } });
    showToast("Saved");
  });
  $("target-lang")?.addEventListener("change", (e) => {
    const v = e.target.value;
    save("targetLang", v);
    chrome.storage.local.get("fromLang", (r) => {
      sendToActive("LANG_CHANGED", { lang: v, fromLang: r.fromLang || "auto" });
    });
    showToast("Saved");
  });
  $("from-lang")?.addEventListener("change", (e) => {
    const v = e.target.value;
    save("fromLang", v);
    sendToActive("FROM_LANG_CHANGED", { lang: v });
    showToast(v === "auto" ? "Auto-detect source" : "From: " + v);
  });
  document.querySelectorAll("#mode label").forEach((l) => {
    l.addEventListener("click", () => {
      const m = l.dataset.mode;
      save("mode", m);
      applyModeUI(m);
      sendToActive("MODE_CHANGED", { mode: m });
    });
  });
  $("enabled-toggle")?.addEventListener("click", () => {
    const t = $("enabled-toggle");
    const on = !t.classList.contains("on");
    t.classList.toggle("on", on);
    $("onoff-label").textContent = on ? "ON" : "OFF";
    save("enabled", on);
    sendToActive("TOGGLE", { enabled: on });
  });
  $("dl-srt")?.addEventListener("click", () => downloadSubs("srt"));
  $("dl-vtt")?.addEventListener("click", () => downloadSubs("vtt"));
  $("start-quiz")?.addEventListener("click", () => {
    chrome.tabs.create({ url: chrome.runtime.getURL("src/quiz/quiz.html") });
  });
  $("view-vocab")?.addEventListener("click", () => {
    const box = $("vocab-list");
    if (!box) return;
    if (box.style.display === "block") {
      box.style.display = "none";
    } else {
      loadVocab();
    }
  });
  $("font-size")?.addEventListener("input", (e) => {
    const v = parseInt(e.target.value, 10);
    save("subtitleFontSize", v);
    $("font-size-val").textContent = v;
    sendToActive("STYLE_CHANGED");
  });
  $("sub-position")?.addEventListener("input", (e) => {
    const v = parseInt(e.target.value, 10);
    save("subPosition", v);
    $("sub-position-val").textContent = v;
    sendToActive("STYLE_CHANGED");
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes.vocab || changes.quizHistory || changes.streak) loadStats();
  });

  loadStats();
}

let obStep = 1;
function showOnboarding() {
  const hideSelectors = [".card", ".header", ".stats", ".btn-row", ".toast"];
  document.querySelectorAll(hideSelectors.join(",")).forEach((el) => {
    if (el.id === "onboarding" || el.id === "ob-nav") return;
    el.style.display = "none";
  });
  const ob = $("onboarding");
  if (ob) ob.style.display = "block";
  const nav = $("ob-nav");
  if (nav) nav.style.display = "flex";
  fillSelect($("ob-native"));
  fillSelect($("ob-from"), "auto", true);
  fillSelect($("ob-target"), "ar");
  updateObStep();
  $("ob-next")?.addEventListener("click", obNext);
  $("ob-back")?.addEventListener("click", obBack);
  $("ob-open")?.addEventListener("click", () => {
    chrome.tabs.create({ url: "https://www.youtube.com/" });
    window.close();
  });
}

function updateObStep() {
  for (let i = 1; i <= 3; i++) {
    const el = document.getElementById("ob-" + i);
    if (el) el.style.display = i === obStep ? "block" : "none";
  }
  $("ob-step").textContent = `Step ${obStep} of 3`;
  $("ob-back").style.display = obStep === 1 ? "none" : "";
  $("ob-next").textContent = obStep === 3 ? "Done" : "Next";
  if (obStep === 3) $("ob-next").onclick = obFinish;
  else $("ob-next").onclick = obNext;
}

function obNext() {
  if (obStep === 1) {
    const v = $("ob-native").value;
    if (!v) return;
    chrome.storage.local.set({ nativeLang: v });
  } else if (obStep === 2) {
    const v = $("ob-target").value;
    const f = $("ob-from").value || "auto";
    if (!v) return;
    chrome.storage.local.set({ targetLang: v, fromLang: f });
  }
  if (obStep < 3) { obStep++; updateObStep(); }
}

function obBack() {
  if (obStep > 1) { obStep--; updateObStep(); }
}

function obFinish() {
  const t = $("ob-target").value || "ar";
  const f = $("ob-from").value || "auto";
  chrome.storage.local.set({
    nativeLang: $("ob-native").value || "en",
    targetLang: t,
    fromLang: f,
    enabled: true,
    mode: "bilingual",
    onboardingDone: true,
  }, () => {
    window.close();
    chrome.runtime.sendMessage({ type: "SET_NATIVE_LANG", payload: { lang: $("ob-native").value || "en" } });
  });
}

document.addEventListener("DOMContentLoaded", init);
