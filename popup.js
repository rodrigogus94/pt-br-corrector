const els = {
  enabled: document.getElementById("enabledToggle"),
  language: document.getElementById("languageSelect"),
  apiUrl: document.getElementById("apiUrl"),
  apiKey: document.getElementById("apiKey"),
  username: document.getElementById("username"),
  aiProvider: document.getElementById("aiProvider"),
  aiApiKey: document.getElementById("aiApiKey"),
  aiModel: document.getElementById("aiModel"),
  status: document.getElementById("statusMsg")
};

const KEYS = [
  "enabled", "language", "apiUrl", "apiKey", "username",
  "aiProvider", "aiApiKey", "aiModel"
];

const MODEL_PLACEHOLDER = {
  anthropic: "claude-haiku-4-5-20251001",
  openai: "gpt-4o-mini"
};

init();

async function init() {
  const stored = await chrome.storage.sync.get(KEYS);
  els.enabled.checked = stored.enabled !== false;
  els.language.value = stored.language || "pt-BR";
  els.apiUrl.value = stored.apiUrl || "https://api.languagetool.org/v2/check";
  els.apiKey.value = stored.apiKey || "";
  els.username.value = stored.username || "";
  els.aiProvider.value = stored.aiProvider || "anthropic";
  els.aiApiKey.value = stored.aiApiKey || "";
  els.aiModel.value = stored.aiModel || "";
  updateModelPlaceholder();

  els.enabled.addEventListener("change", save);
  els.language.addEventListener("change", save);
  els.apiUrl.addEventListener("change", save);
  els.apiKey.addEventListener("change", save);
  els.username.addEventListener("change", save);
  els.aiProvider.addEventListener("change", () => {
    updateModelPlaceholder();
    save();
  });
  els.aiApiKey.addEventListener("change", save);
  els.aiModel.addEventListener("change", save);
}

function updateModelPlaceholder() {
  els.aiModel.placeholder = MODEL_PLACEHOLDER[els.aiProvider.value] || "";
}

async function save() {
  await chrome.storage.sync.set({
    enabled: els.enabled.checked,
    language: els.language.value,
    apiUrl: els.apiUrl.value.trim() || "https://api.languagetool.org/v2/check",
    apiKey: els.apiKey.value.trim(),
    username: els.username.value.trim(),
    aiProvider: els.aiProvider.value,
    aiApiKey: els.aiApiKey.value.trim(),
    aiModel: els.aiModel.value.trim() || MODEL_PLACEHOLDER[els.aiProvider.value]
  });
  showStatus("Configurações salvas.");
}

let statusTimer;
function showStatus(msg) {
  els.status.textContent = msg;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => (els.status.textContent = ""), 1800);
}
