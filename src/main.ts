import {
  createIcons,
  Cpu,
  LayoutDashboard,
  Box,
  Sliders,
  Terminal,
  MessageSquare,
  DownloadCloud,
  HardDrive,
  Play,
  Square,
  RotateCcw,
  Download,
  RefreshCw,
  Search,
  CheckCircle,
  Copy,
  Trash2,
  FolderInput,
  Folder,
  Settings,
  Wrench,
  ChevronRight,
  ChevronLeft,
  Edit2,
  Plus,
  Check,
  X,
  Layers,
  Send,
  Bot,
  User,
  Sparkles,
  Monitor,
  Zap,
  Gauge,
  SlidersHorizontal,
  Boxes,
  Settings2,
  Brain,
  Image,
  Paperclip,
  Eye,
  FileJson,
  Globe,
  Maximize2,
  Minimize2,
} from "lucide";
import { marked } from "marked";
import hljs from "highlight.js/lib/common";
import "highlight.js/styles/github-dark.css";
import {
  LlamaService,
  events,
  type ServerStatus,
  type ProgressReport,
  type ChatMessage,
  type ServerConfig,
  type AppSettings,
  type InstalledVersionInfo,
  type LoraAdapterConfig,
  type RuntimeLoraInfo,
} from "./mygo";
import { showToast, showConfirm, initNativeContextMenu } from "./ui_native";
import {
  type ChatNode,
  type ChatSession,
  type Persona,
  getPersonas,
  saveCustomPersona,
  deleteCustomPersona,
  getPersonaById,
  loadAllSessions,
  saveSession,
  deleteSession,
  getActiveSessionId,
  setActiveSessionId,
  createNewSession,
  addMessageToSession,
  editMessageNode,
  regenerateAssistantNode,
  switchSiblingBranch,
  getActiveConversationPath,
  getSiblingInfo,
} from "./chat_tree";

function renderIcons(root?: ParentNode) {
  if (root && !root.querySelector("[data-lucide]")) {
    return;
  }
  createIcons({
    icons: {
      Cpu,
      LayoutDashboard,
      Box,
      Sliders,
      Terminal,
      MessageSquare,
      DownloadCloud,
      HardDrive,
      Play,
      Square,
      RotateCcw,
      Download,
      RefreshCw,
      Search,
      CheckCircle,
      Copy,
      Trash2,
      FolderInput,
      Folder,
      Settings,
      Wrench,
      ChevronRight,
      ChevronLeft,
      Edit2,
      Plus,
      Check,
      X,
      Layers,
      Send,
      Bot,
      User,
      Sparkles,
      Monitor,
      Zap,
      Gauge,
      SlidersHorizontal,
      Boxes,
      Settings2,
      Brain,
      Image,
      Paperclip,
      Eye,
      FileJson,
      Globe,
      Maximize2,
      Minimize2,
    },
  });
}

// Helpers
const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const $$ = (sel: string) => document.querySelectorAll<HTMLElement>(sel);

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function getExtensionForLang(lang: string): string {
  const map: Record<string, string> = {
    python: "py",
    py: "py",
    javascript: "js",
    js: "js",
    typescript: "ts",
    ts: "ts",
    golang: "go",
    go: "go",
    rust: "rs",
    rs: "rs",
    c: "c",
    cpp: "cpp",
    cplusplus: "cpp",
    csharp: "cs",
    cs: "cs",
    java: "java",
    html: "html",
    css: "css",
    scss: "scss",
    json: "json",
    yaml: "yaml",
    yml: "yml",
    xml: "xml",
    markdown: "md",
    md: "md",
    sql: "sql",
    shell: "sh",
    bash: "sh",
    sh: "sh",
    powershell: "ps1",
    ps1: "ps1",
    dockerfile: "dockerfile",
    php: "php",
    ruby: "rb",
    rb: "rb",
    lua: "lua",
    r: "r",
    swift: "swift",
    kotlin: "kt",
    kt: "kt",
    toml: "toml",
    ini: "ini",
    bat: "bat",
    cmd: "cmd",
  };
  return map[lang.toLowerCase()] || "txt";
}

function downloadSnippet(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

marked.setOptions({
  gfm: true,
  breaks: true,
});

marked.use({
  renderer: {
    code({ text, lang }) {
      const language = (lang || "").toLowerCase().trim();
      const cleanText = (text || "").replace(/^\s*[\r\n]+|[\r\n]+\s*$/g, "");
      let highlighted = "";
      if (language && hljs.getLanguage(language)) {
        try {
          highlighted = hljs.highlight(cleanText, { language }).value;
        } catch {
          highlighted = escapeHtml(cleanText);
        }
      } else if (!isStreamingMarkdownRender) {
        try {
          highlighted = hljs.highlightAuto(cleanText).value;
        } catch {
          highlighted = escapeHtml(cleanText);
        }
      } else {
        highlighted = escapeHtml(cleanText);
      }

      const isHtmlPreviewable =
        language === "html" ||
        language === "htm" ||
        language === "svg" ||
        (!language && /^\s*(?:<!doctype\s+html|<html[\s>])/i.test(cleanText));
      const displayLang = language || (isHtmlPreviewable ? "html" : "code");
      const ext = getExtensionForLang(displayLang);
      const defaultFilename = `snippet.${ext}`;
      const previewBtnHtml = isHtmlPreviewable
        ? `<button type="button" class="btn-code-preview" title="Toggle live HTML preview"><i data-lucide="eye"></i><span>Preview</span></button>`
        : "";

      return `<div class="code-block-container" data-lang="${displayLang}"><div class="code-block-header"><span class="code-block-lang">${displayLang}</span><div class="code-block-actions">${previewBtnHtml}<button type="button" class="btn-code-copy" title="Copy code snippet"><i data-lucide="copy"></i><span>Copy</span></button><button type="button" class="btn-code-expand" title="Expand code block"><i data-lucide="maximize-2"></i><span>Expand</span></button><button type="button" class="btn-code-wrap active" title="Toggle line wrapping"><i data-lucide="text-wrap"></i><span>Wrap</span></button><button type="button" class="btn-code-save" data-filename="${defaultFilename}" title="Save code to file"><i data-lucide="download"></i><span>Save</span></button></div></div><pre><code class="hljs ${language ? `language-${language}` : ""}">${highlighted}</code></pre></div>`;
    },
    html({ text }) {
      const trimmed = (text || "").trim();
      if (/^<br\s*\/?>$/i.test(trimmed) || /^<hr\s*\/?>$/i.test(trimmed)) {
        return text;
      }
      return escapeHtml(text || "");
    },
  },
});

function renderMarkdown(raw: string): string {
  if (!raw) return "";
  try {
    return marked.parse(raw, { async: false }) as string;
  } catch (err) {
    return escapeHtml(raw);
  }
}

let isStreamingMarkdownRender = false;
const PREF_AUTOSTART_CHAT = "llama_pref_autostart_chat";
const PREF_COLLAPSE_THINKING = "llama_pref_collapse_thinking";
const PREF_APP_THEME = "llama_app_theme";
const PREF_APP_MODE = "llama_app_mode";

function applyAppTheme(theme: string) {
  const valid = ["obsidian", "midnight", "nord", "emerald", "solarized", "paper", "amoled", "gray", "chatgpt", "claude"];
  const chosen = valid.includes(theme) ? theme : "obsidian";
  document.documentElement.setAttribute("data-theme", chosen);
  localStorage.setItem(PREF_APP_THEME, chosen);
  document.querySelectorAll<HTMLButtonElement>("[data-theme-choice]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-theme-choice") === chosen);
  });
}

function applyAppMode(mode: "manager" | "chat") {
  const shell = document.querySelector<HTMLElement>(".app-shell");
  if (!shell) return;
  const isChat = mode === "chat";
  shell.classList.toggle("chat-mode", isChat);
  localStorage.setItem(PREF_APP_MODE, mode);
  document.querySelectorAll<HTMLButtonElement>("[data-app-mode]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-app-mode") === mode);
  });
  if (isChat) {
    const chatNav = document.querySelector<HTMLElement>('.nav-link[data-tab="chat"]');
    if (chatNav && !chatNav.classList.contains("active")) {
      chatNav.click();
    }
    const pageTitle = document.querySelector<HTMLElement>("#page-title");
    if (pageTitle) pageTitle.textContent = "Chat Mode";
  } else {
    const activeNav = document.querySelector<HTMLElement>(".nav-link.active");
    const tabId = activeNav?.getAttribute("data-tab") || "dashboard";
    const titles: Record<string, string> = {
      dashboard: "Overview",
      models: "Models",
      config: "Configuration",
      logs: "Console Logs",
      chat: "Playground",
      updates: "Releases",
      settings: "Settings",
    };
    const pageTitle = document.querySelector<HTMLElement>("#page-title");
    if (pageTitle) pageTitle.textContent = titles[tabId] || "llama.cpp";
  }
}

const COMMON_TYPOS: Record<string, string> = {
  teh: "the", adn: "and", recieve: "receive", recieved: "received", seperate: "separate",
  definately: "definitely", definitly: "definitely", wich: "which", thier: "their",
  acheive: "achieve", beleive: "believe", occured: "occurred", untill: "until",
  becuase: "because", wierd: "weird", tommorow: "tomorrow", grammer: "grammar",
  enviroment: "environment", goverment: "government", independant: "independent",
  knowlege: "knowledge", necesary: "necessary", persue: "pursue", posible: "possible",
  refered: "referred", succesful: "successful", suprise: "surprise", truely: "truly",
  writting: "writing", genrate: "generate", genratation: "generation", genrating: "generating",
  rrouter: "router", toogle: "toggle", expaned: "expanded", clikc: "click",
  clik: "click", rigth: "right", shoudl: "should", woudl: "would", coudl: "could",
  exectly: "exactly", esextly: "exactly", optmised: "optimized", chnage: "change",
  configration: "configuration", playgorund: "playground", moden: "modern",
  asthetic: "aesthetic", surver: "server", entier: "entire", auppoer: "support",
  dont: "don't", cant: "can't", wont: "won't", didnt: "didn't", doesnt: "doesn't",
  wasnt: "wasn't", isnt: "isn't", arent: "aren't", shouldnt: "shouldn't",
  wouldnt: "wouldn't", couldnt: "couldn't", havent: "haven't", hasnt: "hasn't",
  im: "I'm", ive: "I've", youre: "you're", theyre: "they're", doesntt: "doesn't",
  alot: "a lot", tehre: "there", hte: "the", waht: "what", taht: "that",
  whit: "with", wiht: "with", fro: "for", fomr: "from",
  abotu: "about", accross: "across", begining: "beginning", calender: "calendar",
  commitee: "committee", concious: "conscious", embarass: "embarrass",
  existance: "existence", foregin: "foreign", freind: "friend", greatful: "grateful",
  guarentee: "guarantee", harras: "harass", imediately: "immediately",
  judgement: "judgment", liason: "liaison", maintainance: "maintenance",
  noticable: "noticeable", occassion: "occasion", paralell: "parallel",
  playwrigth: "playwright", publically: "publicly", reccomend: "recommend",
  relevent: "relevant", rythm: "rhythm", scedule: "schedule",
  similiar: "similar", strenght: "strength", tempurature: "temperature",
  usefull: "useful", wheter: "whether",
};

function fixCommonSpelling(text: string): { fixed: string; count: number } {
  let count = 0;
  const fixed = text.replace(/\b([A-Za-z]+)\b/g, (word) => {
    const lower = word.toLowerCase();
    const replacement = COMMON_TYPOS[lower];
    if (!replacement || replacement === lower) return word;
    count++;
    if (word === word.toUpperCase() && word.length > 1) return replacement.toUpperCase();
    if (word[0] === word[0]!.toUpperCase()) return replacement[0]!.toUpperCase() + replacement.slice(1);
    return replacement;
  });
  return { fixed, count };
}

function isAutoStartChatEnabled(): boolean {
  return localStorage.getItem(PREF_AUTOSTART_CHAT) === "true";
}

function isCollapseThinkingEnabled(): boolean {
  return localStorage.getItem(PREF_COLLAPSE_THINKING) === "true";
}

function getEffectiveServerUrls() {
  let host = (currentServerHost || document.querySelector<HTMLInputElement>("#cfg-host")?.value || "127.0.0.1").trim();
  if (!host || host === "0.0.0.0") host = "127.0.0.1";
  const port = currentServerPort || Number(document.querySelector<HTMLInputElement>("#cfg-port")?.value || document.querySelector<HTMLInputElement>("#quick-port")?.value || 8080);
  const webui = `http://${host}:${port}`;
  return {
    webui,
    base: `${webui}/v1`,
    chat: `${webui}/v1/chat/completions`,
  };
}

function updateEndpointURLs() {
  const urls = getEffectiveServerUrls();
  const webEl = document.querySelector<HTMLElement>("#url-webui");
  const baseEl = document.querySelector<HTMLElement>("#url-api-base");
  const chatEl = document.querySelector<HTMLElement>("#url-api-chat");
  if (webEl) webEl.textContent = urls.webui;
  if (baseEl) baseEl.textContent = urls.base;
  if (chatEl) chatEl.textContent = urls.chat;
}
let isServerRunning = false;
let currentServerHost = "127.0.0.1";
let currentServerPort = 8080;
let currentServerStatus: ServerStatus | null = null;
let chatHistory: ChatMessage[] = [];
// Last known recommended backend from hardware detection; used as the
// OS-appropriate fallback wherever a backend variant is displayed or
// preselected before the backend status is known.
let cachedRecommendedBackend = "cpu";

function fallbackBackend(): string {
  return cachedRecommendedBackend || "cpu";
}

interface AttachedImage {
  dataUrl: string;
  name: string;
  sizeFormatted: string;
}
let pendingChatImages: AttachedImage[] = [];

function formatBytes(b: number): string {
  if (b < 1024) return `${b} B`;
  const kb = b / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}

function isVisionActive(): boolean {
  if (isServerRunning) {
    return Boolean(currentServerStatus?.hasVision);
  }
  const mmVal = document.querySelector<HTMLInputElement>("#cfg-mmproj")?.value.trim();
  return Boolean(mmVal);
}

function updateVisionUI() {
  const active = isVisionActive();
  const attachBtn = document.querySelector<HTMLButtonElement>("#btn-chat-attach-image");
  const visionBadge = document.querySelector<HTMLElement>("#chat-vision-badge");
  const visionHint = document.querySelector<HTMLElement>("#chat-vision-hint");
  const chatInput = document.querySelector<HTMLTextAreaElement>("#chat-input");

  if (attachBtn) {
    attachBtn.style.display = "inline-flex";
    attachBtn.classList.toggle("vision-active", active);
    attachBtn.title = active
      ? "Attach Image (Vision Active)"
      : "Attach Image (Vision adaptor required)";
  }
  if (visionBadge) {
    visionBadge.style.display = active ? "inline-flex" : "none";
  }
  if (visionHint) {
    visionHint.style.display = active ? "inline-flex" : "none";
  }
  if (chatInput) {
    if (active) {
      chatInput.placeholder = "Send a message or ask about your image... (Enter to send, Shift+Enter for newline)";
    } else {
      chatInput.placeholder = "Send a message to your model... (Enter to send, Shift+Enter for newline)";
      if (pendingChatImages.length > 0) {
        pendingChatImages = [];
        renderChatImagePreviews();
      }
    }
  }
  renderIcons();
}

function renderChatImagePreviews() {
  const container = document.querySelector<HTMLElement>("#chat-image-previews");
  if (!container) return;

  if (pendingChatImages.length === 0) {
    container.style.display = "none";
    container.innerHTML = "";
    return;
  }

  container.style.display = "flex";
  container.innerHTML = "";

  pendingChatImages.forEach((img, idx) => {
    const card = document.createElement("div");
    card.className = "chat-image-thumb-card";

    const thumb = document.createElement("img");
    thumb.src = img.dataUrl;
    thumb.alt = img.name;
    thumb.className = "chat-image-thumb";

    const info = document.createElement("div");
    info.className = "chat-image-thumb-info";

    const nameSpan = document.createElement("span");
    nameSpan.className = "chat-image-thumb-name";
    nameSpan.textContent = img.name;

    const sizeSpan = document.createElement("span");
    sizeSpan.className = "chat-image-thumb-size";
    sizeSpan.textContent = img.sizeFormatted;

    info.appendChild(nameSpan);
    info.appendChild(sizeSpan);

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "chat-image-thumb-remove";
    removeBtn.title = "Remove image";
    removeBtn.innerHTML = `<i data-lucide="x"></i>`;
    removeBtn.addEventListener("click", () => {
      pendingChatImages.splice(idx, 1);
      renderChatImagePreviews();
    });

    card.appendChild(thumb);
    card.appendChild(info);
    card.appendChild(removeBtn);
    container.appendChild(card);
  });

  renderIcons();
}

function addChatImageFile(file: File) {
  if (!file.type.startsWith("image/")) {
    showToast("Please select a valid image file (PNG, JPEG, WebP, GIF, BMP).", "warning", "Invalid File");
    return;
  }
  if (!isVisionActive()) {
    showToast("Vision adaptor (--mmproj) is not attached. Attach a vision projector in Configuration to input images.", "warning", "Vision Adaptor Required");
    return;
  }
  if (pendingChatImages.length >= 4) {
    showToast("Maximum of 4 images can be attached per prompt.", "warning", "Limit Reached");
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    const dataUrl = e.target?.result as string;
    pendingChatImages.push({
      dataUrl,
      name: file.name,
      sizeFormatted: formatBytes(file.size),
    });
    renderChatImagePreviews();
  };
  reader.readAsDataURL(file);
}

function openImageModal(src: string) {
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";
  overlay.style.cssText = "display: flex; align-items: center; justify-content: center; z-index: 9999; background: rgba(0,0,0,0.85); cursor: zoom-out;";
  overlay.innerHTML = `
    <div style="position: relative; max-width: 90vw; max-height: 90vh;">
      <img src="${src}" style="max-width: 90vw; max-height: 90vh; border-radius: 8px; box-shadow: 0 10px 40px rgba(0,0,0,0.5); object-fit: contain;" />
      <button style="position: absolute; top: -14px; right: -14px; background: #ef4444; color: #fff; border: none; border-radius: 50%; width: 28px; height: 28px; cursor: pointer; font-size: 16px; font-weight: bold; display: flex; align-items: center; justify-content: center;">&times;</button>
    </div>
  `;
  overlay.addEventListener("click", () => overlay.remove());
  document.body.appendChild(overlay);
}

async function init() {
  renderIcons();
  setupTabs();
  setupSliders();
  setupEvents();
  setupChat();
  setupActions();
  setupInlineTest();
  initNativeContextMenu();
  setupSettings();
  setupTroubleshoot();

  await Promise.all([
    loadHardware(),
    loadBackendStatus(),
    loadModels(),
    loadConfig(),
    loadServerStatus(),
    loadLogs(),
    loadSettings(),
    renderInstalledVersions(),
    refreshBackendCapabilities(),
  ]);

  renderIcons();
}

// Tab navigation
function setupTabs() {
  $$(".nav-link").forEach((item) => {
    item.addEventListener("click", () => {
      const tabId = item.getAttribute("data-tab");
      if (!tabId) return;

      $$(".nav-link").forEach((i) => i.classList.remove("active"));
      item.classList.add("active");

      $$(".pane-view").forEach((p) => p.classList.remove("active"));
      const target = $(`#pane-${tabId}`);
      if (target) target.classList.add("active");

      const titles: Record<string, string> = {
        dashboard: "Overview",
        models: "Models",
        config: "Configuration",
        logs: "Console Logs",
        chat: "Playground",
        updates: "Releases",
        settings: "Settings",
      };
      const inChatMode = document.querySelector(".app-shell")?.classList.contains("chat-mode");
      $("#page-title").textContent = inChatMode ? "Chat Mode" : (titles[tabId] || "llama.cpp");

      if (tabId === "updates") loadReleases();
      if (tabId === "models") loadModels();
      if (tabId === "settings") loadSettings();
      if (tabId === "chat" && !isServerRunning && isAutoStartChatEnabled()) {
        const routerCheck = document.querySelector<HTMLInputElement>("#cfg-router-mode");
        const modelSel = document.querySelector<HTMLSelectElement>("#quick-model-select");
        if ((routerCheck && routerCheck.checked) || (modelSel && modelSel.value)) {
          showToast("Auto-starting llama-server for Playground...", "info", "Playground");
          void startServerHandler();
        }
      }

      renderIcons();
    });
  });

  $("#btn-go-to-releases")?.addEventListener("click", () => {
    const relNav = document.querySelector<HTMLElement>('[data-tab="updates"]');
    relNav?.click();
  });
}


let activeExecutionMode: "gpu" | "cpu" | "custom" = "gpu";
let detectedBlockCount = 0;

function updateGpuPresetActive(layers: number) {
  document.querySelectorAll<HTMLButtonElement>("#cfg-gpu-presets .preset-pill").forEach((btn) => {
    const l = btn.getAttribute("data-layers");
    const pct = btn.getAttribute("data-pct");
    let match = false;
    if (l !== null) {
      const target = Number(l);
      match = (target === 0 && layers === 0) || (target === 99 && layers >= 99);
    } else if (pct !== null && detectedBlockCount > 0) {
      const p = Number(pct);
      const expected = Math.round((detectedBlockCount * p) / 100);
      match = Math.abs(layers - expected) <= 1;
    }
    btn.classList.toggle("active", match);
  });
}

function setExecutionMode(mode: "gpu" | "cpu" | "custom", markDirty = true) {
  activeExecutionMode = mode;

  // Update segmented control buttons on Configuration tab
  document.querySelectorAll(".exec-mode-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-mode") === mode);
  });

  // Update 1-click quick buttons on Overview tab
  $<HTMLButtonElement>("#btn-quick-mode-gpu")?.classList.toggle("active", mode === "gpu");
  $<HTMLButtonElement>("#btn-quick-mode-cpu")?.classList.toggle("active", mode === "cpu");
  $<HTMLButtonElement>("#btn-quick-mode-custom")?.classList.toggle("active", mode === "custom");

  // Update badges
  const modeLabel = mode === "gpu" ? "GPU Only" : mode === "cpu" ? "CPU Only" : "Custom";
  const cfgBadge = $<HTMLElement>("#cfg-exec-mode-badge");
  if (cfgBadge) cfgBadge.textContent = modeLabel;
  const dashBadge = $<HTMLElement>("#dash-exec-mode-badge");
  if (dashBadge) dashBadge.textContent = modeLabel;

  const slider = $<HTMLInputElement>("#cfg-gpu-layers");
  const sliderVal = $<HTMLElement>("#cfg-gpu-layers-val");

  if (mode === "cpu") {
    if (slider) slider.value = "0";
    if (sliderVal) sliderVal.textContent = "0 (CPU Only)";
    updateGpuPresetActive(0);
  } else if (mode === "gpu") {
    const maxVal = detectedBlockCount > 0 ? detectedBlockCount : 99;
    if (slider) slider.value = String(maxVal);
    if (sliderVal) sliderVal.textContent = `${maxVal} (All Layers)`;
    updateGpuPresetActive(99);
  } else {
    if (slider && sliderVal) {
      sliderVal.textContent = slider.value;
      updateGpuPresetActive(Number(slider.value));
    }
  }

  if (markDirty) {
    saveCurrentModelConfigDebounced();
  }
}

function setupSliders() {
  const gpuSlider = $<HTMLInputElement>("#cfg-gpu-layers");
  const gpuVal = $("#cfg-gpu-layers-val");

  gpuSlider?.addEventListener("input", () => {
    const val = Number(gpuSlider.value);
    if (val === 0) {
      setExecutionMode("cpu", true);
    } else if (val >= 99 || (detectedBlockCount > 0 && val >= detectedBlockCount)) {
      setExecutionMode("gpu", true);
    } else {
      activeExecutionMode = "custom";
      document.querySelectorAll(".exec-mode-btn").forEach((btn) => {
        btn.classList.toggle("active", btn.getAttribute("data-mode") === "custom");
      });
      $<HTMLButtonElement>("#btn-quick-mode-gpu")?.classList.remove("active");
      $<HTMLButtonElement>("#btn-quick-mode-cpu")?.classList.remove("active");
      $<HTMLButtonElement>("#btn-quick-mode-custom")?.classList.add("active");
      const cfgBadge = $<HTMLElement>("#cfg-exec-mode-badge");
      if (cfgBadge) cfgBadge.textContent = "Custom";
      const dashBadge = $<HTMLElement>("#dash-exec-mode-badge");
      if (dashBadge) dashBadge.textContent = "Custom";
      if (gpuVal) gpuVal.textContent = String(val);
      updateGpuPresetActive(val);
      saveCurrentModelConfigDebounced();
    }
  });

  // Segmented control buttons on Configuration tab
  document.querySelectorAll<HTMLButtonElement>(".exec-mode-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = (btn.getAttribute("data-mode") || "gpu") as "gpu" | "cpu" | "custom";
      setExecutionMode(mode, true);
    });
  });

  // 1-Click Quick Execution Mode buttons on Overview tab
  $<HTMLButtonElement>("#btn-quick-mode-gpu")?.addEventListener("click", () => {
    setExecutionMode("gpu", true);
    showToast("Execution mode set to Only GPU (all layers offloaded).", "info", "GPU Mode Active");
  });
  $<HTMLButtonElement>("#btn-quick-mode-cpu")?.addEventListener("click", () => {
    setExecutionMode("cpu", true);
    showToast("Execution mode set to Only CPU (--device none, 0 VRAM used).", "info", "CPU Mode Active");
  });
  $<HTMLButtonElement>("#btn-quick-mode-custom")?.addEventListener("click", () => {
    setExecutionMode("custom", true);
    const navConfig = document.querySelector<HTMLElement>('[data-tab="config"]');
    navConfig?.click();
  });

  // Layer presets
  document.querySelectorAll<HTMLButtonElement>("#cfg-gpu-presets .preset-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      const layersAttr = btn.getAttribute("data-layers");
      const pctAttr = btn.getAttribute("data-pct");
      if (layersAttr !== null) {
        const layers = Number(layersAttr);
        if (layers === 0) {
          setExecutionMode("cpu", true);
        } else {
          setExecutionMode("gpu", true);
        }
      } else if (pctAttr !== null) {
        const pct = Number(pctAttr);
        const total = detectedBlockCount > 0 ? detectedBlockCount : 99;
        const target = Math.max(1, Math.round((total * pct) / 100));
        activeExecutionMode = "custom";
        if (gpuSlider) gpuSlider.value = String(target);
        if (gpuVal) gpuVal.textContent = `${target} (${pct}%)`;
        setExecutionMode("custom", false);
        updateGpuPresetActive(target);
        saveCurrentModelConfigDebounced();
      }
    });
  });

  const threadSlider = $<HTMLInputElement>("#cfg-threads");
  const threadVal = $("#cfg-threads-val");
  threadSlider?.addEventListener("input", () => {
    if (threadVal) threadVal.textContent = threadSlider.value;
  });
}

async function loadHardware() {
  try {
    const hw = await LlamaService.getHardware();
    cachedRecommendedBackend = hw.recommendedBackend || "cpu";
    const platEl = $("#hw-platform-tag");
    if (platEl) platEl.textContent = hw.platformDisplay || `${hw.os} (${hw.arch})`;

    $("#hw-gpu-name").textContent = hw.gpuName || "CPU Only";
    $("#hw-backend-tag").textContent = (hw.recommendedBackend || "cpu").toUpperCase();
    $("#hw-vram").textContent = hw.vram || "--";
    $("#dash-backend-val").textContent = `${(hw.recommendedBackend || "cpu").toUpperCase()} (${hw.gpuName || "CPU"})`;

    if (hw.threads) {
      const rec = Math.max(1, Math.min(16, Math.floor(hw.threads / 2)));
      $<HTMLInputElement>("#cfg-threads").value = String(rec);
      $("#cfg-threads-val").textContent = String(rec);
    }

    // Dynamic backend selection cards based on detected OS
    const isMac = hw.os === "darwin";
    const isLinux = hw.os === "linux";
    const cardMetal = document.getElementById("card-backend-metal");
    const cardCuda = document.getElementById("card-backend-cuda");
    const cardRocm = document.getElementById("card-backend-rocm");
    const cardVulkan = document.getElementById("card-backend-vulkan");

    if (cardMetal) cardMetal.style.display = isMac ? "flex" : "none";
    if (cardCuda) cardCuda.style.display = isMac ? "none" : "flex";
    if (cardRocm) cardRocm.style.display = isLinux || hw.hasRocm ? "flex" : "none";
    if (cardVulkan) cardVulkan.style.display = isMac ? "none" : "flex";
  } catch (err) {
    console.error("Hardware detection error:", err);
  }
}

async function loadBackendStatus() {
  try {
    const b = await LlamaService.getInstalledBackend();
    const alert = $("#backend-missing-alert");
    const badge = $("#backend-status-badge");
    const verText = $("#backend-version-text");
    const varText = $("#backend-variant-text");
    const uninstallBtn = document.querySelector<HTMLElement>("#btn-dash-uninstall-backend");

    if (b.installed) {
      alert.style.display = "none";
      badge.textContent = "Installed";
      badge.className = "tag-badge accent";
      verText.textContent = b.version || "Installed";
      varText.textContent = (b.variant || fallbackBackend()).toUpperCase();
      $("#dash-backend-val").textContent = `${(b.variant || fallbackBackend()).toUpperCase()} (${b.version || "Installed"})`;
      if (uninstallBtn) uninstallBtn.style.display = "inline-flex";
    } else {
      alert.style.display = "flex";
      badge.textContent = "Missing";
      badge.className = "tag-badge";
      verText.textContent = "None";
      varText.textContent = "Uninstalled";
      $("#dash-backend-val").textContent = "None (Uninstalled)";
      if (uninstallBtn) uninstallBtn.style.display = "none";
    }
  } catch (err) {
    console.error("Backend status error:", err);
  }
}

async function loadModels() {
  try {
    const models = await LlamaService.listModels();
    const quickSelect = $<HTMLSelectElement>("#quick-model-select");
    const tbody = $("#local-models-tbody");

    quickSelect.innerHTML = "";
    tbody.innerHTML = "";

    if (!models || models.length === 0) {
      quickSelect.innerHTML = `<option value="">(No models found in models/ folder)</option>`;
      tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-low); padding: 20px;">No models in models/ directory. Place .gguf files there or download below.</td></tr>`;
      return;
    }

    models.forEach((m) => {
      const opt = document.createElement("option");
      opt.value = m.path;
      opt.textContent = `${m.name} [${m.quant}] (${m.sizeFormatted})${m.isExternal ? " [Symlink]" : ""}`;
      quickSelect.appendChild(opt);

      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td style="font-weight: 500; font-family: var(--font-mono); font-size: 12px;" title="${m.path}">
          ${m.name}
          ${m.isExternal ? '<span class="tag-badge accent" style="font-size: 10px; margin-left: 6px;" title="Symbolic link (0 extra disk space used)">Symlink</span>' : ''}
        </td>
        <td><span class="tag-badge">${m.quant}</span></td>
        <td style="font-family: var(--font-mono);">${m.sizeFormatted}</td>
        <td style="color: var(--text-low); font-size: 11.5px;">${m.modifiedAt}</td>
        <td style="text-align: right;">
          <div style="display: inline-flex; gap: 6px;">
            <button class="btn btn-primary btn-sm btn-run-model" data-path="${m.path}" title="Load and start server with this model">
              <i data-lucide="play"></i>
              <span>Run</span>
            </button>
            <button class="btn btn-secondary btn-sm btn-sel-model" data-path="${m.path}">Select</button>
            <button class="btn btn-danger btn-sm btn-del-model" data-name="${m.name}" data-path="${m.path}" data-external="${m.isExternal ? "true" : "false"}">
              ${m.isExternal ? "Unlink" : "Delete"}
            </button>
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });

    if (!quickSelect.dataset.listenerAttached) {
      quickSelect.dataset.listenerAttached = "true";
      quickSelect.addEventListener("change", async () => {
        const selectedPath = quickSelect.value;
        if (selectedPath) {
          await loadConfigForModel(selectedPath);
        } else {
          updateConfigModelBadge("");
        }
      });
    }

    $$(".btn-run-model").forEach((b) => {
      b.addEventListener("click", async () => {
        const p = b.getAttribute("data-path");
        if (p) {
          quickSelect.value = p;
          await loadConfigForModel(p);
          const nav = document.querySelector<HTMLElement>('[data-tab="dashboard"]');
          nav?.click();
          await startServerHandler();
        }
      });
    });

    $$(".btn-sel-model").forEach((b) => {
      b.addEventListener("click", async () => {
        const p = b.getAttribute("data-path");
        if (p) {
          quickSelect.value = p;
          await loadConfigForModel(p);
          const nav = document.querySelector<HTMLElement>('[data-tab="dashboard"]');
          nav?.click();
        }
      });
    });

    const defSelect = document.querySelector<HTMLSelectElement>("#settings-default-model-select");
    if (defSelect) {
      const cur = defSelect.value;
      defSelect.innerHTML = `<option value="">(Auto-select first available model)</option>`;
      models.forEach((m) => {
        const opt = document.createElement("option");
        opt.value = m.path;
        opt.textContent = `${m.name} [${m.quant}] (${m.sizeFormatted})${m.isExternal ? " [Linked]" : ""}`;
        defSelect.appendChild(opt);
      });
      if (cur) defSelect.value = cur;
    }

    try {
      const s = await LlamaService.getSettings();
      if (defSelect && s.defaultModel) {
        defSelect.value = s.defaultModel;
      }
      if (s.defaultModel && Array.from(quickSelect.options).some((o) => o.value === s.defaultModel)) {
        quickSelect.value = s.defaultModel;
      }
    } catch {}

    const cfgModelSelect = document.querySelector<HTMLSelectElement>("#cfg-model-select");
    if (cfgModelSelect) {
      cfgModelSelect.innerHTML = quickSelect.innerHTML;
      cfgModelSelect.value = quickSelect.value;
    }

    if (quickSelect.value) {
      await loadConfigForModel(quickSelect.value);
    }

    const routerSelect = document.querySelector<HTMLSelectElement>("#chat-router-model-select");
    if (routerSelect) {
      const cur = routerSelect.value;
      routerSelect.innerHTML = "";
      models.forEach((m) => {
        const opt = document.createElement("option");
        const cleanId = m.name.replace(/\s*\([^)]+\)$/, "").replace(/\.gguf$/i, "");
        opt.value = cleanId;
        opt.textContent = `${m.name} [${m.quant}]`;
        routerSelect.appendChild(opt);
      });
      if (cur) routerSelect.value = cur;
      void syncRouterModelsFromServer();
    }

    $$(".btn-del-model").forEach((b) => {
      b.addEventListener("click", async () => {
        const name = b.getAttribute("data-name");
        const path = b.getAttribute("data-path") || name;
        const isExternal = b.getAttribute("data-external") === "true";
        if (!name) return;

        if (isServerRunning) {
          showToast("Please stop the running server before deleting or unlinking models.", "warning", "Server Running");
          return;
        }

        const title = isExternal ? "Unlink Model" : "Delete Local Model";
        const msg = isExternal
          ? `Remove "${name}" from llama.cpp Manager? (Your original file on disk will NOT be deleted).`
          : `Are you sure you want to permanently delete "${name}" from disk?`;

        const confirmed = await showConfirm(title, msg, isExternal ? "Unlink Model" : "Delete Model", true);
        if (confirmed) {
          try {
            await LlamaService.deleteModel(path || name);
            showToast(isExternal ? `Unlinked model ${name}` : `Deleted model ${name}`, "info");
            await loadModels();
          } catch (err: any) {
            showToast(`Delete failed: ${err.message || err}`, "error", "Delete Failed");
          }
        }
      });
    });

    renderIcons();
  } catch (err) {
    console.error("Load models error:", err);
  }
}


function updateConfigModelBadge(modelPath?: string) {
  const badgeText = document.querySelector<HTMLElement>("#config-model-badge-text");
  const hintText = document.querySelector<HTMLElement>("#config-save-hint");
  if (!badgeText) return;

  if (modelPath) {
    const baseName = modelPath.split(/[/\\]/).pop()?.replace(/\.gguf$/i, "") || "Model";
    badgeText.textContent = `${baseName}.json`;
    if (hintText) {
      hintText.textContent = `Saves to ${baseName}.json alongside model.`;
    }
  } else {
    badgeText.textContent = "Global Default";
    if (hintText) {
      hintText.textContent = "Saves to default server configuration.";
    }
  }
}

function collectConfigFromUI(overrideModelPath?: string): ServerConfig {
  const quickSelect = $<HTMLSelectElement>("#quick-model-select");
  return {
    modelPath: overrideModelPath !== undefined ? overrideModelPath : (quickSelect.value || ""),
    host: $<HTMLInputElement>("#cfg-host").value || "127.0.0.1",
    executionMode: activeExecutionMode,
    port: Number($<HTMLInputElement>("#quick-port").value || 8080),
    gpuLayers: activeExecutionMode === "cpu" ? 0 : Number($<HTMLInputElement>("#cfg-gpu-layers").value || 99),
    contextSize: Number($<HTMLInputElement>("#cfg-context")?.value || 4096),
    threads: Number($<HTMLInputElement>("#cfg-threads").value || 6),
    batchSize: Number($<HTMLInputElement>("#cfg-batch")?.value || 512),
    flashAttention: $<HTMLInputElement>("#cfg-flash-attn").checked,
    extraArgs: $<HTMLInputElement>("#cfg-extra-args").value,

    // Advanced Sampling
    temperature: Number($<HTMLInputElement>("#cfg-temp").value || 0.70),
    topP: Number($<HTMLInputElement>("#cfg-top-p").value || 0.90),
    topK: Number($<HTMLInputElement>("#cfg-top-k").value || 40),
    minP: Number($<HTMLInputElement>("#cfg-min-p").value || 0.05),
    typicalP: Number($<HTMLInputElement>("#cfg-typical").value || 1.00),
    repeatPenalty: Number($<HTMLInputElement>("#cfg-repeat-penalty").value || 1.10),
    repeatLastN: Number($<HTMLInputElement>("#cfg-repeat-last-n").value || 64),
    presencePenalty: Number($<HTMLInputElement>("#cfg-presence-penalty").value || 0.0),
    frequencyPenalty: Number($<HTMLInputElement>("#cfg-frequency-penalty").value || 0.0),
    maxPredict: Number($<HTMLInputElement>("#cfg-max-predict").value || -1),
    seed: Number($<HTMLInputElement>("#cfg-seed").value || -1),

    // Memory & KV Cache
    microBatchSize: Number($<HTMLInputElement>("#cfg-micro-batch").value || 512),
    cacheTypeK: $<HTMLSelectElement>("#cfg-cache-type-k").value || "f16",
    cacheTypeV: $<HTMLSelectElement>("#cfg-cache-type-v").value || "f16",
    noKvOffload: $<HTMLInputElement>("#cfg-no-kv-offload")?.checked ?? false,
    mlock: $<HTMLInputElement>("#cfg-mlock").checked,
    noMmap: $<HTMLInputElement>("#cfg-no-mmap").checked,
    moeMode: $<HTMLSelectElement>("#cfg-moe-mode")?.value || "default",
    moeCpuLayers: Number($<HTMLInputElement>("#cfg-moe-cpu-layers")?.value || 0),
    moeCacheMib: Number($<HTMLInputElement>("#cfg-moe-cache-mib")?.value || 0),
    moeCacheCpuShare: Number($<HTMLInputElement>("#cfg-moe-cache-cpu-share")?.value || 0),

    // Concurrency & Server
    parallelSlots: Number($<HTMLInputElement>("#cfg-parallel-slots").value || 1),
    contBatching: $<HTMLInputElement>("#cfg-cont-batching").checked,
    threadsHttp: Number($<HTMLInputElement>("#cfg-threads-http").value || 0),
    threadsBatch: Number($<HTMLInputElement>("#cfg-threads-batch").value || 0),
    embedding: $<HTMLInputElement>("#cfg-embedding").checked,
    metrics: $<HTMLInputElement>("#cfg-metrics").checked,

    // Multi-GPU & RoPE
    mainGpu: Number($<HTMLInputElement>("#cfg-main-gpu").value || 0),
    splitMode: $<HTMLSelectElement>("#cfg-split-mode").value || "none",
    ropeScaling: $<HTMLSelectElement>("#cfg-rope-scaling").value || "none",
    ropeScale: Number($<HTMLInputElement>("#cfg-rope-scale").value || 1.0),
    ropeFreqBase: Number($<HTMLInputElement>("#cfg-rope-freq-base").value || 0),

    // Router Mode
    routerMode: $<HTMLInputElement>("#cfg-router-mode")?.checked ?? false,
    modelsDir: $<HTMLInputElement>("#settings-models-dir")?.value || "",

    // Vision & Multimodal Projector
    mmprojPath: $<HTMLInputElement>("#cfg-mmproj")?.value || "",

    // Speculative Decoding & Drafter Model (MTP)
    draftModelPath: $<HTMLInputElement>("#cfg-draft-model")?.value || "",
    draftMaxTokens: Number($<HTMLInputElement>("#cfg-draft-tokens")?.value || 4),
    draftGpuLayers: Number($<HTMLInputElement>("#cfg-draft-layers")?.value || 99),
    draftSpecType: $<HTMLSelectElement>("#cfg-draft-type")?.value || "none",

    // Reasoning & Thinking Settings
    reasoningFormat: $<HTMLSelectElement>("#cfg-reasoning-format")?.value || "none",
    reasoningEffort: $<HTMLSelectElement>("#cfg-reasoning-effort")?.value || "default",
    enableJinja: $<HTMLInputElement>("#cfg-enable-jinja")?.checked ?? true,
    preserveThinking: $<HTMLInputElement>("#cfg-preserve-thinking")?.checked ?? false,

    // LoRA Adapters
    loraAdapters: [...activeLoraAdapters],
  };
}
let activeLoraAdapters: LoraAdapterConfig[] = [];
let loraDebounceTimer: any = null;

function renderLoraAdapters() {
  const containers = [
    document.querySelector<HTMLElement>("#lora-list-overview"),
    document.querySelector<HTMLElement>("#lora-list-config"),
  ];

  containers.forEach((container) => {
    if (!container) return;
    container.innerHTML = "";

    if (activeLoraAdapters.length === 0) {
      const empty = document.createElement("div");
      empty.className = "lora-empty-hint";
      empty.textContent = "No LoRA adapters attached. Click Add LoRA to link one.";
      container.appendChild(empty);
      return;
    }

    activeLoraAdapters.forEach((lora, idx) => {
      const row = document.createElement("div");
      row.className = "lora-row";

      const left = document.createElement("div");
      left.className = "lora-row-left";

      const check = document.createElement("input");
      check.type = "checkbox";
      check.className = "lora-row-check";
      check.checked = lora.enabled;
      check.title = lora.enabled ? "Disable LoRA adapter" : "Enable LoRA adapter";
      check.addEventListener("change", () => {
        lora.enabled = check.checked;
        updateLinkedModelsBadge();
        saveCurrentModelConfigDebounced();
        syncRuntimeLoraDebounced();
      });

      const info = document.createElement("div");
      info.className = "lora-row-info";

      const fileName = lora.path.split(/[\\/\\\\]/).pop() || lora.path;
      const name = document.createElement("div");
      name.className = "lora-row-name";
      name.textContent = fileName;
      name.title = lora.path;

      const pathEl = document.createElement("div");
      pathEl.className = "lora-row-path";
      pathEl.textContent = lora.path;
      pathEl.title = lora.path;

      info.appendChild(name);
      info.appendChild(pathEl);

      left.appendChild(check);
      left.appendChild(info);

      const right = document.createElement("div");
      right.className = "lora-row-right";

      const slider = document.createElement("input");
      slider.type = "range";
      slider.min = "0.0";
      slider.max = "2.0";
      slider.step = "0.05";
      const scaleVal = lora.scale !== undefined && lora.scale >= 0 ? lora.scale : 1.0;
      slider.value = String(scaleVal);
      slider.className = "lora-scale-slider";
      slider.title = `Scale: ${scaleVal.toFixed(2)}x`;

      const badge = document.createElement("span");
      badge.className = "lora-scale-badge";
      badge.textContent = `${scaleVal.toFixed(2)}x`;

      slider.addEventListener("input", () => {
        const val = parseFloat(slider.value);
        lora.scale = val;
        badge.textContent = `${val.toFixed(2)}x`;
        slider.title = `Scale: ${val.toFixed(2)}x`;
        saveCurrentModelConfigDebounced();
        syncRuntimeLoraDebounced();
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "lora-row-delete";
      delBtn.title = "Remove LoRA adapter";
      delBtn.innerHTML = `<i data-lucide="x"></i>`;
      delBtn.addEventListener("click", () => {
        activeLoraAdapters.splice(idx, 1);
        renderLoraAdapters();
        updateLinkedModelsBadge();
        saveCurrentModelConfigDebounced();
        syncRuntimeLoraDebounced();
      });

      right.appendChild(slider);
      right.appendChild(badge);
      right.appendChild(delBtn);

      row.appendChild(left);
      row.appendChild(right);
      container.appendChild(row);
    });
  });

  renderIcons();
}

function saveCurrentModelConfigDebounced() {
  const quickSelect = $<HTMLSelectElement>("#quick-model-select");
  const currentModel = quickSelect?.value;
  if (currentModel) {
    const cfg = collectConfigFromUI(currentModel);
    LlamaService.saveModelConfig(currentModel, cfg).catch(console.error);
  }
}

function syncRuntimeLoraDebounced() {
  if (!isServerRunning) return;
  if (loraDebounceTimer) clearTimeout(loraDebounceTimer);
  loraDebounceTimer = setTimeout(async () => {
    try {
      const serverLoras = await LlamaService.getRuntimeLoraAdapters();
      if (!serverLoras || serverLoras.length === 0) return;

      const updates: RuntimeLoraInfo[] = [];
      serverLoras.forEach((sl) => {
        const matched = activeLoraAdapters.find((al) => {
          if (!sl.path) return true;
          return al.path.toLowerCase().endsWith(sl.path.toLowerCase()) ||
                 sl.path.toLowerCase().endsWith(al.path.toLowerCase());
        });
        if (matched) {
          const effectiveScale = matched.enabled ? (matched.scale ?? 1.0) : 0.0;
          updates.push({ id: sl.id, scale: effectiveScale });
        }
      });

      if (updates.length > 0) {
        await LlamaService.setRuntimeLoraAdapters(updates);
        showToast("Live LoRA scale hot-swapped.", "info", "LoRA Hot-Swap");
      }
    } catch (err: any) {
      console.warn("Could not sync runtime LoRA scales:", err);
    }
  }, 200);
}


function updateLinkedModelsBadge() {
  const meta = document.querySelector<HTMLElement>("#dash-linked-meta");
  if (!meta) return;
  const mm = document.querySelector<HTMLInputElement>("#cfg-mmproj")?.value.trim();
  const dm = document.querySelector<HTMLInputElement>("#cfg-draft-model")?.value.trim();
  const specType = document.querySelector<HTMLSelectElement>("#cfg-draft-type")?.value || "none";
  const loraActiveCount = activeLoraAdapters.filter((l) => l.enabled && l.path.trim()).length;

  const parts: string[] = [];
  if (mm) parts.push("Vision");
  if (dm) parts.push("Drafter (MTP)");
  else if (specType && specType !== "none") parts.push(`Spec (${specType})`);
  if (loraActiveCount > 0) {
    parts.push(loraActiveCount === 1 ? "1 LoRA" : `${loraActiveCount} LoRAs`);
  }

  if (parts.length > 0) {
    meta.textContent = parts.join(" + ") + " active";
    meta.style.color = "var(--text-high)";
  } else {
    meta.textContent = "None active";
    meta.style.color = "var(--text-low)";
  }
  updateVisionUI();
}

async function syncRouterModelsFromServer() {
  if (!isServerRunning) return;
  const routerCheck = document.querySelector<HTMLInputElement>("#cfg-router-mode");
  if (!routerCheck || !routerCheck.checked) return;
  const routerSelect = document.querySelector<HTMLSelectElement>("#chat-router-model-select");
  if (!routerSelect) return;
  try {
    const ids = await LlamaService.getRouterModels();
    if (ids && ids.length > 0) {
      const cur = routerSelect.value;
      routerSelect.innerHTML = "";
      ids.forEach((id) => {
        const opt = document.createElement("option");
        opt.value = id;
        opt.textContent = id;
        routerSelect.appendChild(opt);
      });
      if (cur && ids.includes(cur)) routerSelect.value = cur;
    }
  } catch {
    // Keep local fallback list
  }
}

function updateRouterModeUI(enabled: boolean) {
  const routerWrap = document.querySelector<HTMLElement>("#chat-router-model-wrap");
  if (routerWrap) {
    routerWrap.style.display = enabled ? "flex" : "none";
  }
  if (enabled) {
    void syncRouterModelsFromServer();
  }
}

function updateContextPresetPills(val: number) {
  document.querySelectorAll<HTMLButtonElement>("#cfg-context-presets .preset-pill").forEach((pill) => {
    const pillVal = Number(pill.getAttribute("data-ctx"));
    if (pillVal === val) {
      pill.classList.add("active");
    } else {
      pill.classList.remove("active");
    }
  });
}

function updateMaxPredictPresetPills(val: number) {
  document.querySelectorAll<HTMLButtonElement>("#cfg-max-predict-presets .preset-pill").forEach((pill) => {
    const pillVal = Number(pill.getAttribute("data-max"));
    if (pillVal === val) {
      pill.classList.add("active");
    } else {
      pill.classList.remove("active");
    }
  });
}

function applyConfigToUI(cfg: ServerConfig) {
  if (cfg.host) {
    const hostEl = $<HTMLInputElement>("#cfg-host");
    if (hostEl) hostEl.value = cfg.host;
    currentServerHost = cfg.host;
  }
  if (cfg.port) {
    const portEl = $<HTMLInputElement>("#cfg-port");
    if (portEl) portEl.value = String(cfg.port);
    const qPort = $<HTMLInputElement>("#quick-port");
    if (qPort) qPort.value = String(cfg.port);
    currentServerPort = cfg.port;
  }
  if (cfg.gpuLayers !== undefined || cfg.executionMode) {
    const mode = (cfg.executionMode || (cfg.gpuLayers === 0 ? "cpu" : (cfg.gpuLayers !== undefined && cfg.gpuLayers < 99 && cfg.gpuLayers > 0 ? "custom" : "gpu"))) as "gpu" | "cpu" | "custom";
    if (cfg.gpuLayers !== undefined) {
      const gpuLayers = $<HTMLInputElement>("#cfg-gpu-layers");
      if (gpuLayers) gpuLayers.value = String(cfg.gpuLayers);
      const badge = $("#cfg-gpu-layers-val");
      if (badge) badge.textContent = String(cfg.gpuLayers);
    }
    setExecutionMode(mode, false);
  }
  if (cfg.contextSize) {
    const ctx = $<HTMLInputElement>("#cfg-context");
    if (ctx) ctx.value = String(cfg.contextSize);
    updateContextPresetPills(cfg.contextSize);
  }
  if (cfg.threads !== undefined) {
    const threads = $<HTMLInputElement>("#cfg-threads");
    if (threads) threads.value = String(cfg.threads);
    const tBadge = $("#cfg-threads-val");
    if (tBadge) tBadge.textContent = String(cfg.threads);
  }
  if (cfg.batchSize !== undefined) {
    const batchInput = $<HTMLInputElement>("#cfg-batch");
    if (batchInput) batchInput.value = String(cfg.batchSize);
  }
  if (cfg.flashAttention !== undefined) {
    const fa = $<HTMLInputElement>("#cfg-flash-attn");
    if (fa) fa.checked = cfg.flashAttention;
  }
  if (cfg.extraArgs !== undefined) {
    const extra = $<HTMLInputElement>("#cfg-extra-args");
    if (extra) extra.value = cfg.extraArgs;
  }

  const routerCheck = $<HTMLInputElement>("#cfg-router-mode");
  if (routerCheck && cfg.routerMode !== undefined) {
    routerCheck.checked = cfg.routerMode;
    updateRouterModeUI(cfg.routerMode);
  }

  // Advanced Sampling
  if (cfg.temperature !== undefined) {
    const el = $<HTMLInputElement>("#cfg-temp");
    if (el) el.value = String(cfg.temperature);
  }
  if (cfg.topP !== undefined) {
    const el = $<HTMLInputElement>("#cfg-top-p");
    if (el) el.value = String(cfg.topP);
  }
  if (cfg.topK !== undefined) {
    const el = $<HTMLInputElement>("#cfg-top-k");
    if (el) el.value = String(cfg.topK);
  }
  if (cfg.minP !== undefined) {
    const el = $<HTMLInputElement>("#cfg-min-p");
    if (el) el.value = String(cfg.minP);
  }
  if (cfg.typicalP !== undefined) {
    const el = $<HTMLInputElement>("#cfg-typical");
    if (el) el.value = String(cfg.typicalP);
  }
  if (cfg.repeatPenalty !== undefined) {
    const el = $<HTMLInputElement>("#cfg-repeat-penalty");
    if (el) el.value = String(cfg.repeatPenalty);
  }
  if (cfg.repeatLastN !== undefined) {
    const el = $<HTMLInputElement>("#cfg-repeat-last-n");
    if (el) el.value = String(cfg.repeatLastN);
  }
  if (cfg.presencePenalty !== undefined) {
    const el = $<HTMLInputElement>("#cfg-presence-penalty");
    if (el) el.value = String(cfg.presencePenalty);
  }
  if (cfg.frequencyPenalty !== undefined) {
    const el = $<HTMLInputElement>("#cfg-frequency-penalty");
    if (el) el.value = String(cfg.frequencyPenalty);
  }
  if (cfg.maxPredict !== undefined) {
    const el = $<HTMLInputElement>("#cfg-max-predict");
    if (el) el.value = String(cfg.maxPredict);
    updateMaxPredictPresetPills(cfg.maxPredict);
  }
  if (cfg.seed !== undefined) {
    const el = $<HTMLInputElement>("#cfg-seed");
    if (el) el.value = String(cfg.seed);
  }

  // Memory & KV Cache
  if (cfg.microBatchSize !== undefined) {
    const el = $<HTMLInputElement>("#cfg-micro-batch");
    if (el) el.value = String(cfg.microBatchSize);
  }
  if (cfg.cacheTypeK) {
    const el = $<HTMLSelectElement>("#cfg-cache-type-k");
    if (el) el.value = cfg.cacheTypeK;
  }
  if (cfg.cacheTypeV) {
    const el = $<HTMLSelectElement>("#cfg-cache-type-v");
    if (el) el.value = cfg.cacheTypeV;
  }
  if (cfg.noKvOffload !== undefined) {
    const el = document.querySelector<HTMLInputElement>("#cfg-no-kv-offload");
    if (el) el.checked = cfg.noKvOffload;
  }
  if (cfg.mlock !== undefined) {
    const el = $<HTMLInputElement>("#cfg-mlock");
    if (el) el.checked = cfg.mlock;
  }
  if (cfg.noMmap !== undefined) {
    const el = $<HTMLInputElement>("#cfg-no-mmap");
    if (el) el.checked = cfg.noMmap;
  }
  const moeModeEl = document.querySelector<HTMLSelectElement>("#cfg-moe-mode");
  if (moeModeEl) moeModeEl.value = cfg.moeMode || "default";
  const moeLayersEl = document.querySelector<HTMLInputElement>("#cfg-moe-cpu-layers");
  if (moeLayersEl && cfg.moeCpuLayers !== undefined) moeLayersEl.value = String(cfg.moeCpuLayers);
  const moeCacheEl = document.querySelector<HTMLInputElement>("#cfg-moe-cache-mib");
  if (moeCacheEl && cfg.moeCacheMib !== undefined) moeCacheEl.value = String(cfg.moeCacheMib);
  const moeShareEl = document.querySelector<HTMLInputElement>("#cfg-moe-cache-cpu-share");
  if (moeShareEl && cfg.moeCacheCpuShare !== undefined) moeShareEl.value = String(cfg.moeCacheCpuShare);

  // Concurrency & Server
  if (cfg.parallelSlots !== undefined) {
    const el = $<HTMLInputElement>("#cfg-parallel-slots");
    if (el) el.value = String(cfg.parallelSlots);
  }
  if (cfg.contBatching !== undefined) {
    const el = $<HTMLInputElement>("#cfg-cont-batching");
    if (el) el.checked = cfg.contBatching;
  }
  if (cfg.threadsHttp !== undefined) {
    const el = $<HTMLInputElement>("#cfg-threads-http");
    if (el) el.value = String(cfg.threadsHttp);
  }
  if (cfg.threadsBatch !== undefined) {
    const el = $<HTMLInputElement>("#cfg-threads-batch");
    if (el) el.value = String(cfg.threadsBatch);
  }
  if (cfg.embedding !== undefined) {
    const el = $<HTMLInputElement>("#cfg-embedding");
    if (el) el.checked = cfg.embedding;
  }
  if (cfg.metrics !== undefined) {
    const el = $<HTMLInputElement>("#cfg-metrics");
    if (el) el.checked = cfg.metrics;
  }

  // Multi-GPU & RoPE
  if (cfg.mainGpu !== undefined) {
    const el = $<HTMLInputElement>("#cfg-main-gpu");
    if (el) el.value = String(cfg.mainGpu);
  }
  if (cfg.splitMode) {
    const el = $<HTMLSelectElement>("#cfg-split-mode");
    if (el) el.value = cfg.splitMode;
  }
  if (cfg.ropeScaling) {
    const el = $<HTMLSelectElement>("#cfg-rope-scaling");
    if (el) el.value = cfg.ropeScaling;
  }
  if (cfg.ropeScale !== undefined) {
    const el = $<HTMLInputElement>("#cfg-rope-scale");
    if (el) el.value = String(cfg.ropeScale);
  }
  if (cfg.ropeFreqBase !== undefined) {
    const el = $<HTMLInputElement>("#cfg-rope-freq-base");
    if (el) el.value = String(cfg.ropeFreqBase);
  }

  // Vision Projector & Drafter Model (MTP)
  const mmprojInput = document.querySelector<HTMLInputElement>("#cfg-mmproj");
  if (mmprojInput && cfg.mmprojPath !== undefined) mmprojInput.value = cfg.mmprojPath;

  const draftInput = document.querySelector<HTMLInputElement>("#cfg-draft-model");
  if (draftInput && cfg.draftModelPath !== undefined) draftInput.value = cfg.draftModelPath;

  const draftTokens = document.querySelector<HTMLInputElement>("#cfg-draft-tokens");
  if (draftTokens && cfg.draftMaxTokens !== undefined) draftTokens.value = String(cfg.draftMaxTokens);

  const draftLayers = document.querySelector<HTMLInputElement>("#cfg-draft-layers");
  if (draftLayers && cfg.draftGpuLayers !== undefined) draftLayers.value = String(cfg.draftGpuLayers);

  const draftType = document.querySelector<HTMLSelectElement>("#cfg-draft-type");
  if (draftType && cfg.draftSpecType !== undefined) {
    draftType.value = cfg.draftSpecType;
    updateLinkedModelsBadge();
  }

  // Reasoning & Thinking Settings
  const rFormat = document.querySelector<HTMLSelectElement>("#cfg-reasoning-format");
  if (rFormat && cfg.reasoningFormat) rFormat.value = cfg.reasoningFormat;

  const rEffort = document.querySelector<HTMLSelectElement>("#cfg-reasoning-effort");
  if (rEffort && cfg.reasoningEffort) rEffort.value = cfg.reasoningEffort;

  const rJinja = document.querySelector<HTMLInputElement>("#cfg-enable-jinja");
  if (rJinja && cfg.enableJinja !== undefined) rJinja.checked = cfg.enableJinja;
  const rPreserve = document.querySelector<HTMLInputElement>("#cfg-preserve-thinking");
  if (rPreserve && cfg.preserveThinking !== undefined) rPreserve.checked = cfg.preserveThinking;

  // LoRA Adapters
  activeLoraAdapters = (cfg.loraAdapters && Array.isArray(cfg.loraAdapters)) ? [...cfg.loraAdapters] : [];
  renderLoraAdapters();

  updateLinkedModelsBadge();
  updateConfigModelBadge(cfg.modelPath);
}

async function handleAutoDetectConfig() {
  const quickSelect = $<HTMLSelectElement>("#quick-model-select");
  const modelPath = quickSelect?.value || "";
  if (!modelPath) {
    showToast("Please select a model on the Overview or Configuration tab first.", "warning", "No Model Selected");
    return;
  }

  try {
    showToast("Reading GGUF metadata...", "info", "Inspecting Model");
    const params = await LlamaService.detectModelParameters(modelPath);
    if (!params) {
      showToast("Could not extract GGUF metadata from the selected file.", "error", "Detection Failed");
      return;
    }

    // Apply detected parameters to the UI controls
    if (params.blockCount > 0) {
      detectedBlockCount = params.blockCount;
      const gpuInput = $<HTMLInputElement>("#cfg-gpu-layers");
      if (gpuInput) gpuInput.value = String(params.blockCount);
      const valBadge = $("#cfg-gpu-layers-val");
      if (valBadge) valBadge.textContent = String(params.blockCount);
      setExecutionMode(activeExecutionMode, false);
    }

    if (params.recommendedContext > 0) {
      const ctxInput = $<HTMLInputElement>("#cfg-context");
      if (ctxInput) {
        ctxInput.value = String(params.recommendedContext);
        updateContextPresetPills(params.recommendedContext);
      }
    }

    // Show native context badge and Max Native button if contextLength > 0
    const nativeCtxBadge = $("#cfg-native-context-badge");
    const btnMaxNative = $<HTMLButtonElement>("#btn-ctx-max-native");
    if (nativeCtxBadge && params.contextLength > 0) {
      const formatted = params.contextLength >= 1024 ? `${Math.round(params.contextLength / 1024)}k` : `${params.contextLength}`;
      nativeCtxBadge.textContent = `Native: ${formatted}`;
      nativeCtxBadge.style.display = "inline-block";
    }
    if (btnMaxNative && params.contextLength > 0) {
      btnMaxNative.style.display = "inline-block";
      btnMaxNative.setAttribute("data-ctx", String(params.contextLength));
    }

    if (params.temperature !== undefined && params.temperature !== null) {
      const tempInput = $<HTMLInputElement>("#cfg-temp");
      if (tempInput) tempInput.value = String(params.temperature);
    }
    if (params.topP !== undefined && params.topP !== null) {
      const topPInput = $<HTMLInputElement>("#cfg-top-p");
      if (topPInput) topPInput.value = String(params.topP);
    }
    if (params.topK !== undefined && params.topK !== null) {
      const topKInput = $<HTMLInputElement>("#cfg-top-k");
      if (topKInput) topKInput.value = String(params.topK);
    }
    if (params.minP !== undefined && params.minP !== null) {
      const minPInput = $<HTMLInputElement>("#cfg-min-p");
      if (minPInput) minPInput.value = String(params.minP);
    }
    if (params.repeatPenalty !== undefined && params.repeatPenalty !== null) {
      const repInput = $<HTMLInputElement>("#cfg-repeat-penalty");
      if (repInput) repInput.value = String(params.repeatPenalty);
    }

    if (params.ropeFreqBase && params.ropeFreqBase > 0) {
      const ropeInput = $<HTMLInputElement>("#cfg-rope-freq-base");
      if (ropeInput) ropeInput.value = String(params.ropeFreqBase);
    }
    if (params.ropeScale && params.ropeScale > 0) {
      const scaleInput = $<HTMLInputElement>("#cfg-rope-scale");
      if (scaleInput) scaleInput.value = String(params.ropeScale);
    }

    if (params.enableJinja) {
      const jinjaCheck = $<HTMLInputElement>("#cfg-enable-jinja");
      if (jinjaCheck) jinjaCheck.checked = true;
    }
    if (params.reasoningFormat && params.reasoningFormat !== "none") {
      const reasoningSelect = $<HTMLSelectElement>("#cfg-reasoning-format");
      if (reasoningSelect) reasoningSelect.value = params.reasoningFormat;
    }

    if (params.hasMtp) {
      const draftType = $<HTMLSelectElement>("#cfg-draft-type");
      if (draftType) {
        draftType.value = params.draftSpecType || "draft-mtp";
      }
      updateLinkedModelsBadge();
    }

    if (params.mmprojPath) {
      const mmprojInput = $<HTMLInputElement>("#cfg-mmproj");
      if (mmprojInput) {
        mmprojInput.value = params.mmprojPath;
        updateLinkedModelsBadge();
      }
    }

    // Auto-save to model's .json configuration file
    const currentCfg = collectConfigFromUI(modelPath);
    await LlamaService.saveModelConfig(modelPath, currentCfg);
    updateConfigModelBadge(modelPath);

    showToast(
      params.summary,
      "success",
      `Loaded & Saved: ${params.architecture.toUpperCase()}`
    );
  } catch (err: any) {
    console.error("Auto-detect failed:", err);
    showToast(err.message || String(err), "error", "Detection Failed");
  }
}

async function loadConfigForModel(modelPath: string) {
  const cfgModelSelect = document.querySelector<HTMLSelectElement>("#cfg-model-select");
  if (cfgModelSelect && cfgModelSelect.value !== modelPath && Array.from(cfgModelSelect.options).some((o) => o.value === modelPath)) {
    cfgModelSelect.value = modelPath;
  }
  if (!modelPath) {
    updateConfigModelBadge("");
    return;
  }
  updateConfigModelBadge(modelPath);

  try {
    const cfg = await LlamaService.getModelConfig(modelPath);
    applyConfigToUI(cfg);

    // If mmprojPath wasn't saved in the config, try autodetecting an adjacent projector
    const mmprojInput = document.querySelector<HTMLInputElement>("#cfg-mmproj");
    if (mmprojInput && !mmprojInput.value.trim()) {
      try {
        const detected = await LlamaService.autoDetectMMProj(modelPath);
        if (detected) {
          mmprojInput.value = detected;
          updateLinkedModelsBadge();
          showToast(`Auto-linked vision projector: ${detected.split(/[\/\\]/).pop()}`, "info", "Vision Projector Found");
        }
      } catch {}
    }

    // Inspect GGUF in background to update native context badge and Max Native button
    try {
      const params = await LlamaService.detectModelParameters(modelPath);
      const nativeCtxBadge = $("#cfg-native-context-badge");
      const btnMaxNative = $<HTMLButtonElement>("#btn-ctx-max-native");
      if (params && params.contextLength > 0) {
        if (nativeCtxBadge) {
          const formatted = params.contextLength >= 1024 ? `${Math.round(params.contextLength / 1024)}k` : `${params.contextLength}`;
          nativeCtxBadge.textContent = `Native: ${formatted}`;
          nativeCtxBadge.style.display = "inline-block";
        }
        if (btnMaxNative) {
          btnMaxNative.style.display = "inline-block";
          btnMaxNative.setAttribute("data-ctx", String(params.contextLength));
        }
      } else {
        if (nativeCtxBadge) nativeCtxBadge.style.display = "none";
        if (btnMaxNative) btnMaxNative.style.display = "none";
      }
    } catch {}
  } catch (err) {
    console.error("Failed to load model config for", modelPath, err);
  }
}

async function loadConfig() {
  try {
    const quickSelect = $<HTMLSelectElement>("#quick-model-select");
    const activeModel = quickSelect?.value;
    if (activeModel) {
      await loadConfigForModel(activeModel);
    } else {
      const cfg = await LlamaService.getServerConfig();
      applyConfigToUI(cfg);
    }

    const routerCheck = $<HTMLInputElement>("#cfg-router-mode");
    if (routerCheck && !routerCheck.dataset.listenerAttached) {
      routerCheck.dataset.listenerAttached = "true";
      routerCheck.addEventListener("change", () => {
        updateRouterModeUI(routerCheck.checked);
      });
    }
  } catch (err) {
    console.error("Load config error:", err);
  }
}


async function loadServerStatus() {
  try {
    const st = await LlamaService.getServerStatus();
    updateServerUI(st);
  } catch (err) {
    console.error("Server status error:", err);
  }
}

function updateServerUI(st: ServerStatus) {
  isServerRunning = st.running;
  currentServerStatus = st;
  if (st.host) currentServerHost = st.host;
  if (st.port) currentServerPort = st.port;
  updateVisionUI();
  const pill = $("#server-status-pill");
  const pillText = $("#server-status-text");
  const quickBtn = $("#btn-quick-toggle");
  const quickBtnText = $("#btn-quick-toggle-text");
  const dashStart = $("#btn-dash-start");
  const dashStop = $("#btn-dash-stop");
  const dashStatus = $("#dash-status-val");
  const dashUptime = $("#dash-uptime");
  const dashModel = $("#dash-model-val");
  const dashPort = $("#dash-port-val");

  if (st.running) {
    pill.className = "status-indicator online";
    pillText.textContent = `Running (${st.host}:${st.port})`;
    quickBtn.className = "btn btn-danger btn-sm";
    quickBtnText.textContent = "Stop";
    dashStart.style.display = "none";
    dashStop.style.display = "inline-flex";
    dashStatus.textContent = "Active";
    dashStatus.style.color = "var(--status-green)";
    dashUptime.textContent = `PID ${st.pid} · Uptime ${formatUptime(st.uptimeSeconds)}`;
    dashModel.textContent = st.activeModel || "Loaded";
    dashPort.textContent = `${st.host}:${st.port}`;

    const dashLayers = $<HTMLElement>("#dash-gpu-layers");
    if (dashLayers) {
      if (st.executionMode === "cpu" || st.gpuLayers === 0) {
        dashLayers.textContent = "CPU Only (0 Layers)";
      } else if (st.executionMode === "gpu" || st.gpuLayers >= 99) {
        dashLayers.textContent = "GPU Only (All Layers)";
      } else {
        dashLayers.textContent = `${st.gpuLayers} Layers (Hybrid)`;
      }
    }

    const dashExecBadge = $<HTMLElement>("#dash-exec-mode-badge");
    if (dashExecBadge) {
      const m = st.executionMode || (st.gpuLayers === 0 ? "cpu" : "gpu");
      dashExecBadge.textContent = m === "cpu" ? "CPU Only" : m === "gpu" ? "GPU Only" : "Custom";
    }

    const activeMode = st.executionMode || (st.gpuLayers === 0 ? "cpu" : "gpu");
    $<HTMLButtonElement>("#btn-quick-mode-gpu")?.classList.toggle("active", activeMode === "gpu");
    $<HTMLButtonElement>("#btn-quick-mode-cpu")?.classList.toggle("active", activeMode === "cpu");
    $<HTMLButtonElement>("#btn-quick-mode-custom")?.classList.toggle("active", activeMode === "custom");
    const chatBadge = $("#chat-active-model-badge");
    if (chatBadge) {
      const modelName = st.activeModel ? st.activeModel.split("/").pop()!.split("\\").pop()! : "Active";
      chatBadge.innerHTML = `<i data-lucide="cpu"></i><span>${modelName}</span>`;
      renderIcons();
    }
  } else {
    pill.className = "status-indicator";
    pillText.textContent = st.errorMsg ? "Crashed / Error" : "Stopped";
    quickBtn.className = "btn btn-primary btn-sm";
    quickBtnText.textContent = "Start Server";
    dashStart.style.display = "inline-flex";
    dashStop.style.display = "none";
    if (st.errorMsg) {
      dashStatus.textContent = "Error";
      dashStatus.style.color = "var(--status-red)";
      dashUptime.textContent = st.errorMsg;
    } else {
      dashStatus.textContent = "Idle";
      dashStatus.style.color = "var(--text-high)";
      dashUptime.textContent = "Not running";
    }
    const chatBadge = $("#chat-active-model-badge");
    if (chatBadge) {
      chatBadge.innerHTML = `<i data-lucide="cpu"></i><span>Offline</span>`;
      renderIcons();
    }
  }
}


function formatUptime(sec: number) {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m < 60) return `${m}m ${s}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

const MAX_UI_LOG_LINES = 500;
let uiLogLines: string[] = [];
let logFlushScheduled = false;

function scheduleLogFlush() {
  if (logFlushScheduled) return;
  logFlushScheduled = true;
  requestAnimationFrame(() => {
    logFlushScheduled = false;
    const term = document.querySelector<HTMLElement>("#terminal-logs");
    if (!term) return;
    const wasNearBottom = (term.scrollHeight - term.scrollTop - term.clientHeight) < 80;
    term.textContent = uiLogLines.join("\n");
    if (wasNearBottom) {
      term.scrollTop = term.scrollHeight;
    }
  });
}

async function loadLogs() {
  try {
    const logs = await LlamaService.getRecentLogs();
    if (logs && logs.length > 0) {
      uiLogLines = logs.slice(-MAX_UI_LOG_LINES);
      const term = $("#terminal-logs");
      term.textContent = uiLogLines.join("\n");
      term.scrollTop = term.scrollHeight;
    }
  } catch (err) {
    console.error("Load logs error:", err);
  }
}

function setupEvents() {
  events.serverLog.on((line) => {
    uiLogLines.push(line);
    if (uiLogLines.length > MAX_UI_LOG_LINES) {
      uiLogLines.splice(0, uiLogLines.length - MAX_UI_LOG_LINES);
    }
    scheduleLogFlush();
  });

  events.serverStatus.on((st) => {
    updateServerUI(st);
  });

  events.downloadProgress.on((p: ProgressReport) => {
    const overlay = $("#progress-overlay");
    if (p.status === "completed") {
      overlay.classList.remove("active");
      loadBackendStatus();
      loadModels();
      return;
    }

    if (p.status === "downloading" || p.status === "extracting") {
      overlay.classList.add("active");
      $("#prog-task").textContent = p.status === "extracting" ? "Extracting..." : "Downloading...";
      $("#prog-item").textContent = p.itemName;
      $("#prog-pct").textContent = `${p.percent.toFixed(0)}%`;
      $("#prog-fill").style.width = `${p.percent}%`;
      $("#prog-speed").textContent = `${p.speedMBps.toFixed(1)} MB/s`;

      const mbRead = (p.bytesRead / (1024 * 1024)).toFixed(0);
      const mbTotal = (p.totalBytes / (1024 * 1024)).toFixed(0);
      $("#prog-bytes").textContent = `${mbRead} / ${mbTotal} MB`;
    }
  });
}

  // Start Server
async function startServerHandler() {
  const dashStart = document.querySelector<HTMLButtonElement>("#btn-dash-start");
  const quickBtn = document.querySelector<HTMLButtonElement>("#btn-quick-toggle");

  // 1. Verify backend installation
  try {
    const backendStatus = await LlamaService.getInstalledBackend();
    if (!backendStatus.installed) {
      showToast("Backend executable not found. Please install a backend variant in Overview or Settings first.", "warning", "Backend Missing");
      return;
    }
  } catch {
    // Continue to attempt start
  }

  // 2. Verify model selection or Router Mode
  const routerCheck = $<HTMLInputElement>("#cfg-router-mode");
  const routerEnabled = routerCheck ? routerCheck.checked : false;

  const quickSelect = $<HTMLSelectElement>("#quick-model-select");
  const modelPath = quickSelect.value;
  if (!routerEnabled && !modelPath) {
    showToast("No model selected. Import, download, or select a .gguf model in models/ first, or enable Router Mode in Configuration.", "warning", "Model Required");
    return;
  }

  const cfg = collectConfigFromUI(modelPath);

  if (dashStart) dashStart.disabled = true;
  if (quickBtn) quickBtn.disabled = true;

  try {
    await LlamaService.startServer(cfg);
    if (routerEnabled) {
      setTimeout(() => { void syncRouterModelsFromServer(); }, 400);
    }
    showToast(routerEnabled ? "llama-server started in Router Mode" : `llama-server started with model ${modelPath.split(/[/\\]/).pop()}`, "success", "Server Running");
  } catch (err: any) {
    showToast(`Launch error: ${err.message || err}`, "error", "Start Failed", 8000);
    loadLogs();
  } finally {
    if (dashStart) dashStart.disabled = false;
    if (quickBtn) quickBtn.disabled = false;
  }
}

async function stopServerHandler() {
  try {
    await LlamaService.stopServer();
    showToast("llama-server process stopped.", "info", "Server Stopped");
  } catch (err: any) {
    showToast(`Stop error: ${err.message || err}`, "error", "Stop Failed");
  }
}

function setupActions() {
  // GGUF File Import
  const handleImport = async () => {
    try {
      const imported = await LlamaService.importModelDialog();
      if (!imported) return; // user cancelled dialog

      await loadModels();
      const quickSelect = $<HTMLSelectElement>("#quick-model-select");
      quickSelect.value = imported.path;
      await loadConfigForModel(imported.path);
      showToast(`Imported model: ${imported.name} (${imported.sizeFormatted})`, "success", "Model Imported");
    } catch (err: any) {
      showToast(`Import failed: ${err.message || err}`, "error", "Import Error");
    }
  };

  $("#btn-import-gguf-dash")?.addEventListener("click", handleImport);
  $("#btn-import-gguf-models")?.addEventListener("click", handleImport);

  // Vision Projector Browse / Clear
  $("#btn-browse-mmproj")?.addEventListener("click", async () => {
    try {
      const selected = await LlamaService.selectFileDialog("Select Vision Projector (CLIP GGUF)", "Vision Projector GGUF", "gguf");
      if (selected) {
        const input = document.querySelector<HTMLInputElement>("#cfg-mmproj");
        if (input) input.value = selected;
        updateLinkedModelsBadge();
        showToast(`Linked vision projector: ${selected.split(/[/\\]/).pop()}`, "success", "Vision Linked");
      }
    } catch (err: any) {
      showToast(`Failed to select vision projector: ${err.message || err}`, "error", "Select Error");
    }
  });

  $("#btn-clear-mmproj")?.addEventListener("click", () => {
    const input = document.querySelector<HTMLInputElement>("#cfg-mmproj");
    if (input) input.value = "";
    updateLinkedModelsBadge();
    showToast("Cleared vision projector link.", "info");
  });

  // Drafter Model Browse / Clear
  $("#btn-browse-draft-model")?.addEventListener("click", async () => {
    try {
      const selected = await LlamaService.selectFileDialog("Select Drafter Model for Speculative Decoding", "Drafter Model GGUF", "gguf");
      if (selected) {
        const input = document.querySelector<HTMLInputElement>("#cfg-draft-model");
        if (input) input.value = selected;
        updateLinkedModelsBadge();
        showToast(`Linked drafter model: ${selected.split(/[/\\]/).pop()}`, "success", "Drafter Linked");
      }
    } catch (err: any) {
      showToast(`Failed to select drafter model: ${err.message || err}`, "error", "Select Error");
    }
  });

  $("#btn-clear-draft-model")?.addEventListener("click", () => {
    const input = document.querySelector<HTMLInputElement>("#cfg-draft-model");
    if (input) input.value = "";
    updateLinkedModelsBadge();
    showToast("Cleared drafter model link.", "info");
  });

  // LoRA Adapters Add Handlers
  async function handleAddLora() {
    try {
      const selected = await LlamaService.selectFileDialog("Select LoRA Adapter (GGUF)", "LoRA Adapter GGUF", "gguf");
      if (selected) {
        const existing = activeLoraAdapters.find((l) => l.path === selected);
        if (existing) {
          showToast(`LoRA adapter "${selected.split(/[\\/\\\\]/).pop()}" is already attached.`, "info", "Already Attached");
          return;
        }
        activeLoraAdapters.push({
          path: selected,
          scale: 1.0,
          enabled: true,
        });
        renderLoraAdapters();
        updateLinkedModelsBadge();
        saveCurrentModelConfigDebounced();
        if (isServerRunning) {
          showToast(`Attached "${selected.split(/[\\/\\\\]/).pop()}". Restart server to load weights into memory.`, "info", "LoRA Added");
        } else {
          showToast(`Attached LoRA adapter: ${selected.split(/[\\/\\\\]/).pop()}`, "success", "LoRA Attached");
        }
      }
    } catch (err: any) {
      showToast(`Failed to select LoRA adapter: ${err.message || err}`, "error", "Select Error");
    }
  }

  $("#btn-add-lora-overview")?.addEventListener("click", handleAddLora);
  $("#btn-add-lora-config")?.addEventListener("click", handleAddLora);

  $("#btn-dash-start")?.addEventListener("click", startServerHandler);
  $("#btn-dash-stop")?.addEventListener("click", stopServerHandler);
  $("#btn-quick-toggle")?.addEventListener("click", () => {
    if (isServerRunning) stopServerHandler();
    else startServerHandler();
  });

  $("#btn-dash-restart")?.addEventListener("click", async () => {
    if (isServerRunning) await stopServerHandler();
    setTimeout(startServerHandler, 800);
  });

  $("#btn-refresh-models").addEventListener("click", loadModels);

  $("#btn-save-config").addEventListener("click", async () => {
    const cfg = collectConfigFromUI();
    try {
      if (cfg.modelPath) {
        await LlamaService.saveModelConfig(cfg.modelPath, cfg);
        const fileName = cfg.modelPath.split(/[\/\\]/).pop()?.replace(/\.gguf$/i, "") + ".json";
        showToast(`Saved parameters to ${fileName}`, "success", "Model Config Saved");
      } else {
        await LlamaService.saveServerConfig(cfg);
        showToast("Global configuration saved successfully.", "success", "Settings Saved");
      }
    } catch (err: any) {
      showToast(`Failed to save configuration: ${err.message || err}`, "error", "Save Failed");
    }
  });

  // Auto-detect GGUF parameters buttons (top & bottom)
  $("#btn-autodetect-config")?.addEventListener("click", handleAutoDetectConfig);
  $("#btn-autodetect-config-bottom")?.addEventListener("click", handleAutoDetectConfig);

  // Preset pill listeners for Context Size
  document.querySelectorAll<HTMLButtonElement>("#cfg-context-presets .preset-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      const val = Number(pill.getAttribute("data-ctx"));
      const input = $<HTMLInputElement>("#cfg-context");
      if (input && val > 0) {
        input.value = String(val);
        updateContextPresetPills(val);
      }
    });
  });

  $<HTMLInputElement>("#cfg-context")?.addEventListener("input", (e) => {
    const val = Number((e.target as HTMLInputElement).value);
    updateContextPresetPills(val);
  });

  // Preset pill listeners for Max Tokens
  document.querySelectorAll<HTMLButtonElement>("#cfg-max-predict-presets .preset-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      const val = Number(pill.getAttribute("data-max"));
      const input = $<HTMLInputElement>("#cfg-max-predict");
      if (input) {
        input.value = String(val);
        updateMaxPredictPresetPills(val);
      }
    });
  });

  $<HTMLInputElement>("#cfg-max-predict")?.addEventListener("input", (e) => {
    const val = Number((e.target as HTMLInputElement).value);
    updateMaxPredictPresetPills(val);
  });

  $("#btn-clear-logs").addEventListener("click", () => {
    uiLogLines = [];
    $("#terminal-logs").textContent = "";
  });
  $("#btn-copy-logs").addEventListener("click", () => {
    navigator.clipboard.writeText($("#terminal-logs").textContent || "");
  });

  // Curated downloads
  $$("[data-download-url]").forEach((b) => {
    b.addEventListener("click", async () => {
      const url = b.getAttribute("data-download-url");
      const filename = b.getAttribute("data-filename");
      if (!url || !filename) return;

      b.setAttribute("disabled", "true");
      try {
        await LlamaService.downloadModel(url, filename);
      } catch (err: any) {
        showToast(`Download failed: ${err.message || err}`, "error", "Download Error");
      } finally {
        b.removeAttribute("disabled");
      }
    });
  });

  // Hugging Face search
  $("#btn-hf-search").addEventListener("click", async () => {
    const repo = $<HTMLInputElement>("#hf-repo-input").value.trim();
    if (!repo) return;

    const btn = $<HTMLButtonElement>("#btn-hf-search");
    btn.disabled = true;
    try {
      const files = await LlamaService.fetchHFRepo(repo);
      const container = $("#hf-files-container");
      const tbody = $("#hf-files-tbody");
      tbody.innerHTML = "";

      if (!files || files.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" style="text-align: center; color: var(--text-low); padding: 14px;">No .gguf files found in repository.</td></tr>`;
      } else {
        files.forEach((f) => {
          const tr = document.createElement("tr");
          tr.innerHTML = `
            <td style="font-family: var(--font-mono); font-size: 12px; font-weight: 500;">${f.filename}</td>
            <td><span class="tag-badge">${f.quant}</span></td>
            <td style="font-family: var(--font-mono);">${f.sizeFormatted}</td>
            <td style="text-align: right;">
              <button class="btn btn-secondary btn-sm btn-hf-dl" data-url="${f.downloadUrl}" data-file="${f.filename}">
                <i data-lucide="download"></i>
                <span>Get</span>
              </button>
            </td>
          `;
          tbody.appendChild(tr);
        });

        $$(".btn-hf-dl").forEach((dl) => {
          dl.addEventListener("click", async () => {
            const u = dl.getAttribute("data-url");
            const fn = dl.getAttribute("data-file");
            if (u && fn) {
              dl.setAttribute("disabled", "true");
              try {
                await LlamaService.downloadModel(u, fn);
              } catch (e: any) {
                showToast(`Download error: ${e.message || e}`, "error", "Download Error");
              } finally {
                dl.removeAttribute("disabled");
              }
            }
          });
        });
      }
      container.style.display = "block";
      renderIcons();
    } catch (err: any) {
      showToast(`Repository lookup failed: ${err.message || err}`, "error", "Hugging Face Error");
    } finally {
      btn.disabled = false;
    }
  });

  $("#btn-check-releases")?.addEventListener("click", loadReleases);
  $("#btn-refresh-installed-versions")?.addEventListener("click", async () => {
    await renderInstalledVersions();
    updateAllReleaseRowActions();
  });
  $("#btn-uninstall-all-versions")?.addEventListener("click", async () => {
    const ok = await showConfirm(
      "Uninstall All Versions",
      "Are you sure you want to completely uninstall ALL llama.cpp versions? All binary files and runtime libraries will be deleted from disk.",
      "Uninstall All",
      true
    );
    if (!ok) return;

    try {
      await LlamaService.uninstallAllBackends();
      showToast("All installed versions uninstalled successfully.", "success", "Wiped All Versions");
      await loadBackendStatus();
      await renderInstalledVersions();
      await renderBackendManager();
      updateAllReleaseRowActions();
    } catch (err: any) {
      showToast(`Failed to uninstall all versions: ${err.message || err}`, "error", "Uninstall Error");
    }
  });
}

let cachedInstalledVersions: InstalledVersionInfo[] = [];

async function refreshBackendCapabilities() {
  const badge = document.querySelector<HTMLElement>("#moe-caps-badge");
  const grid = document.querySelector<HTMLElement>("#moe-controls-grid");
  const unsupportedNote = document.querySelector<HTMLElement>("#moe-unsupported-note");
  const fieldMode = document.querySelector<HTMLElement>("#field-moe-mode");
  const fieldLayers = document.querySelector<HTMLElement>("#field-moe-cpu-layers");
  const fieldCacheMib = document.querySelector<HTMLElement>("#field-moe-cache-mib");
  const fieldCpuShare = document.querySelector<HTMLElement>("#field-moe-cache-cpu-share");

  try {
    const caps = await LlamaService.getBackendCapabilities();
    const anyMoe = caps.cpuMoe || caps.nCpuMoe || caps.moeCacheMib || caps.moeCacheCpuShare;

    if (!caps.installed) {
      if (badge) {
        badge.textContent = "Backend not installed";
        badge.style.color = "var(--text-low)";
      }
      if (grid) grid.style.display = "none";
      if (unsupportedNote) unsupportedNote.style.display = "none";
      return;
    }

    if (!anyMoe) {
      if (badge) {
        badge.textContent = "Not supported in current backend";
        badge.style.color = "var(--text-low)";
      }
      if (grid) grid.style.display = "none";
      if (unsupportedNote) unsupportedNote.style.display = "block";
      return;
    }

    const supportedFlags: string[] = [];
    if (caps.cpuMoe) supportedFlags.push("--cpu-moe");
    if (caps.nCpuMoe) supportedFlags.push("--n-cpu-moe");
    if (caps.moeCacheMib) supportedFlags.push("--moe-cache-mib");
    if (caps.moeCacheCpuShare) supportedFlags.push("--moe-cache-cpu-share");

    if (badge) {
      badge.textContent = `Supported (${supportedFlags.join(", ")})`;
      badge.style.color = "#10b981";
    }
    if (unsupportedNote) unsupportedNote.style.display = "none";
    if (grid) grid.style.display = "";

    if (fieldMode) fieldMode.style.display = (caps.cpuMoe || caps.nCpuMoe) ? "" : "none";
    if (fieldLayers) fieldLayers.style.display = caps.nCpuMoe ? "" : "none";
    if (fieldCacheMib) fieldCacheMib.style.display = caps.moeCacheMib ? "" : "none";
    if (fieldCpuShare) fieldCpuShare.style.display = caps.moeCacheCpuShare ? "" : "none";
  } catch {
    // Ignore capability probe errors
  }
}

async function renderInstalledVersions() {
  void refreshBackendCapabilities();
  const container = document.querySelector<HTMLElement>("#installed-versions-list");
  if (!container) return;

  try {
    cachedInstalledVersions = await LlamaService.getInstalledVersions();
    container.innerHTML = "";

    if (!cachedInstalledVersions || cachedInstalledVersions.length === 0) {
      container.innerHTML = `
        <div style="text-align: center; color: var(--text-low); padding: 24px; background: var(--bg-surface); border: 1px dashed var(--border-default); border-radius: var(--radius-md);">
          <div style="font-size: 13.5px; font-weight: 500; margin-bottom: 4px; color: var(--text-medium);">No llama.cpp versions installed yet</div>
          <div style="font-size: 12px;">Choose a release from the list below and click Install to set up a llama.cpp runtime.</div>
        </div>
      `;
      return;
    }

    cachedInstalledVersions.forEach((v) => {
      const card = document.createElement("div");
      card.className = `backend-manager-card ${v.isActive ? "active" : ""}`;

      const badgeHtml = v.isActive
        ? `<span class="tag-badge accent">CURRENT ACTIVE</span>`
        : `<span class="tag-badge" style="color: #4ade80; border-color: rgba(74, 222, 128, 0.3);">INSTALLED</span>`;

      const actionsHtml = v.isActive
        ? `
          <button class="btn btn-secondary btn-sm" disabled style="opacity: 0.8; cursor: default;">
            <i data-lucide="check"></i>
            <span>Current</span>
          </button>
          <button class="btn btn-danger btn-sm btn-uninstall-ver-btn" data-id="${v.id}" data-label="${v.tag} (${v.variant.toUpperCase()})" title="Uninstall this version">
            <i data-lucide="trash-2"></i>
            <span>Uninstall</span>
          </button>
        `
        : `
          <button class="btn btn-primary btn-sm btn-activate-ver-btn" data-id="${v.id}" data-label="${v.tag} (${v.variant.toUpperCase()})" title="Set this version as the current active runtime">
            <i data-lucide="check"></i>
            <span>Set as Current</span>
          </button>
          <button class="btn btn-secondary btn-sm btn-uninstall-ver-btn" data-id="${v.id}" data-label="${v.tag} (${v.variant.toUpperCase()})" title="Uninstall this version">
            <i data-lucide="trash-2"></i>
            <span>Uninstall</span>
          </button>
        `;

      card.innerHTML = `
        <div class="backend-manager-main">
          <div class="backend-manager-title-row">
            <span class="backend-manager-name">${v.tag} &bull; ${v.variantName}</span>
            ${badgeHtml}
          </div>
          <div class="backend-manager-meta">Size: ${v.sizeDisplay} &bull; Installed: ${v.installedAt} &bull; ${v.executablePath}</div>
        </div>
        <div class="backend-manager-actions">
          ${actionsHtml}
        </div>
      `;

      container.appendChild(card);
    });

    // Wire activate buttons
    container.querySelectorAll<HTMLButtonElement>(".btn-activate-ver-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.id;
        const label = btn.dataset.label || id;
        if (!id) return;

        if (isServerRunning) {
          const ok = await showConfirm(
            "Switch Active llama.cpp Version",
            `The server is currently running. Switching to ${label} will stop the server. Continue?`,
            "Stop & Switch",
            true
          );
          if (!ok) return;
        }

        btn.disabled = true;
        try {
          await LlamaService.activateVersion(id);
          showToast(`Switched active runtime to ${label}. Ready to run!`, "success", "Version Activated");
          await loadBackendStatus();
          await renderInstalledVersions();
          await renderBackendManager();
          updateAllReleaseRowActions();
        } catch (err: any) {
          showToast(`Failed to activate version: ${err.message || err}`, "error", "Activation Error");
        } finally {
          btn.disabled = false;
        }
      });
    });

    // Wire uninstall buttons
    container.querySelectorAll<HTMLButtonElement>(".btn-uninstall-ver-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.id;
        const label = btn.dataset.label || id;
        if (!id) return;

        const ok = await showConfirm(
          "Uninstall llama.cpp Version",
          `Are you sure you want to uninstall llama.cpp ${label}? All binaries and libraries for this version will be deleted from disk.`,
          "Uninstall",
          true
        );
        if (!ok) return;

        btn.disabled = true;
        try {
          await LlamaService.uninstallVersion(id);
          showToast(`llama.cpp ${label} uninstalled successfully.`, "success", "Version Uninstalled");
          await loadBackendStatus();
          await renderInstalledVersions();
          await renderBackendManager();
          updateAllReleaseRowActions();
        } catch (err: any) {
          showToast(`Failed to uninstall version: ${err.message || err}`, "error", "Uninstall Error");
        } finally {
          btn.disabled = false;
        }
      });
    });

    renderIcons();
  } catch (err: any) {
    container.innerHTML = `<div style="color: var(--status-red); padding: 12px;">Failed to load installed versions: ${err.message || err}</div>`;
  }
}

function updateReleaseRowAction(tag: string) {
  const sel = document.querySelector<HTMLSelectElement>(`#rel-var-${tag}`);
  const cell = document.querySelector<HTMLElement>(`#rel-action-${tag}`);
  if (!sel || !cell) return;

  const v = sel.value || fallbackBackend();
  const installed = cachedInstalledVersions.find(
    (iv) => (iv.tag === tag && iv.variant === v) || iv.id === `${tag}-${v}`
  );

  if (installed) {
    if (installed.isActive) {
      cell.innerHTML = `
        <div style="display: flex; gap: 6px; justify-content: flex-end; align-items: center;">
          <span class="tag-badge accent" style="font-size: 10px; margin-right: 2px;">CURRENT</span>
          <button class="btn btn-secondary btn-sm btn-install-backend" data-tag="${tag}" title="Re-download and re-install this build">
            <i data-lucide="refresh-cw"></i>
            <span>Re-Install</span>
          </button>
          <button class="btn btn-danger btn-sm btn-uninstall-rel-btn" data-id="${installed.id}" data-label="${tag} (${v.toUpperCase()})" title="Uninstall this version">
            <i data-lucide="trash-2"></i>
          </button>
        </div>
      `;
    } else {
      cell.innerHTML = `
        <div style="display: flex; gap: 6px; justify-content: flex-end; align-items: center;">
          <button class="btn btn-primary btn-sm btn-activate-rel-btn" data-id="${installed.id}" data-label="${tag} (${v.toUpperCase()})" title="Set this installed build as current active runtime">
            <i data-lucide="check"></i>
            <span>Set Current</span>
          </button>
          <button class="btn btn-secondary btn-sm btn-uninstall-rel-btn" data-id="${installed.id}" data-label="${tag} (${v.toUpperCase()})" title="Uninstall this version">
            <i data-lucide="trash-2"></i>
          </button>
        </div>
      `;
    }
  } else {
    cell.innerHTML = `
      <div style="display: flex; gap: 6px; justify-content: flex-end; align-items: center;">
        <button class="btn btn-secondary btn-sm btn-install-backend" data-tag="${tag}">
          <i data-lucide="download"></i>
          <span>Install</span>
        </button>
      </div>
    `;
  }

  // Wire buttons in this cell
  const installBtn = cell.querySelector<HTMLButtonElement>(".btn-install-backend");
  if (installBtn) {
    installBtn.addEventListener("click", async () => {
      const selectedVariant = sel.value || fallbackBackend();
      installBtn.setAttribute("disabled", "true");
      try {
        await LlamaService.downloadBackend(tag, selectedVariant);
        showToast(`llama.cpp ${tag} (${selectedVariant.toUpperCase()}) installed successfully. Ready to run!`, "success", "Backend Ready");
        await loadBackendStatus();
        await renderInstalledVersions();
        await renderBackendManager();
        updateAllReleaseRowActions();
      } catch (e: any) {
        showToast(`Installation failed: ${e.message || e}`, "error", "Install Failed");
      } finally {
        installBtn.removeAttribute("disabled");
      }
    });
  }

  const activateBtn = cell.querySelector<HTMLButtonElement>(".btn-activate-rel-btn");
  if (activateBtn) {
    activateBtn.addEventListener("click", async () => {
      const id = activateBtn.dataset.id;
      const label = activateBtn.dataset.label || id;
      if (!id) return;

      if (isServerRunning) {
        const ok = await showConfirm(
          "Switch Active llama.cpp Version",
          `The server is currently running. Switching to ${label} will stop the server. Continue?`,
          "Stop & Switch",
          true
        );
        if (!ok) return;
      }

      activateBtn.disabled = true;
      try {
        await LlamaService.activateVersion(id);
        showToast(`Switched active runtime to ${label}. Ready to run!`, "success", "Version Activated");
        await loadBackendStatus();
        await renderInstalledVersions();
        await renderBackendManager();
        updateAllReleaseRowActions();
      } catch (err: any) {
        showToast(`Failed to activate version: ${err.message || err}`, "error", "Activation Error");
      } finally {
        activateBtn.disabled = false;
      }
    });
  }

  const uninstallBtn = cell.querySelector<HTMLButtonElement>(".btn-uninstall-rel-btn");
  if (uninstallBtn) {
    uninstallBtn.addEventListener("click", async () => {
      const id = uninstallBtn.dataset.id;
      const label = uninstallBtn.dataset.label || id;
      if (!id) return;

      const ok = await showConfirm(
        "Uninstall llama.cpp Version",
        `Are you sure you want to uninstall llama.cpp ${label}? All binaries and libraries for this version will be deleted from disk.`,
        "Uninstall",
        true
      );
      if (!ok) return;

      uninstallBtn.disabled = true;
      try {
        await LlamaService.uninstallVersion(id);
        showToast(`llama.cpp ${label} uninstalled successfully.`, "success", "Version Uninstalled");
        await loadBackendStatus();
        await renderInstalledVersions();
        await renderBackendManager();
        updateAllReleaseRowActions();
      } catch (err: any) {
        showToast(`Failed to uninstall version: ${err.message || err}`, "error", "Uninstall Error");
      } finally {
        uninstallBtn.disabled = false;
      }
    });
  }
}

function updateAllReleaseRowActions() {
  document.querySelectorAll<HTMLSelectElement>(".rel-variant-select").forEach((sel) => {
    const tag = sel.dataset.tag;
    if (tag) {
      updateReleaseRowAction(tag);
    }
  });
  renderIcons();
}

// GitHub releases
async function loadReleases() {
  const tbody = $("#releases-tbody");
  tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-low); padding: 18px;">Checking GitHub releases...</td></tr>`;

  try {
    cachedInstalledVersions = (await LlamaService.getInstalledVersions()) || [];
    await renderInstalledVersions();
  } catch (e) {
    console.warn("Failed to load installed versions:", e);
  }

  try {
    const [releases, hw] = await Promise.all([
      LlamaService.checkReleases(),
      LlamaService.getHardware(),
    ]);
    tbody.innerHTML = "";

    if (!releases || releases.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--text-low);">No releases returned for ${hw.os} (${hw.arch}).</td></tr>`;
      return;
    }

    const isMac = hw.os === "darwin";
    const isLinux = hw.os === "linux";

    let variantOptionsHtml = "";
    if (isMac) {
      variantOptionsHtml = `
        <option value="metal" selected>Metal (Apple Silicon / Mac)</option>
        <option value="cpu">CPU (Standard)</option>
      `;
    } else if (isLinux) {
      variantOptionsHtml = `
        <option value="cuda" ${hw.recommendedBackend === "cuda" ? "selected" : ""}>CUDA (NVIDIA)</option>
        <option value="rocm" ${hw.recommendedBackend === "rocm" ? "selected" : ""}>ROCm (AMD)</option>
        <option value="vulkan" ${hw.recommendedBackend === "vulkan" ? "selected" : ""}>Vulkan (Universal)</option>
        <option value="cpu">CPU (Standard)</option>
      `;
    } else {
      // Other desktop OS (Windows/Linux)
      variantOptionsHtml = `
        <option value="cuda" ${hw.recommendedBackend === "cuda" ? "selected" : ""}>CUDA (NVIDIA)</option>
        <option value="vulkan" ${hw.recommendedBackend === "vulkan" ? "selected" : ""}>Vulkan (AMD / Universal)</option>
        <option value="cpu">CPU (Standard)</option>
      `;
    }

    releases.forEach((r) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td style="font-weight: 600; font-family: var(--font-mono); font-size: 12.5px;">${r.tag}</td>
        <td style="color: var(--text-medium); font-size: 12px;">${r.name || r.tag}</td>
        <td style="color: var(--text-low); font-size: 11.5px;">${new Date(r.publishedAt).toLocaleDateString()}</td>
        <td>
          <select class="form-select rel-variant-select" style="width: 170px; padding: 4px 8px; font-size: 11.5px;" id="rel-var-${r.tag}" data-tag="${r.tag}">
            ${variantOptionsHtml}
          </select>
        </td>
        <td style="text-align: right;" id="rel-action-${r.tag}">
        </td>
      `;
      tbody.appendChild(tr);

      const sel = tr.querySelector<HTMLSelectElement>(`#rel-var-${r.tag}`);
      sel?.addEventListener("change", () => {
        updateReleaseRowAction(r.tag);
        renderIcons();
      });

      updateReleaseRowAction(r.tag);
    });

    renderIcons();
  } catch (err: any) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: var(--status-red);">Failed to fetch releases: ${err.message || err}</td></tr>`;
  }
}

// Inline Test Prompt on Dashboard
function setupInlineTest() {
  const input = $<HTMLInputElement>("#dash-test-input");
  const btn = $<HTMLButtonElement>("#btn-dash-test-send");
  const output = $("#dash-test-output");

  btn.addEventListener("click", async () => {
    const prompt = input.value.trim();
    if (!prompt) return;

    if (!isServerRunning) {
      showToast("Please start the server first to run a test prompt.", "warning", "Server Idle");
      return;
    }

    btn.disabled = true;
    output.style.display = "block";
    output.textContent = "Processing prompt...";

    try {
      const res = await LlamaService.sendChat([{ role: "user", content: prompt }], 0.7, "");
      output.textContent = res;
    } catch (e: any) {
      output.textContent = `Error: ${e.message || e}`;
    } finally {
      btn.disabled = false;
    }
  });
}

// Settings Management
async function loadSettings() {
  try {
    const s = await LlamaService.getSettings();
    const modelsInput = document.querySelector<HTMLInputElement>("#settings-models-dir");
    if (modelsInput) modelsInput.value = s.modelsDir || "";

    const appDataInput = document.querySelector<HTMLInputElement>("#settings-appdata-dir");
    if (appDataInput) appDataInput.value = s.appDataDir || "";

    const backendTag = document.querySelector<HTMLElement>("#settings-current-backend-tag");
    if (backendTag) {
      backendTag.textContent = (s.activeBackend || fallbackBackend()).toUpperCase();
    }

    const defSelect = document.querySelector<HTMLSelectElement>("#settings-default-model-select");
    if (defSelect && s.defaultModel) {
      defSelect.value = s.defaultModel;
    }

    await renderBackendManager();
  } catch (err) {
    console.error("Load settings error:", err);
  }
}

async function renderBackendManager() {
  const container = document.querySelector<HTMLElement>("#backend-manager-list");
  if (!container) return;

  try {
    const [installedVersions, availableBackends] = await Promise.all([
      LlamaService.getInstalledVersions(),
      LlamaService.getInstalledBackends(),
    ]);
    container.innerHTML = "";

    if (installedVersions && installedVersions.length > 0) {
      installedVersions.forEach((v) => {
        const card = document.createElement("div");
        card.className = `backend-manager-card ${v.isActive ? "active" : ""}`;

        const badgeHtml = v.isActive
          ? `<span class="tag-badge accent">CURRENT ACTIVE</span>`
          : `<span class="tag-badge" style="color: #4ade80; border-color: rgba(74, 222, 128, 0.3);">INSTALLED</span>`;

        const actionsHtml = v.isActive
          ? `
            <button class="btn btn-secondary btn-sm" disabled style="opacity: 0.8; cursor: default;">
              <i data-lucide="check"></i>
              <span>Current</span>
            </button>
            <button class="btn btn-danger btn-sm btn-settings-uninstall-ver" data-id="${v.id}" data-label="${v.tag} (${v.variant.toUpperCase()})" title="Uninstall this version">
              <i data-lucide="trash-2"></i>
              <span>Uninstall</span>
            </button>
          `
          : `
            <button class="btn btn-primary btn-sm btn-settings-activate-ver" data-id="${v.id}" data-label="${v.tag} (${v.variant.toUpperCase()})" title="Set this version as the current active runtime">
              <i data-lucide="check"></i>
              <span>Set as Current</span>
            </button>
            <button class="btn btn-secondary btn-sm btn-settings-uninstall-ver" data-id="${v.id}" data-label="${v.tag} (${v.variant.toUpperCase()})" title="Uninstall this version">
              <i data-lucide="trash-2"></i>
              <span>Uninstall</span>
            </button>
          `;

        card.innerHTML = `
          <div class="backend-manager-main">
            <div class="backend-manager-title-row">
              <span class="backend-manager-name">${v.tag} &bull; ${v.variantName}</span>
              ${badgeHtml}
            </div>
            <div class="backend-manager-meta">Size: ${v.sizeDisplay} &bull; Installed: ${v.installedAt} &bull; ${v.executablePath}</div>
          </div>
          <div class="backend-manager-actions">
            ${actionsHtml}
          </div>
        `;

        container.appendChild(card);
      });
    } else {
      container.innerHTML = `
        <div style="text-align: center; color: var(--text-low); padding: 20px; background: var(--bg-surface); border: 1px dashed var(--border-default); border-radius: var(--radius-md);">
          <div style="font-size: 13.5px; font-weight: 500; margin-bottom: 4px; color: var(--text-medium);">No llama.cpp versions installed</div>
          <div style="font-size: 12px; margin-bottom: 12px;">Install a release to enable model inference and GPU acceleration.</div>
          <button class="btn btn-primary btn-sm" id="btn-settings-go-releases">
            <i data-lucide="download"></i>
            <span>Browse Releases...</span>
          </button>
        </div>
      `;
      container.querySelector("#btn-settings-go-releases")?.addEventListener("click", () => {
        document.querySelector<HTMLElement>('[data-tab="updates"]')?.click();
      });
    }

    // Wire activate buttons
    container.querySelectorAll<HTMLButtonElement>(".btn-settings-activate-ver").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.id;
        const label = btn.dataset.label || id;
        if (!id) return;

        if (isServerRunning) {
          const ok = await showConfirm(
            "Switch Active llama.cpp Version",
            `The server is currently running. Switching to ${label} will stop the server. Continue?`,
            "Stop & Switch",
            true
          );
          if (!ok) return;
        }

        btn.disabled = true;
        try {
          await LlamaService.activateVersion(id);
          showToast(`Active runtime switched to ${label} successfully.`, "success", "Version Activated");
          await loadBackendStatus();
          await renderBackendManager();
          await renderInstalledVersions();
          updateAllReleaseRowActions();
        } catch (err: any) {
          showToast(`Failed to activate version: ${err.message || err}`, "error", "Activation Error");
        } finally {
          btn.disabled = false;
        }
      });
    });

    // Wire uninstall buttons
    container.querySelectorAll<HTMLButtonElement>(".btn-settings-uninstall-ver").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.id;
        const label = btn.dataset.label || id;
        if (!id) return;

        const ok = await showConfirm(
          "Uninstall llama.cpp Version",
          `Are you sure you want to uninstall llama.cpp ${label}? All binary files and libraries for this version will be deleted from disk.`,
          "Uninstall",
          true
        );
        if (!ok) return;

        btn.disabled = true;
        try {
          await LlamaService.uninstallVersion(id);
          showToast(`llama.cpp ${label} uninstalled cleanly.`, "success", "Version Uninstalled");
          await loadBackendStatus();
          await renderBackendManager();
          await renderInstalledVersions();
          updateAllReleaseRowActions();
        } catch (err: any) {
          showToast(`Failed to uninstall version: ${err.message || err}`, "error", "Uninstall Error");
        } finally {
          btn.disabled = false;
        }
      });
    });

    renderIcons();
  } catch (err) {
    console.error("renderBackendManager error:", err);
  }
}

function setupSettings() {
  const autoStartToggle = document.querySelector<HTMLInputElement>("#setting-autostart-chat");
  if (autoStartToggle) {
    autoStartToggle.checked = isAutoStartChatEnabled();
    autoStartToggle.addEventListener("change", () => {
      localStorage.setItem(PREF_AUTOSTART_CHAT, String(autoStartToggle.checked));
    });
  }
  const collapseToggle = document.querySelector<HTMLInputElement>("#setting-collapse-thinking");
  if (collapseToggle) {
    collapseToggle.checked = isCollapseThinkingEnabled();
    collapseToggle.addEventListener("change", () => {
      localStorage.setItem(PREF_COLLAPSE_THINKING, String(collapseToggle.checked));
    });
  }

  // Configuration tab model selector
  const cfgModelSel = document.querySelector<HTMLSelectElement>("#cfg-model-select");
  cfgModelSel?.addEventListener("change", async () => {
    const val = cfgModelSel.value;
    const quickSel = document.querySelector<HTMLSelectElement>("#quick-model-select");
    if (quickSel) quickSel.value = val;
    await loadConfigForModel(val);
  });

  // Open llama.cpp WebUI buttons
  const openWebUI = async () => {
    const urls = getEffectiveServerUrls();
    try {
      await LlamaService.openURL(urls.webui);
    } catch (err: any) {
      showToast(`Failed to open WebUI: ${err.message || err}`, "error");
    }
  };
  document.querySelector("#btn-open-webui")?.addEventListener("click", openWebUI);
  document.querySelector("#btn-chat-open-webui")?.addEventListener("click", openWebUI);

  // Copy API URL chips
  document.querySelectorAll<HTMLButtonElement>("[data-copy-url-kind]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const kind = btn.getAttribute("data-copy-url-kind");
      const urls = getEffectiveServerUrls();
      const targetUrl = kind === "webui" ? urls.webui : kind === "chat" ? urls.chat : urls.base;
      try {
        await navigator.clipboard.writeText(targetUrl);
        btn.classList.add("copied");
        showToast(`Copied ${targetUrl}`, "success", "URL Copied", 2000);
        setTimeout(() => btn.classList.remove("copied"), 1400);
      } catch (err: any) {
        showToast(`Copy failed: ${err.message || err}`, "error");
      }
    });
  });

  document.querySelector("#btn-chat-copy-api")?.addEventListener("click", async () => {
    const urls = getEffectiveServerUrls();
    try {
      await navigator.clipboard.writeText(urls.base);
      showToast(`Copied ${urls.base}`, "success", "API URL Copied", 2000);
    } catch (err: any) {
      showToast(`Copy failed: ${err.message || err}`, "error");
    }
  });

  document.querySelector("#cfg-host")?.addEventListener("input", updateEndpointURLs);
  document.querySelector("#cfg-port")?.addEventListener("input", updateEndpointURLs);
  document.querySelector("#quick-port")?.addEventListener("input", updateEndpointURLs);
  updateEndpointURLs();

  // Theme selector
  const savedTheme = localStorage.getItem(PREF_APP_THEME) || "obsidian";
  applyAppTheme(savedTheme);
  document.querySelectorAll<HTMLButtonElement>("[data-theme-choice]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const choice = btn.getAttribute("data-theme-choice") || "obsidian";
      applyAppTheme(choice);
    });
  });

  // Manager / Chat Mode switcher
  document.querySelector("#btn-mode-manager")?.addEventListener("click", () => applyAppMode("manager"));
  document.querySelector("#btn-mode-chat")?.addEventListener("click", () => applyAppMode("chat"));
  const savedMode = localStorage.getItem(PREF_APP_MODE) === "chat" ? "chat" : "manager";
  applyAppMode(savedMode);

  // Quick Spell Fix button in Playground composer
  const spellFixBtn = document.querySelector<HTMLButtonElement>("#btn-chat-spellfix");
  spellFixBtn?.addEventListener("click", () => {
    const chatInput = document.querySelector<HTMLTextAreaElement>("#chat-input");
    if (!chatInput) return;
    const raw = chatInput.value;
    if (!raw.trim()) {
      showToast("Type a message first to check spelling.", "info");
      return;
    }
    const { fixed, count } = fixCommonSpelling(raw);
    if (count > 0) {
      chatInput.value = fixed;
      chatInput.dispatchEvent(new Event("input", { bubbles: true }));
      showToast(`Fixed ${count} spelling ${count === 1 ? "mistake" : "mistakes"}. Right-click any red-underlined word for dictionary suggestions.`, "success", "Spelling Fixed");
    } else {
      showToast("No common typos found. Right-click any red-underlined word for dictionary suggestions.", "info", "Spell Check");
    }
    chatInput.focus();
  });
  // Browse Models Dir
  $("#btn-browse-models-dir")?.addEventListener("click", async () => {
    try {
      const selected = await LlamaService.selectFolderDialog("Select Models Folder");
      if (selected) {
        await LlamaService.setModelsDir(selected);
        const modelsInput = document.querySelector<HTMLInputElement>("#settings-models-dir");
        if (modelsInput) modelsInput.value = selected;
        await loadModels();
        showToast(`Models directory set to ${selected}`, "success", "Settings Updated");
      }
    } catch (err: any) {
      showToast(`Failed to set models directory: ${err.message || err}`, "error", "Settings Error");
    }
  });

  // Open Models Dir in Explorer
  $("#btn-open-models-dir")?.addEventListener("click", async () => {
    const dir = document.querySelector<HTMLInputElement>("#settings-models-dir")?.value || "";
    await LlamaService.openFolderInExplorer(dir);
  });

  // Browse App Data Dir
  $("#btn-browse-appdata-dir")?.addEventListener("click", async () => {
    try {
      const selected = await LlamaService.selectFolderDialog("Select Application Data Folder");
      if (selected) {
        await LlamaService.setAppDataDir(selected);
        const appDataInput = document.querySelector<HTMLInputElement>("#settings-appdata-dir");
        if (appDataInput) appDataInput.value = selected;
        await loadBackendStatus();
        showToast(`Application data directory set to ${selected}`, "success", "Settings Updated");
      }
    } catch (err: any) {
      showToast(`Failed to set app data directory: ${err.message || err}`, "error", "Settings Error");
    }
  });

  // Open App Data Dir in Explorer
  $("#btn-open-appdata-dir")?.addEventListener("click", async () => {
    const dir = document.querySelector<HTMLInputElement>("#settings-appdata-dir")?.value || "";
    await LlamaService.openFolderInExplorer(dir);
  });

  // Default model change
  $("#settings-default-model-select")?.addEventListener("change", async () => {
    const defSelect = document.querySelector<HTMLSelectElement>("#settings-default-model-select");
    if (!defSelect) return;
    const s = await LlamaService.getSettings();
    s.defaultModel = defSelect.value;
    await LlamaService.saveSettings(s);
  });

  // Uninstall All Backends
  $("#btn-uninstall-all-backends")?.addEventListener("click", async () => {
    const ok = await showConfirm(
      "Uninstall All Backends",
      "Are you sure you want to uninstall ALL llama.cpp backends and wipe the bin folder? You will need to install a backend before running models again.",
      "Uninstall All",
      true
    );
    if (!ok) return;

    if (isServerRunning) {
      await LlamaService.stopServer();
    }

    const btn = document.querySelector<HTMLButtonElement>("#btn-uninstall-all-backends");
    if (btn) btn.disabled = true;
    try {
      await LlamaService.uninstallAllBackends();
      showToast("All backends uninstalled and bin folder cleaned.", "success", "Backends Removed");
      await loadBackendStatus();
      await loadSettings();
    } catch (err: any) {
      showToast(`Failed to uninstall all backends: ${err.message || err}`, "error", "Uninstall Error");
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  // Overview quick action buttons
  $("#btn-dash-manage-backend")?.addEventListener("click", () => {
    const nav = document.querySelector<HTMLElement>('[data-tab="updates"]');
    nav?.click();
  });

  $("#btn-dash-uninstall-backend")?.addEventListener("click", async () => {
    const b = await LlamaService.getInstalledBackend();
    if (!b.installed) return;
    const variantName = (b.variant || "current").toUpperCase();
    const versionLabel = b.version && b.version !== "Installed" ? `${b.version} (${variantName})` : variantName;
    const ok = await showConfirm(
      "Uninstall Active Backend",
      `Are you sure you want to uninstall the active llama.cpp runtime (${versionLabel})?`,
      "Uninstall",
      true
    );
    if (!ok) return;

    if (isServerRunning) {
      await LlamaService.stopServer();
    }

    try {
      const versions = await LlamaService.getInstalledVersions();
      const activeVer = versions.find((v) => v.isActive);
      if (activeVer) {
        await LlamaService.uninstallVersion(activeVer.id);
      } else {
        await LlamaService.uninstallBackend(b.variant);
      }
      showToast(`llama.cpp ${versionLabel} uninstalled cleanly.`, "success", "Backend Uninstalled");
      await loadBackendStatus();
      await loadSettings();
      await renderInstalledVersions();
      updateAllReleaseRowActions();
    } catch (err: any) {
      showToast(`Failed to uninstall backend: ${err.message || err}`, "error", "Uninstall Error");
    }
  });
}

// Backend Troubleshooting & Diagnostics
function setupTroubleshoot() {
  const modal = document.querySelector<HTMLElement>("#modal-troubleshoot");
  const btnClose = document.querySelector<HTMLElement>("#btn-close-troubleshoot-modal");
  const btnRerun = document.querySelector<HTMLElement>("#btn-rerun-diagnostics");
  const btnRepair = document.querySelector<HTMLElement>("#btn-repair-backend");
  const btnKill = document.querySelector<HTMLElement>("#btn-kill-zombies");
  const list = document.querySelector<HTMLElement>("#diag-items-list");
  const summary = document.querySelector<HTMLElement>("#diag-summary-text");

  function openModal() {
    if (modal) modal.classList.add("open");
    runScan();
  }

  function closeModal() {
    if (modal) modal.classList.remove("open");
  }

  document.querySelectorAll(".btn-open-troubleshoot").forEach((b) => {
    b.addEventListener("click", openModal);
  });

  btnClose?.addEventListener("click", closeModal);

  async function runScan() {
    if (!list || !summary) return;
    summary.textContent = "Scanning backend executable, runtime libraries, ports, and permissions...";
    list.innerHTML = `<div style="text-align: center; color: var(--text-low); padding: 18px;">Running diagnostics...</div>`;

    try {
      const report = await LlamaService.runDiagnostics();
      list.innerHTML = "";

      if (report.healthy && report.issuesCount === 0) {
        summary.innerHTML = `<span style="color: #4ade80; font-weight: 600;">All diagnostic checks passed.</span> Backend is healthy and ready.`;
      } else {
        summary.innerHTML = `<span style="color: #f87171; font-weight: 600;">Found ${report.issuesCount} issue(s).</span> Review items below or click 'Auto-Repair Backend'.`;
      }

      report.items.forEach((it) => {
        const itemDiv = document.createElement("div");
        itemDiv.className = `diag-item status-${it.status}`;

        const badgeClass = it.status === "ok" ? "ok" : it.status === "warning" ? "warning" : "error";
        const badgeText = it.status === "ok" ? "PASSED" : it.status === "warning" ? "WARNING" : "ERROR";

        itemDiv.innerHTML = `
          <div class="diag-item-content">
            <div class="diag-item-header">
              <span class="diag-item-title">${it.title}</span>
              <span class="diag-badge ${badgeClass}">${badgeText}</span>
            </div>
            <div class="diag-item-msg">${it.message}</div>
          </div>
        `;
        list.appendChild(itemDiv);
      });
    } catch (err: any) {
      summary.textContent = `Diagnostic scan failed: ${err.message || err}`;
    }
  }

  btnRerun?.addEventListener("click", runScan);

  btnKill?.addEventListener("click", async () => {
    try {
      await LlamaService.killZombieServers();
      showToast("Sent termination signal to lingering llama-server processes.", "info", "Process Terminated");
      await runScan();
      await loadServerStatus();
    } catch (err: any) {
      showToast(`Error: ${err.message || err}`, "error", "Kill Failed");
    }
  });

  btnRepair?.addEventListener("click", async () => {
    if (isServerRunning) {
      await LlamaService.stopServer();
      showToast("Stopped current server to proceed with repair.", "info");
    }

    try {
      const btn = btnRepair as HTMLButtonElement;
      btn.disabled = true;
      await LlamaService.repairBackend("reinstall");
      showToast("Backend re-download and repair completed successfully.", "success", "Repair Complete");
      await loadBackendStatus();
      await runScan();
    } catch (err: any) {
      showToast(`Auto-repair failed: ${err.message || err}`, "error", "Repair Error");
    } finally {
      if (btnRepair) (btnRepair as HTMLButtonElement).disabled = false;
    }
  });
}

// Chat Playground with Branching Tree and Persona Switching
function setupChat() {
  const form = $<HTMLFormElement>("#chat-form");
  const input = $<HTMLTextAreaElement>("#chat-input");
  const container = $("#chat-messages");

  // Listen for auto-height measurements from sandboxed HTML preview iframes
  window.addEventListener("message", (ev: MessageEvent) => {
    const data = ev.data;
    if (!data || data.type !== "llama-preview-resize" || !data.id || typeof data.height !== "number") return;
    const iframe = container.querySelector<HTMLIFrameElement>(`iframe.code-html-preview[data-preview-id="${data.id}"]`);
    if (iframe) {
      const maxH = Math.max(400, Math.floor(window.innerHeight * 0.82));
      const clamped = Math.min(Math.max(Math.ceil(data.height) + 8, 220), maxH);
      iframe.style.height = `${clamped}px`;
    }
  });
  const threadsContainer = $("#chat-threads-list");
  const personaSelect = $<HTMLSelectElement>("#chat-persona-select");
  const reasoningSelect = $<HTMLSelectElement>("#chat-reasoning-select");
  const sessionTitle = document.querySelector<HTMLElement>("#chat-session-title");
  const btnNewThread = $("#btn-new-thread");
  const btnClearChat = $("#btn-clear-chat");
  const btnNewPersona = $("#btn-new-persona");
  const btnEditPersona = $("#btn-edit-persona");
  const btnDeletePersona = $("#btn-delete-persona");
  const modalPersona = $("#modal-persona");
  const btnCloseModal = $("#btn-close-persona-modal");
  const btnCancelPersona = $("#btn-cancel-persona");
  const btnSavePersona = $("#btn-save-persona");

  // Auto-resize chat input textarea
  input.addEventListener("input", () => {
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, 160)}px`;
  });

  // Enter to send, Shift+Enter for new line
  input.addEventListener("keydown", (e: KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      form.dispatchEvent(new Event("submit", { cancelable: true }));
    }
  });

  // Code block copy & save actions via event delegation
  container.addEventListener("click", async (e) => {
    const target = e.target as HTMLElement;

    // 1. Copy snippet
    const copyBtn = target.closest<HTMLButtonElement>(".btn-code-copy");
    if (copyBtn) {
      const codeContainer = copyBtn.closest<HTMLElement>(".code-block-container");
      const codeEl = codeContainer?.querySelector("code");
      if (codeEl) {
        const codeText = codeEl.textContent || "";
        try {
          await navigator.clipboard.writeText(codeText);
          const span = copyBtn.querySelector("span");
          if (span) span.textContent = "Copied!";
          copyBtn.classList.add("copied");
          setTimeout(() => {
            if (span) span.textContent = "Copy";
            copyBtn.classList.remove("copied");
          }, 1500);
        } catch (err: any) {
          showToast(`Copy failed: ${err.message || err}`, "error");
        }
      }
      return;
    }

    // 2. Save snippet to file
    const saveBtn = target.closest<HTMLButtonElement>(".btn-code-save");
    if (saveBtn) {
      const codeContainer = saveBtn.closest<HTMLElement>(".code-block-container");
      const codeEl = codeContainer?.querySelector("code");
      if (codeEl) {
        const codeText = codeEl.textContent || "";
        const lang = codeContainer?.dataset.lang || "code";
        const ext = getExtensionForLang(lang);
        const defaultFilename = saveBtn.dataset.filename || `snippet.${ext}`;

        try {
          const savedPath = await LlamaService.saveSnippetDialog(defaultFilename, codeText);
          if (savedPath) {
            showToast(`Snippet saved to ${savedPath.split(/[/\\]/).pop()}`, "success", "Code Saved");
          }
        } catch (err) {
          // Fallback to browser blob download
          downloadSnippet(defaultFilename, codeText);
          showToast(`Downloaded ${defaultFilename}`, "success", "Code Saved");
        }
      }
      return;
    }

    // 2.5 Toggle compact inline HTML preview
    const previewBtn = target.closest<HTMLButtonElement>(".btn-code-preview");
    if (previewBtn) {
      const codeContainer = previewBtn.closest<HTMLElement>(".code-block-container");
      const codeEl = codeContainer?.querySelector("code");
      const wrapper = codeContainer?.closest<HTMLElement>(".chat-entry-wrapper");
      if (codeContainer && codeEl) {
        const isActive = codeContainer.classList.toggle("preview-active");
        previewBtn.classList.toggle("active", isActive);
        const span = previewBtn.querySelector("span");
        if (span) span.textContent = isActive ? "Code" : "Preview";
        previewBtn.title = isActive ? "Show source code" : "Toggle live HTML preview";
        if (wrapper) {
          const anyActive = Boolean(wrapper.querySelector(".code-block-container.preview-active"));
          wrapper.classList.toggle("has-html-preview", anyActive);
        }
        if (isActive) {
          let iframe = codeContainer.querySelector<HTMLIFrameElement>(".code-html-preview");
          if (!iframe) {
            iframe = document.createElement("iframe");
            iframe.className = "code-html-preview";
            iframe.setAttribute("sandbox", "allow-scripts");
            iframe.dataset.previewId = `pv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
            codeContainer.appendChild(iframe);
          }
          const pvId = iframe.dataset.previewId || "";
          const rawHtml = codeEl.textContent || "";
          const resizeHelper = `<script>(function(){var id=${JSON.stringify(pvId)};function send(){var h=Math.max(document.documentElement?document.documentElement.scrollHeight:0,document.body?document.body.scrollHeight:0);if(h>0)parent.postMessage({type:"llama-preview-resize",id:id,height:h},"*");}window.addEventListener("load",send);if(typeof ResizeObserver!=="undefined"){new ResizeObserver(send).observe(document.documentElement);}setTimeout(send,60);setTimeout(send,250);})();<\/script>`;
          iframe.srcdoc = /<\/body>/i.test(rawHtml)
            ? rawHtml.replace(/<\/body>/i, resizeHelper + "</body>")
            : rawHtml + resizeHelper;
        }
      }
      return;
    }

    // 2.75 Toggle compact / expanded code block height
    const expandBtn = target.closest<HTMLButtonElement>(".btn-code-expand");
    if (expandBtn) {
      const codeContainer = expandBtn.closest<HTMLElement>(".code-block-container");
      if (codeContainer) {
        const isExpanded = codeContainer.classList.toggle("code-expanded");
        expandBtn.classList.toggle("active", isExpanded);
        expandBtn.title = isExpanded ? "Collapse code block" : "Expand code block";
        expandBtn.innerHTML = isExpanded
          ? `<i data-lucide="minimize-2"></i><span>Collapse</span>`
          : `<i data-lucide="maximize-2"></i><span>Expand</span>`;
        renderIcons(expandBtn);
      }
      return;
    }

    // 3. Toggle line wrapping
    const wrapBtn = target.closest<HTMLButtonElement>('.btn-code-wrap');
    if (wrapBtn) {
      const codeContainer = wrapBtn.closest<HTMLElement>('.code-block-container');
      if (codeContainer) {
        codeContainer.classList.toggle('code-nowrap');
        const isNowrap = codeContainer.classList.contains('code-nowrap');
        wrapBtn.classList.toggle('active', !isNowrap);
        const span = wrapBtn.querySelector('span');
        if (span) span.textContent = isNowrap ? 'Scroll' : 'Wrap';
        wrapBtn.title = isNowrap ? 'Enable line wrapping' : 'Disable line wrapping (scroll)';
      }
      return;
    }
  });

  let sessions = loadAllSessions();
  let currentSessionId = getActiveSessionId();
  let currentSession: ChatSession;

  if (sessions.length === 0 || !currentSessionId) {
    currentSession = createNewSession("default");
    sessions = [currentSession];
    currentSessionId = currentSession.id;
  } else {
    const found = sessions.find((s) => s.id === currentSessionId);
    if (found) {
      currentSession = found;
    } else {
      currentSession = sessions[0]!;
      currentSessionId = currentSession.id;
      setActiveSessionId(currentSessionId);
    }
  }

  let editingPersonaId: string | null = null;

  // Update persona actions toolbar state (edit/delete buttons)
  function updatePersonaButtonsState() {
    const selectedId = personaSelect.value;
    const current = getPersonaById(selectedId);
    if (btnDeletePersona) {
      btnDeletePersona.style.display = current.isCustom ? "inline-flex" : "none";
    }
    if (btnEditPersona) {
      btnEditPersona.title = current.isCustom ? `Edit Persona: ${current.name}` : `Customize ${current.name}`;
    }
  }

  // Populate persona selector
  function renderPersonaOptions() {
    personaSelect.innerHTML = "";
    const personas = getPersonas();
    personas.forEach((p) => {
      const opt = document.createElement("option");
      opt.value = p.id;
      opt.textContent = `${p.name} ${p.isCustom ? "(Custom)" : ""}`;
      personaSelect.appendChild(opt);
    });
    personaSelect.value = currentSession.personaId || "default";
    updatePersonaButtonsState();
    renderIcons();
  }

  personaSelect.addEventListener("change", () => {
    currentSession.personaId = personaSelect.value;
    saveSession(currentSession);
    updatePersonaButtonsState();
  });

  reasoningSelect?.addEventListener("change", () => {
    currentSession.reasoningEffort = reasoningSelect.value;
    saveSession(currentSession);
  });

  // Modal handlers for create / edit
  function openPersonaModal(existing?: Persona) {
    const modalTitle = $<HTMLElement>("#persona-modal-title");
    const submitText = $<HTMLElement>("#persona-modal-submit-text");

    if (existing) {
      editingPersonaId = existing.isCustom ? existing.id : null;
      if (modalTitle) modalTitle.textContent = existing.isCustom ? `Edit Persona: ${existing.name}` : `Customize ${existing.name}`;
      if (submitText) submitText.textContent = existing.isCustom ? "Update Persona" : "Save as Persona";
      $<HTMLInputElement>("#persona-name-input").value = existing.isCustom ? existing.name : `${existing.name} (Custom)`;
      $<HTMLInputElement>("#persona-desc-input").value = existing.tagline || "";
      $<HTMLTextAreaElement>("#persona-prompt-input").value = existing.systemPrompt || "";
    } else {
      editingPersonaId = null;
      if (modalTitle) modalTitle.textContent = "Create Custom Persona";
      if (submitText) submitText.textContent = "Save Persona";
      $<HTMLInputElement>("#persona-name-input").value = "";
      $<HTMLInputElement>("#persona-desc-input").value = "";
      $<HTMLTextAreaElement>("#persona-prompt-input").value = "";
    }
    modalPersona.classList.add("open");
    setTimeout(() => $<HTMLInputElement>("#persona-name-input").focus(), 50);
  }

  function closePersonaModal() {
    modalPersona.classList.remove("open");
    editingPersonaId = null;
  }

  btnNewPersona.addEventListener("click", () => openPersonaModal());
  btnEditPersona?.addEventListener("click", () => {
    const selectedId = personaSelect.value;
    const current = getPersonaById(selectedId);
    openPersonaModal(current);
  });
  btnDeletePersona?.addEventListener("click", async () => {
    const selectedId = personaSelect.value;
    const current = getPersonaById(selectedId);
    if (!current.isCustom) return;
    const ok = await showConfirm(
      "Delete Persona",
      `Are you sure you want to delete the custom persona "${current.name}"?`,
      "Delete Persona",
      true
    );
    if (ok) {
      deleteCustomPersona(selectedId);
      currentSession.personaId = "default";
      saveSession(currentSession);
      renderPersonaOptions();
      showToast(`Deleted custom persona "${current.name}".`, "info", "Persona Deleted");
    }
  });

  btnCloseModal.addEventListener("click", closePersonaModal);
  btnCancelPersona.addEventListener("click", closePersonaModal);

  btnSavePersona.addEventListener("click", () => {
    const name = $<HTMLInputElement>("#persona-name-input").value.trim();
    const tagline = $<HTMLInputElement>("#persona-desc-input").value.trim();
    const systemPrompt = $<HTMLTextAreaElement>("#persona-prompt-input").value.trim();

    if (!name || !systemPrompt) {
      showToast("Please provide both a Persona Name and a System Prompt.", "warning", "Validation Error");
      return;
    }

    const isEdit = !!editingPersonaId;
    const personaId = editingPersonaId || ("persona_" + Date.now());

    const savedPersona: Persona = {
      id: personaId,
      name,
      tagline: tagline || "Custom Assistant Persona",
      systemPrompt,
      isCustom: true,
    };

    saveCustomPersona(savedPersona);
    renderPersonaOptions();
    personaSelect.value = savedPersona.id;
    currentSession.personaId = savedPersona.id;
    saveSession(currentSession);
    updatePersonaButtonsState();
    closePersonaModal();
    showToast(isEdit ? `Updated persona "${name}"` : `Created persona "${name}"`, "success", isEdit ? "Persona Updated" : "Persona Created");
  });

  // Render session list
  function renderSessions() {
    threadsContainer.innerHTML = "";
    sessions = loadAllSessions();
    if (sessions.length === 0) {
      currentSession = createNewSession();
      sessions = [currentSession];
      currentSessionId = currentSession.id;
    }

    sessions.forEach((s) => {
      const item = document.createElement("div");
      item.className = `thread-item ${s.id === currentSessionId ? "active" : ""}`;

      const icon = document.createElement("i");
      icon.setAttribute("data-lucide", "message-square");
      icon.className = "thread-icon";

      const titleSpan = document.createElement("span");
      titleSpan.className = "thread-title";
      titleSpan.textContent = s.title || "Untitled Chat";

      const delBtn = document.createElement("button");
      delBtn.className = "thread-del-btn";
      delBtn.title = "Delete conversation";
      delBtn.innerHTML = `<i data-lucide="trash-2"></i>`;

      delBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const confirmed = await showConfirm(
          "Delete Thread",
          "Are you sure you want to delete this conversation thread and its history?",
          "Delete Thread",
          true
        );
        if (confirmed) {
          deleteSession(s.id);
          sessions = loadAllSessions();
          currentSessionId = getActiveSessionId();
          if (!currentSessionId && sessions.length > 0 && sessions[0]) {
            currentSessionId = sessions[0].id;
            setActiveSessionId(currentSessionId);
          } else if (sessions.length === 0) {
            const fresh = createNewSession();
            currentSessionId = fresh.id;
            sessions = [fresh];
          }
          currentSession = sessions.find((x) => x.id === currentSessionId)!;
          renderSessions();
          renderPersonaOptions();
          renderStage();
          showToast("Conversation thread deleted.", "info");
        }
      });

      item.appendChild(icon);
      item.appendChild(titleSpan);
      item.appendChild(delBtn);

      item.addEventListener("click", () => {
        if (currentSessionId === s.id) return;
        currentSessionId = s.id;
        setActiveSessionId(s.id);
        currentSession = s;
        renderSessions();
        renderPersonaOptions();
        renderStage();
      });

      threadsContainer.appendChild(item);
    });

    renderIcons();
  }

  // Create new thread
  btnNewThread.addEventListener("click", () => {
    currentSession = createNewSession(personaSelect.value || "default", reasoningSelect ? reasoningSelect.value : "default");
    currentSessionId = currentSession.id;
    renderSessions();
    renderPersonaOptions();
    renderStage();
  });

  // Clear current thread messages
  btnClearChat.addEventListener("click", async () => {
    const confirmed = await showConfirm(
      "Clear Conversation",
      "Clear all message history in the active thread?",
      "Clear All",
      true
    );
    if (confirmed) {
      currentSession.nodes = {};
      currentSession.rootNodeId = null;
      currentSession.activeNodeId = null;
      currentSession.title = "New Conversation";
      saveSession(currentSession);
      renderSessions();
      renderStage();
      showToast("Conversation history cleared.", "info");
    }
  });

  // Helper to extract <think> / <thought> blocks
  function parseReasoning(content: string): { reasoning?: string; answer: string } {
    const thinkRegex = /<(think|thought)>([\s\S]*?)(?:<\/\1>|$)/i;
    const match = content.match(thinkRegex);
    if (!match) {
      return { answer: content };
    }

    const reasoning = match && match[2] ? match[2].trim() : "";
    const answer = content.replace(/<(think|thought)>[\s\S]*?(?:<\/\1>|$)/gi, "").trim();

    return {
      reasoning: reasoning.length > 0 ? reasoning : (content.includes("<think>") ? "Thinking..." : undefined),
      answer,
    };
  }

  // Shared renderer for bubble content (works for static and live streaming)
  function renderBubbleContent(bubbleEl: HTMLElement, content: string, isStreaming = false) {
    const parsed = parseReasoning(content);
    if (parsed.reasoning) {
      let details = bubbleEl.querySelector<HTMLDetailsElement>(".reasoning-accordion");
      let body = bubbleEl.querySelector<HTMLElement>(".reasoning-body");
      let answerDiv = bubbleEl.querySelector<HTMLElement>(".chat-answer-body");
      let summaryText = bubbleEl.querySelector<HTMLElement>(".reasoning-summary-text");
      let summaryIcon = bubbleEl.querySelector<HTMLElement>(".reasoning-summary-icon");

      if (!details) {
        bubbleEl.innerHTML = "";
        details = document.createElement("details");
        details.className = "reasoning-accordion";
        // Respect "Collapse thinking by default" setting
        const collapseDefault = isCollapseThinkingEnabled();
        details.open = !collapseDefault && (isStreaming || !parsed.answer);

        const summary = document.createElement("summary");
        summary.className = "reasoning-summary";
        summary.innerHTML = `
          <div class="reasoning-summary-left">
            <span class="reasoning-summary-icon"><i data-lucide="brain" class="${isStreaming && !parsed.answer ? 'reasoning-brain-pulsing' : ''}"></i></span>
            <span class="reasoning-summary-text">${isStreaming && !parsed.answer ? "Thinking..." : "Thought Process"}</span>
          </div>
          <i data-lucide="chevron-right" class="reasoning-chevron"></i>
        `;

        body = document.createElement("div");
        body.className = "reasoning-body";

        details.appendChild(summary);
        details.appendChild(body);
        bubbleEl.appendChild(details);
        renderIcons();
      }

      if (body) {
        body.textContent = parsed.reasoning;
        if (isStreaming) {
          body.scrollTop = body.scrollHeight;
        }
      }

      // Update summary header text & pulse icon dynamically
      if (summaryText && summaryIcon) {
        if (isStreaming && !parsed.answer) {
          if (summaryText.textContent !== "Thinking...") {
            summaryText.textContent = "Thinking...";
            summaryIcon.innerHTML = `<i data-lucide="brain" class="reasoning-brain-pulsing"></i>`;
            renderIcons();
          }
          if (!details.hasAttribute("data-user-toggled")) {
            details.open = !isCollapseThinkingEnabled();
          }
        } else {
          if (summaryText.textContent !== "Thought Process") {
            summaryText.textContent = "Thought Process";
            summaryIcon.innerHTML = `<i data-lucide="brain"></i>`;
            renderIcons();
          }
          if (!isStreaming && parsed.answer && !details.hasAttribute("data-user-toggled")) {
            details.open = false;
          }
        }
      }

      if (details && !details.hasAttribute("data-listener-attached")) {
        details.setAttribute("data-listener-attached", "true");
        details.addEventListener("toggle", () => {
          details.setAttribute("data-user-toggled", "true");
        });
      }

      if (!answerDiv) {
        answerDiv = document.createElement("div");
        answerDiv.className = "chat-answer-body";
        bubbleEl.appendChild(answerDiv);
      }

      if (parsed.answer) {
        answerDiv.style.display = "";
        answerDiv.className = "chat-answer-body";
        answerDiv.innerHTML = renderMarkdown(parsed.answer);
        renderIcons(answerDiv);
      } else {
        if (isStreaming) {
          // While thoughts are actively streaming, don't show a redundant/confusing "Thinking..." underneath the open thoughts!
          answerDiv.style.display = "none";
        } else {
          // Streaming finished and model only output reasoning
          answerDiv.style.display = "";
          answerDiv.className = "chat-answer-body chat-answer-empty";
          answerDiv.textContent = "";
        }
      }
    } else {
      const details = bubbleEl.querySelector(".reasoning-accordion");
      if (details) {
        bubbleEl.innerHTML = "";
      }
      if (content) {
        bubbleEl.innerHTML = renderMarkdown(content);
        renderIcons(bubbleEl);
      } else if (isStreaming) {
        bubbleEl.innerHTML = `
          <div class="chat-thinking-indicator">
            <span class="chat-thinking-dots">
              <span class="chat-thinking-dot"></span>
              <span class="chat-thinking-dot"></span>
              <span class="chat-thinking-dot"></span>
            </span>
            <span>Thinking...</span>
          </div>
        `;
      } else {
        bubbleEl.textContent = "";
      }
    }
  }

  // Render stage (chat history tree path)
  function renderStage() {
    if (sessionTitle) {
      sessionTitle.textContent = currentSession.title || "Chat Playground";
    }
    if (reasoningSelect) {
      reasoningSelect.value = currentSession.reasoningEffort || "default";
    }
    container.innerHTML = "";

    const path = getActiveConversationPath(currentSession);

    if (path.length === 0) {
      const emptyDiv = document.createElement("div");
      emptyDiv.className = "chat-empty-state";
      emptyDiv.innerHTML = `
        <div class="chat-empty-icon"><i data-lucide="sparkles"></i></div>
        <div class="chat-empty-title">Playground Ready</div>
        <div class="chat-empty-desc">Chat with your local model in real time. Edit or regenerate any turn to branch conversations.</div>
        <div class="chat-prompt-starters">
          <button type="button" class="prompt-starter-chip" data-prompt="Explain how attention works in transformers simply.">
            Explain a concept<span>Transformers &amp; attention</span>
          </button>
          <button type="button" class="prompt-starter-chip" data-prompt="Write a clean, well-commented Python function to parse and validate JSON files.">
            Write code<span>Python JSON validator</span>
          </button>
          <button type="button" class="prompt-starter-chip" data-prompt="Build a minimal, modern single-file HTML pomodoro timer with CSS and JS.">
            Build an HTML app<span>Live previewable timer</span>
          </button>
          <button type="button" class="prompt-starter-chip" data-prompt="Summarize the key trade-offs between CPU-only, GPU-only, and MoE offloading for local LLMs.">
            Compare trade-offs<span>Local LLM inference modes</span>
          </button>
        </div>
      `;
      emptyDiv.querySelectorAll<HTMLButtonElement>(".prompt-starter-chip").forEach((chip) => {
        chip.addEventListener("click", () => {
          const prompt = chip.getAttribute("data-prompt") || "";
          if (prompt && input) {
            input.value = prompt;
            input.style.height = "auto";
            input.style.height = `${Math.min(input.scrollHeight, 160)}px`;
            input.focus();
          }
        });
      });
      container.appendChild(emptyDiv);
      renderIcons();
      return;
    }

    path.forEach((node) => {
      const wrapper = document.createElement("div");
      wrapper.className = `chat-entry-wrapper ${node.role}`;
      wrapper.id = `chat-node-${node.id}`;

      // Content bubble (without "You" / "Assistant" text header)
      const bubble = document.createElement("div");
      bubble.className = `chat-entry ${node.role}`;

      if (node.role === "assistant") {
        const isStreamingThis = activeStreamingSessionId === currentSession.id && node.id === activeStreamingNodeId;
        renderBubbleContent(bubble, node.content, isStreamingThis);
      } else {
        let userHtml = "";
        if (node.images && node.images.length > 0) {
          userHtml += `<div class="chat-entry-images">`;
          node.images.forEach((imgUrl) => {
            userHtml += `<div class="chat-entry-image-wrap" title="Click to view full image"><img src="${imgUrl}" alt="Attached image" class="chat-entry-img" /></div>`;
          });
          userHtml += `</div>`;
        }
        if (node.content) {
          userHtml += renderMarkdown(node.content);
        }
        bubble.innerHTML = userHtml;

        bubble.querySelectorAll<HTMLImageElement>(".chat-entry-img").forEach((img) => {
          img.addEventListener("click", () => {
            openImageModal(img.src);
          });
        });

        renderIcons();
      }

      wrapper.appendChild(bubble);

      // Meta bar with sibling pagination & action buttons
      const metaBar = document.createElement("div");
      metaBar.className = "entry-meta-bar";

      // Branch pagination pill (< 1 / 2 >)
      const siblingInfo = getSiblingInfo(currentSession, node.id);
      if (siblingInfo.total > 1) {
        const branchNav = document.createElement("div");
        branchNav.className = "branch-nav";

        const btnPrev = document.createElement("button");
        btnPrev.className = "branch-btn";
        btnPrev.disabled = siblingInfo.index <= 1;
        btnPrev.title = "Previous variation";
        btnPrev.innerHTML = `<i data-lucide="chevron-left"></i>`;
        btnPrev.addEventListener("click", () => {
          if (siblingInfo.index > 1) {
            const targetSibling = siblingInfo.siblings[siblingInfo.index - 2];
            if (targetSibling) {
              switchSiblingBranch(currentSession, targetSibling.id);
              renderStage();
            }
          }
        });

        const pillText = document.createElement("span");
        pillText.className = "branch-counter";
        pillText.textContent = `${siblingInfo.index} / ${siblingInfo.total}`;

        const btnNext = document.createElement("button");
        btnNext.className = "branch-btn";
        btnNext.disabled = siblingInfo.index >= siblingInfo.total;
        btnNext.title = "Next variation";
        btnNext.innerHTML = `<i data-lucide="chevron-right"></i>`;
        btnNext.addEventListener("click", () => {
          if (siblingInfo.index < siblingInfo.total) {
            const targetSibling = siblingInfo.siblings[siblingInfo.index];
            if (targetSibling) {
              switchSiblingBranch(currentSession, targetSibling.id);
              renderStage();
            }
          }
        });

        branchNav.appendChild(btnPrev);
        branchNav.appendChild(pillText);
        branchNav.appendChild(btnNext);
        metaBar.appendChild(branchNav);
      } else {
        const spacer = document.createElement("span");
        metaBar.appendChild(spacer);
      }

      // Actions toolbar
      const actionsDiv = document.createElement("div");
      actionsDiv.className = "entry-actions";

      // Copy button
      const copyBtn = document.createElement("button");
      copyBtn.className = "entry-action-btn";
      copyBtn.title = "Copy message";
      copyBtn.innerHTML = `<i data-lucide="copy"></i><span>Copy</span>`;
      copyBtn.addEventListener("click", () => {
        navigator.clipboard.writeText(node.content);
        copyBtn.innerHTML = `<i data-lucide="check"></i><span>Copied</span>`;
        renderIcons();
        setTimeout(() => {
          copyBtn.innerHTML = `<i data-lucide="copy"></i><span>Copy</span>`;
          renderIcons();
        }, 1500);
      });
      actionsDiv.appendChild(copyBtn);

      // User node: Edit button
      if (node.role === "user") {
        const editBtn = document.createElement("button");
        editBtn.className = "entry-action-btn";
        editBtn.title = "Edit message & branch";
        editBtn.innerHTML = `<i data-lucide="edit-2"></i><span>Edit</span>`;
        editBtn.addEventListener("click", () => {
          showInlineEdit(wrapper, bubble, metaBar, node);
        });
        actionsDiv.appendChild(editBtn);
      }

      // Assistant node: Continue & Regenerate buttons
      if (node.role === "assistant") {
        const continueBtn = document.createElement("button");
        continueBtn.className = "entry-action-btn";
        continueBtn.title = "Continue generation from this response";
        continueBtn.innerHTML = `<i data-lucide="play"></i><span>Continue</span>`;
        continueBtn.addEventListener("click", () => {
          executeContinue(node);
        });
        actionsDiv.appendChild(continueBtn);

        const regenBtn = document.createElement("button");
        regenBtn.className = "entry-action-btn";
        regenBtn.title = "Regenerate alternative response";
        regenBtn.innerHTML = `<i data-lucide="rotate-ccw"></i><span>Regenerate</span>`;
        regenBtn.addEventListener("click", () => {
          executeRegenerate(node);
        });
        actionsDiv.appendChild(regenBtn);
      }

      metaBar.appendChild(actionsDiv);
      wrapper.appendChild(metaBar);
      container.appendChild(wrapper);
    });

    const continueWrap = document.querySelector<HTMLElement>("#chat-continue-wrap");
    if (continueWrap) {
      const last = path.length > 0 ? path[path.length - 1] : undefined;
      continueWrap.style.display = (last && last.role === "assistant" && !activeStreamingSessionId) ? "flex" : "none";
    }

    container.scrollTop = container.scrollHeight;
    renderIcons();
  }

  // Inline edit handler for user messages
  function showInlineEdit(wrapper: HTMLElement, bubble: HTMLElement, metaBar: HTMLElement, node: ChatNode) {
    const header = wrapper.querySelector<HTMLElement>(".entry-header");
    if (header) header.style.display = "none";
    bubble.style.display = "none";
    metaBar.style.display = "none";
    wrapper.classList.add("is-editing");

    const editForm = document.createElement("form");
    editForm.className = "inline-edit-form";

    const textarea = document.createElement("textarea");
    textarea.className = "inline-edit-textarea";
    textarea.spellcheck = true;
    textarea.value = node.content;

    const autoResize = () => {
      textarea.style.height = "auto";
      textarea.style.height = `${Math.min(Math.max(textarea.scrollHeight, 110), 420)}px`;
    };
    textarea.addEventListener("input", autoResize);

    textarea.addEventListener("keydown", (e: KeyboardEvent) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        editForm.dispatchEvent(new Event("submit", { cancelable: true }));
      }
    });

    const actions = document.createElement("div");
    actions.className = "inline-edit-actions";

    const btnCancel = document.createElement("button");
    btnCancel.type = "button";
    btnCancel.className = "btn btn-secondary btn-sm";
    btnCancel.textContent = "Cancel";
    btnCancel.addEventListener("click", () => {
      editForm.remove();
      wrapper.classList.remove("is-editing");
      if (header) header.style.display = "inline-flex";
      bubble.style.display = "block";
      metaBar.style.display = "flex";
    });

    const btnSave = document.createElement("button");
    btnSave.type = "submit";
    btnSave.className = "btn btn-primary btn-sm";
    btnSave.textContent = "Save & Branch";

    actions.appendChild(btnCancel);
    actions.appendChild(btnSave);
    editForm.appendChild(textarea);
    editForm.appendChild(actions);

    editForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const updatedText = textarea.value.trim();
      if (!updatedText) return;

      editForm.remove();
      wrapper.classList.remove("is-editing");
      editMessageNode(currentSession, node.id, updatedText, node.images);
      renderSessions();
      renderStage();

      await triggerAssistantGeneration();
    });

    wrapper.insertBefore(editForm, metaBar);
    autoResize();
    textarea.focus();
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
  }

  // Regenerate assistant response
  async function executeRegenerate(assistantNode: ChatNode) {
    if (!isServerRunning) {
      showToast("Start the server on the Overview tab before generating responses.", "warning", "Server Stopped");
      return;
    }
    regenerateAssistantNode(currentSession, assistantNode.id);
    saveSession(currentSession);
    renderSessions();
    renderStage();
    await triggerAssistantGeneration();
  }

  // Continue assistant generation from where it left off (seamlessly in the same turn)
  async function executeContinue(fromNode?: ChatNode) {
    if (!isServerRunning) {
      showToast("Start the server on the Overview tab before testing in the playground.", "warning", "Server Stopped");
      return;
    }
    if (activeStreamingSessionId) {
      showToast("Generation is already in progress. Stop or wait for it to finish.", "warning");
      return;
    }

    if (fromNode) {
      currentSession.activeNodeId = fromNode.id;
    }

    const path = getActiveConversationPath(currentSession);
    const lastNode = path.length > 0 ? path[path.length - 1] : undefined;

    if (!lastNode) {
      showToast("No messages to continue from.", "info");
      return;
    }

    if (lastNode.role !== "assistant") {
      // If the last node was a user message, just trigger normal assistant generation
      await triggerAssistantGeneration(false);
      return;
    }

    // Continue the assistant message directly in the same turn without creating extra chat bubbles
    await triggerAssistantGeneration(true);
  }

  // Active streaming state tracking
  let activeStreamingSessionId = "";
  let activeStreamingNodeId = "";
  let activeReasoningText = "";
  let activeContentText = "";
  let activeContinueRawMode = false;
  let activeStreamingTimeout: any = null;
  let pendingStreamRenderTimer: number | null = null;
  let pendingStreamSession: ChatSession | null = null;
  let pendingStreamNode: ChatNode | undefined = undefined;
  let pendingStreamText = "";

  function cancelPendingStreamRender() {
    if (pendingStreamRenderTimer !== null) {
      clearTimeout(pendingStreamRenderTimer);
      pendingStreamRenderTimer = null;
    }
    pendingStreamSession = null;
    pendingStreamNode = undefined;
    pendingStreamText = "";
  }

  function flushStreamRender() {
    pendingStreamRenderTimer = null;
    const sess = pendingStreamSession;
    const node = pendingStreamNode;
    const text = pendingStreamText;
    if (!sess || sess.id !== currentSession.id || !activeStreamingSessionId) return;

    const wasNearBottom = (container.scrollHeight - container.scrollTop - container.clientHeight) < 120;
    const bubbleEl = (node ? document.querySelector<HTMLElement>(`#chat-node-${node.id} .chat-entry`) : null)
      || (activeStreamingNodeId ? document.querySelector<HTMLElement>(`#chat-node-${activeStreamingNodeId} .chat-entry`) : null)
      || document.querySelector<HTMLElement>(`.chat-entry-wrapper.assistant:last-child .chat-entry`);

    if (bubbleEl) {
      isStreamingMarkdownRender = true;
      try {
        renderBubbleContent(bubbleEl, text, true);
      } finally {
        isStreamingMarkdownRender = false;
      }
      // Keep the latest streamed lines visible inside the compact scrollable code window
      const lastPre = bubbleEl.querySelector<HTMLElement>(".code-block-container:not(.code-expanded):not(.preview-active):last-of-type pre");
      if (lastPre) {
        lastPre.scrollTop = lastPre.scrollHeight;
      }
    }
    if (wasNearBottom) {
      container.scrollTop = container.scrollHeight;
    }
  }

  function setGeneratingState(generating: boolean) {
    const sendBtn = document.querySelector<HTMLButtonElement>("#btn-chat-send");
    if (!sendBtn) return;
    if (generating) {
      sendBtn.innerHTML = `<i data-lucide="square" style="width: 14px; height: 14px; fill: currentColor;"></i>`;
      sendBtn.title = "Stop generation";
      sendBtn.classList.add("chat-stop-btn");
      sendBtn.disabled = false;
    } else {
      sendBtn.innerHTML = `<i data-lucide="send"></i>`;
      sendBtn.title = "Send message";
      sendBtn.classList.remove("chat-stop-btn");
      sendBtn.disabled = false;
    }
    const continueWrap = document.querySelector<HTMLElement>("#chat-continue-wrap");
    if (continueWrap) {
      if (generating) {
        continueWrap.style.display = "none";
      } else {
        const path = getActiveConversationPath(currentSession);
        const lastNode = path.length > 0 ? path[path.length - 1] : undefined;
        continueWrap.style.display = (lastNode && lastNode.role === "assistant") ? "flex" : "none";
      }
    }
    renderIcons();
  }

  // Subscribe to Go-driven chat stream events (100% OS-agnostic across Linux, macOS, and Windows)
  events.chatChunk.on((chunk) => {
    // Prioritize active in-memory session if sessionId matches, avoiding stale localStorage lookups
    const session = (currentSession && currentSession.id === chunk.sessionId)
      ? currentSession
      : (sessions.find((s) => s.id === chunk.sessionId) || currentSession);
    const isCurrent = session.id === currentSession.id;

    const targetNodeId = chunk.nodeId || activeStreamingNodeId;
    let targetNode = (targetNodeId && session.nodes[targetNodeId]) ? session.nodes[targetNodeId] : undefined;
    if (!targetNode) {
      const path = getActiveConversationPath(session);
      const last = path[path.length - 1];
      if (last && last.role === "assistant") {
        targetNode = last;
      }
    }

    if (chunk.error) {
      cancelPendingStreamRender();
      if (activeStreamingTimeout) {
        clearTimeout(activeStreamingTimeout);
        activeStreamingTimeout = null;
      }
      if (targetNode) {
        targetNode.content = `Error: ${chunk.error}`;
        saveSession(session);
        if (isCurrent) renderStage();
      }
      if (isCurrent) setGeneratingState(false);
      activeStreamingSessionId = "";
      activeStreamingNodeId = "";
      activeContinueRawMode = false;
      showToast(chunk.error, "error", "Generation Failed");
      return;
    }

    if (chunk.reasoning || chunk.content) {
      if (activeStreamingTimeout) {
        clearTimeout(activeStreamingTimeout);
        activeStreamingTimeout = null;
      }
    }

    if (chunk.reasoning && !activeContinueRawMode) {
      activeReasoningText += chunk.reasoning;
    }
    if (chunk.content) {
      activeContentText += chunk.content;
    }

    let fullText = activeContentText;
    if (!activeContinueRawMode && activeReasoningText && !activeContentText.includes("<think>")) {
      fullText = `<think>\n${activeReasoningText}\n</think>\n${activeContentText}`;
    }

    if (targetNode) {
      targetNode.content = fullText;
    }

    if (chunk.done) {
      cancelPendingStreamRender();
      if (activeStreamingTimeout) {
        clearTimeout(activeStreamingTimeout);
        activeStreamingTimeout = null;
      }
      activeStreamingSessionId = "";
      activeStreamingNodeId = "";
      activeContinueRawMode = false;
      if (targetNode) {
        targetNode.content = fullText;
      }
      saveSession(session);
      if (isCurrent) {
        renderSessions();
        renderStage();
        setGeneratingState(false);
        if (chunk.finishReason === "length") {
          showToast(
            "Generation hit the Context Size (-c) or Max Tokens limit. Increase Context Size in Configuration or click Continue.",
            "warning",
            "Limit Reached",
            7000
          );
        }
      } else {
        setGeneratingState(false);
      }
      return;
    }

    if (isCurrent) {
      pendingStreamSession = session;
      pendingStreamNode = targetNode;
      pendingStreamText = fullText;
      if (pendingStreamRenderTimer === null) {
        pendingStreamRenderTimer = window.setTimeout(() => {
          requestAnimationFrame(flushStreamRender);
        }, 45);
      }
    }
  });

  // Continue pill button click handler
  const continueBarBtn = document.querySelector<HTMLButtonElement>("#btn-chat-continue");
  continueBarBtn?.addEventListener("click", async () => {
    await executeContinue();
  });

  // Stop button handler if clicked while streaming
  const chatSendBtn = document.querySelector<HTMLButtonElement>("#btn-chat-send");
  chatSendBtn?.addEventListener("click", async (e) => {
    if (activeStreamingSessionId) {
      e.preventDefault();
      e.stopPropagation();
      if (activeStreamingTimeout) {
        clearTimeout(activeStreamingTimeout);
        activeStreamingTimeout = null;
      }
      await LlamaService.stopChatStream(activeStreamingSessionId);
      setGeneratingState(false);
      activeStreamingSessionId = "";
      activeStreamingNodeId = "";
    }
  });

  // Trigger inference generation for the current active branch with live streaming
  async function triggerAssistantGeneration(isContinuation = false) {
    if (!isServerRunning) {
      showToast("Start the server on the Overview tab before testing in the playground.", "warning", "Server Stopped");
      return;
    }

    const path = getActiveConversationPath(currentSession);
    let activeNode = path.length > 0 ? path[path.length - 1] : undefined;

    let targetNode: ChatNode;
    let prefillContent = "";

    if (isContinuation && activeNode && activeNode.role === "assistant") {
      targetNode = activeNode;
      prefillContent = targetNode.content || "";
      if (prefillContent.includes("<think>") || prefillContent.includes("<thought>")) {
        activeContinueRawMode = true;
        activeReasoningText = "";
        activeContentText = prefillContent;
      } else {
        activeContinueRawMode = false;
        activeReasoningText = "";
        activeContentText = prefillContent;
      }
    } else if (!activeNode || activeNode.role === "user") {
      targetNode = addMessageToSession(currentSession, "assistant", "");
      saveSession(currentSession);
      renderSessions();
      renderStage();
      activeContinueRawMode = false;
      activeReasoningText = "";
      activeContentText = "";
    } else {
      targetNode = activeNode;
      targetNode.content = "";
      saveSession(currentSession);
      renderSessions();
      renderStage();
      activeContinueRawMode = false;
      activeReasoningText = "";
      activeContentText = "";
    }

    activeStreamingSessionId = currentSession.id;
    activeStreamingNodeId = targetNode.id;
    setGeneratingState(true);

    const bubbleEl = document.querySelector<HTMLElement>(`#chat-node-${targetNode.id} .chat-entry`);
    if (bubbleEl) {
      renderBubbleContent(bubbleEl, isContinuation ? targetNode.content : "", true);
    }

    const messagesToSend: any[] = [];
    getActiveConversationPath(currentSession)
      .filter((n) => n.id !== targetNode.id)
      .forEach((n) => {
        if (n.role === "user" && n.images && n.images.length > 0) {
          const parts: any[] = [];
          if (n.content && n.content.trim()) {
            parts.push({ type: "text", text: n.content.trim() });
          } else {
            parts.push({ type: "text", text: "Describe this image in detail." });
          }
          n.images.forEach((img) => {
            parts.push({
              type: "image_url",
              image_url: { url: img },
            });
          });
          messagesToSend.push({ role: n.role, content: parts });
        } else {
          messagesToSend.push({ role: n.role, content: n.content });
        }
      });

    // If continuing from where it left off, append targetNode as the assistant prefill
    if (isContinuation && prefillContent) {
      messagesToSend.push({ role: "assistant", content: prefillContent });
    }

    // Inject persona system prompt
    const persona = getPersonaById(currentSession.personaId);
    if (persona && persona.systemPrompt) {
      messagesToSend.unshift({ role: "system" as any, content: persona.systemPrompt });
    }

    const tempVal = Number($<HTMLInputElement>("#cfg-temp")?.value || 0.7);
    const routerSelect = document.querySelector<HTMLSelectElement>("#chat-router-model-select");
    const routerCheck = document.querySelector<HTMLInputElement>("#cfg-router-mode");
    const modelArg = routerCheck && routerCheck.checked && routerSelect && routerSelect.value ? routerSelect.value : "";
    const reasoningEffort = reasoningSelect ? reasoningSelect.value : (currentSession.reasoningEffort || "default");

    const initialLen = isContinuation ? activeContentText.length : 0;

    // Fallback safety timeout: if no stream tokens are delivered within 35 seconds, fallback automatically to non-streaming RPC
    if (activeStreamingTimeout) clearTimeout(activeStreamingTimeout);
    activeStreamingTimeout = setTimeout(async () => {
      if (activeStreamingSessionId === currentSession.id && (activeContentText.length === initialLen && !activeReasoningText)) {
        console.warn("No stream chunks received within 35s, initiating non-streaming fallback...");
        try {
          const reply = modelArg
            ? await LlamaService.sendChatWithModel(modelArg, messagesToSend, tempVal, reasoningEffort)
            : await LlamaService.sendChat(messagesToSend, tempVal, reasoningEffort);
          targetNode.content = isContinuation ? (prefillContent + reply) : reply;
          saveSession(currentSession);
          renderSessions();
          renderStage();
        } catch (fallbackErr: any) {
          targetNode.content = `Error: ${fallbackErr.message || fallbackErr}`;
          saveSession(currentSession);
          renderStage();
          showToast(fallbackErr.message || String(fallbackErr), "error", "Generation Failed");
        } finally {
          setGeneratingState(false);
          activeStreamingSessionId = "";
          activeStreamingNodeId = "";
        }
      }
    }, 35000);

    try {
      // Stream directly via Go backend (100% OS-agnostic across Linux, macOS, and Windows)
      await LlamaService.streamChat(
        currentSession.id,
        targetNode.id,
        modelArg,
        messagesToSend,
        tempVal,
        reasoningEffort
      );
    } catch (err: any) {
      if (activeStreamingTimeout) {
        clearTimeout(activeStreamingTimeout);
        activeStreamingTimeout = null;
      }
      targetNode.content = `Error: ${err.message || err}`;
      saveSession(currentSession);
      renderStage();
      setGeneratingState(false);
      activeStreamingSessionId = "";
      activeStreamingNodeId = "";
      showToast(err.message || String(err), "error", "Stream Error");
    }
  }

  // Image attachment button & file picker
  const attachBtn = document.querySelector<HTMLButtonElement>("#btn-chat-attach-image");
  const fileInput = document.querySelector<HTMLInputElement>("#chat-file-input");

  attachBtn?.addEventListener("click", () => {
    if (!isVisionActive()) {
      showToast("Vision adaptor (--mmproj) is not attached. Attach a vision projector in Configuration to input images.", "warning", "Vision Adaptor Required");
      return;
    }
    fileInput?.click();
  });

  fileInput?.addEventListener("change", () => {
    if (fileInput.files) {
      Array.from(fileInput.files).forEach(addChatImageFile);
      fileInput.value = "";
    }
  });

  // Clipboard paste for images
  input.addEventListener("paste", (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item) continue;
      if (item.type.indexOf("image") !== -1) {
        if (!isVisionActive()) {
          showToast("Vision adaptor (--mmproj) is not attached. Attach a vision projector in Configuration to input images.", "warning", "Vision Adaptor Required");
          return;
        }
        const file = item.getAsFile();
        if (file) {
          addChatImageFile(file);
          e.preventDefault();
        }
      }
    }
  });

  // Drag and drop images into chat
  const chatInputWrapper = document.querySelector<HTMLElement>("#chat-input-wrapper");
  const chatLog = document.querySelector<HTMLElement>("#chat-messages");

  [chatInputWrapper, chatLog].forEach((target) => {
    if (!target) return;
    target.addEventListener("dragover", (e) => {
      e.preventDefault();
      if (isVisionActive()) {
        chatInputWrapper?.classList.add("chat-drop-active");
      }
    });

    target.addEventListener("dragleave", () => {
      chatInputWrapper?.classList.remove("chat-drop-active");
    });

    target.addEventListener("drop", (e) => {
      e.preventDefault();
      chatInputWrapper?.classList.remove("chat-drop-active");
      if (!isVisionActive()) {
        showToast("Vision adaptor (--mmproj) is not attached. Attach a vision projector in Configuration to input images.", "warning", "Vision Adaptor Required");
        return;
      }
      if (e.dataTransfer?.files) {
        Array.from(e.dataTransfer.files).forEach((file) => {
          if (file.type.startsWith("image/")) {
            addChatImageFile(file);
          }
        });
      }
    });
  });

  // Handle new message submit from bottom bar
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    const images = pendingChatImages.map((img) => img.dataUrl);

    if (!text && images.length === 0) return;

    if (!isServerRunning) {
      showToast("Start the server on the Overview tab before testing in the playground.", "warning", "Server Stopped");
      return;
    }

    input.value = "";
    input.style.height = "auto";
    pendingChatImages = [];
    renderChatImagePreviews();

    addMessageToSession(currentSession, "user", text, images);
    saveSession(currentSession);
    renderSessions();
    renderStage();

    await triggerAssistantGeneration();
  });

  // Initial load
  renderPersonaOptions();
  renderSessions();
  renderStage();
  updateVisionUI();
}


window.addEventListener("DOMContentLoaded", init);
