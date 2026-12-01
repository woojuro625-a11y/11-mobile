import "./style.css";
import { translateImage, TranslateError, type ImageInput, type Translation } from "./translate";

const LANGUAGES = ["한국어", "English", "日本語", "简体中文", "繁體中文", "Español", "Français", "Deutsch", "Tiếng Việt", "ไทย"];
const MAX_EDGE = 1568; // Claude 비전 권장 최대 변 길이
const HISTORY_MAX = 30;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const els = {
  lang: $<HTMLSelectElement>("lang"),
  dropzone: $("dropzone"),
  preview: $<HTMLImageElement>("preview"),
  placeholder: $("placeholder"),
  pasteBtn: $<HTMLButtonElement>("pasteBtn"),
  fileInput: $<HTMLInputElement>("fileInput"),
  cameraInput: $<HTMLInputElement>("cameraInput"),
  status: $("status"),
  result: $("result"),
  srcLang: $("srcLang"),
  translated: $("translated"),
  notes: $("notes"),
  original: $("original"),
  copyBtn: $<HTMLButtonElement>("copyBtn"),
  retryBtn: $<HTMLButtonElement>("retryBtn"),
  historyList: $<HTMLUListElement>("historyList"),
  clearHistory: $<HTMLButtonElement>("clearHistory"),
  settingsBtn: $<HTMLButtonElement>("settingsBtn"),
  settings: $<HTMLDialogElement>("settings"),
  apiKey: $<HTMLInputElement>("apiKey"),
  autoCopy: $<HTMLInputElement>("autoCopy"),
  saveSettings: $<HTMLButtonElement>("saveSettings"),
};

// ---------- 저장소 (실패해도 앱은 동작) ----------
const store = {
  get(key: string): string | null {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  set(key: string, value: string) {
    try { localStorage.setItem(key, value); } catch { /* ignore */ }
  },
  remove(key: string) {
    try { localStorage.removeItem(key); } catch { /* ignore */ }
  },
};

type HistoryItem = Translation & { at: number; target: string };

function loadHistory(): HistoryItem[] {
  try { return JSON.parse(store.get("history") ?? "[]"); } catch { return []; }
}

// ---------- 상태 ----------
let currentImage: ImageInput | null = null;
let inflight: AbortController | null = null;
let lastText = "";

// ---------- 초기화 ----------
for (const l of LANGUAGES) els.lang.add(new Option(l, l));
els.lang.value = store.get("targetLang") ?? "한국어";
els.lang.addEventListener("change", () => {
  store.set("targetLang", els.lang.value);
  if (currentImage) void run();
});

els.autoCopy.checked = store.get("autoCopy") === "1";
renderHistory();

if (!store.get("apiKey")) openSettings();

// ---------- 이미지 입력 ----------
document.addEventListener("paste", (e) => {
  const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith("image/"));
  if (file) {
    e.preventDefault();
    void handleBlob(file);
  }
});

els.pasteBtn.addEventListener("click", async () => {
  try {
    const items = await navigator.clipboard.read();
    for (const item of items) {
      const type = item.types.find((t) => t.startsWith("image/"));
      if (type) return void handleBlob(await item.getType(type));
    }
    showStatus("클립보드에 이미지가 없어요. 먼저 화면을 캡처해 주세요.", "warn");
  } catch {
    showStatus("클립보드에 접근할 수 없어요. 길게 눌러 붙여넣기(Ctrl+V)하거나 사진 선택을 이용해 주세요.", "warn");
  }
});

for (const input of [els.fileInput, els.cameraInput]) {
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    if (file) void handleBlob(file);
    input.value = "";
  });
}

els.dropzone.addEventListener("dragover", (e) => {
  e.preventDefault();
  els.dropzone.classList.add("over");
});
els.dropzone.addEventListener("dragleave", () => els.dropzone.classList.remove("over"));
els.dropzone.addEventListener("drop", (e) => {
  e.preventDefault();
  els.dropzone.classList.remove("over");
  const file = [...(e.dataTransfer?.files ?? [])].find((f) => f.type.startsWith("image/"));
  if (file) void handleBlob(file);
});
els.dropzone.addEventListener("click", () => els.fileInput.click());

// 안드로이드 공유 → 서비스워커가 캐시에 넣어둔 이미지를 꺼냄
async function consumeSharedImage() {
  if (!new URLSearchParams(location.search).has("shared")) return;
  history.replaceState(null, "", location.pathname);
  try {
    const cache = await caches.open("share-target");
    const res = await cache.match("shared-image");
    if (res) {
      await cache.delete("shared-image");
      await handleBlob(await res.blob());
    }
  } catch {
    showStatus("공유된 이미지를 불러오지 못했어요.", "error");
  }
}

// ---------- 처리 ----------
async function handleBlob(blob: Blob) {
  try {
    currentImage = await prepareImage(blob);
  } catch {
    return showStatus("이미지를 읽을 수 없어요.", "error");
  }
  els.preview.src = `data:${currentImage.mediaType};base64,${currentImage.base64}`;
  els.preview.hidden = false;
  els.placeholder.hidden = true;
  await run();
}

/** 큰 캡처는 긴 변을 MAX_EDGE로 줄여 JPEG로 변환 (업로드·응답 속도 향상) */
async function prepareImage(blob: Blob): Promise<ImageInput> {
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // 투명 PNG 배경 처리
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
  return { base64: dataUrl.slice(dataUrl.indexOf(",") + 1), mediaType: "image/jpeg" };
}

async function run() {
  if (!currentImage) return;
  const apiKey = store.get("apiKey");
  if (!apiKey) {
    showStatus("먼저 설정에서 API 키를 입력해 주세요.", "warn");
    return openSettings();
  }

  inflight?.abort();
  const controller = new AbortController();
  inflight = controller;

  const target = els.lang.value;
  els.result.hidden = true;
  showStatus(`${target}(으)로 번역하는 중…`, "loading");

  try {
    const t = await translateImage(apiKey, currentImage, target, controller.signal);
    if (controller.signal.aborted) return;
    hideStatus();
    if (!t.has_text) return showStatus("이미지에서 글자를 찾지 못했어요.", "warn");
    renderResult(t);
    saveHistory({ ...t, at: Date.now(), target });
    if (els.autoCopy.checked) void copy(t.translated_text, true);
  } catch (err) {
    if (controller.signal.aborted) return;
    console.error(err);
    showStatus(err instanceof TranslateError ? err.message : "번역 중 알 수 없는 오류가 발생했어요.", "error");
  } finally {
    if (inflight === controller) inflight = null;
  }
}

// ---------- 렌더링 ----------
function renderResult(t: Translation) {
  lastText = t.translated_text;
  els.srcLang.textContent = `${t.source_language || "원문"} → ${els.lang.value}`;
  els.translated.textContent = t.translated_text;
  els.original.textContent = t.original_text;
  els.notes.textContent = t.notes ? `💡 ${t.notes}` : "";
  els.notes.hidden = !t.notes;
  els.result.hidden = false;
  els.result.scrollIntoView({ behavior: "smooth", block: "start" });
}

function saveHistory(item: HistoryItem) {
  const list = [item, ...loadHistory()].slice(0, HISTORY_MAX);
  store.set("history", JSON.stringify(list));
  renderHistory();
}

function renderHistory() {
  const list = loadHistory();
  els.historyList.replaceChildren();
  if (!list.length) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "아직 번역 기록이 없어요.";
    els.historyList.append(li);
    return;
  }
  for (const item of list) {
    const li = document.createElement("li");
    const time = document.createElement("time");
    time.textContent = new Date(item.at).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" });
    const text = document.createElement("p");
    text.textContent = item.translated_text;
    li.append(time, text);
    li.addEventListener("click", () => {
      currentImage = null;
      els.preview.hidden = true;
      els.placeholder.hidden = false;
      hideStatus();
      renderResult(item);
      els.srcLang.textContent = `${item.source_language} → ${item.target}`;
    });
    els.historyList.append(li);
  }
}

els.clearHistory.addEventListener("click", () => {
  if (confirm("번역 기록을 모두 지울까요?")) {
    store.remove("history");
    renderHistory();
  }
});

// ---------- 복사 ----------
async function copy(text: string, auto = false) {
  try {
    await navigator.clipboard.writeText(text);
    els.copyBtn.textContent = auto ? "자동 복사됨 ✓" : "복사됨 ✓";
    setTimeout(() => (els.copyBtn.textContent = "복사"), 1500);
  } catch {
    if (!auto) showStatus("복사하지 못했어요. 글자를 길게 눌러 직접 복사해 주세요.", "warn");
  }
}
els.copyBtn.addEventListener("click", () => void copy(lastText));
els.retryBtn.addEventListener("click", () => {
  if (currentImage) void run();
  else showStatus("기록 항목은 다시 번역할 수 없어요. 이미지를 다시 넣어 주세요.", "warn");
});

// ---------- 상태 표시 ----------
function showStatus(msg: string, kind: "loading" | "warn" | "error") {
  els.status.textContent = msg;
  els.status.className = `status ${kind}`;
  els.status.hidden = false;
}
function hideStatus() {
  els.status.hidden = true;
}

// ---------- 설정 ----------
function openSettings() {
  els.apiKey.value = store.get("apiKey") ?? "";
  if (!els.settings.open) els.settings.showModal();
}
els.settingsBtn.addEventListener("click", openSettings);
els.saveSettings.addEventListener("click", () => {
  const key = els.apiKey.value.trim();
  if (key) store.set("apiKey", key);
  else store.remove("apiKey");
  store.set("autoCopy", els.autoCopy.checked ? "1" : "0");
  if (key && currentImage && els.result.hidden) void run();
});

// ---------- PWA ----------
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
void consumeSharedImage();
