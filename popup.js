const els = {
  enabled: document.getElementById("enabledToggle"),
  language: document.getElementById("languageSelect"),
  apiUrl: document.getElementById("apiUrl"),
  apiKey: document.getElementById("apiKey"),
  username: document.getElementById("username"),
  aiProvider: document.getElementById("aiProvider"),
  aiApiKey: document.getElementById("aiApiKey"),
  aiModel: document.getElementById("aiModel"),
  status: document.getElementById("statusMsg"),
  dictionaryList: document.getElementById("dictionaryList"),
  dictionaryEmpty: document.getElementById("dictionaryEmpty"),
  clearDictionary: document.getElementById("clearDictionary"),
  addWordForm: document.getElementById("addWordForm"),
  newWordInput: document.getElementById("newWordInput"),
  updateBanner: document.getElementById("updateBanner"),
  updateBannerText: document.getElementById("updateBannerText")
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

  await renderDictionary();
  els.clearDictionary.addEventListener("click", async () => {
    await chrome.storage.sync.set({ userDictionary: [] });
    await renderDictionary();
    showStatus("Dicionário limpo.");
  });
  els.addWordForm.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    await addWord(els.newWordInput.value);
    els.newWordInput.value = "";
    els.newWordInput.focus();
  });

  await renderUpdateBanner();
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.userDictionary) renderDictionary();
    if (changes.updateAvailable || changes.latestVersion) renderUpdateBanner();
  });
}

async function renderUpdateBanner() {
  const { updateAvailable, latestVersion } = await chrome.storage.local.get([
    "updateAvailable",
    "latestVersion"
  ]);
  els.updateBanner.hidden = !updateAvailable;
  if (updateAvailable) {
    els.updateBannerText.textContent = `Nova versão disponível (${latestVersion}). Atualize com git pull e recarregue a extensão.`;
  }
}

async function renderDictionary() {
  const { userDictionary = [] } = await chrome.storage.sync.get("userDictionary");
  const words = userDictionary
    .filter((key) => key.startsWith("word::"))
    .map((key) => key.slice("word::".length))
    .sort((a, b) => a.localeCompare(b, "pt-BR"));

  els.dictionaryList.innerHTML = "";
  els.dictionaryEmpty.style.display = words.length ? "none" : "block";
  els.clearDictionary.style.display = words.length ? "inline" : "none";

  words.forEach((word) => {
    const li = document.createElement("li");
    li.className = "pb-dictionary-item";
    const span = document.createElement("span");
    span.textContent = word;
    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.textContent = "✕";
    removeBtn.title = "Remover do dicionário";
    removeBtn.addEventListener("click", () => removeWord(word));
    li.appendChild(span);
    li.appendChild(removeBtn);
    els.dictionaryList.appendChild(li);
  });
}

async function addWord(rawWord) {
  const word = rawWord.trim().toLowerCase();
  if (!word) return;
  const { userDictionary = [] } = await chrome.storage.sync.get("userDictionary");
  const key = `word::${word}`;
  if (userDictionary.includes(key)) {
    showStatus("Essa palavra já está no dicionário.");
    return;
  }
  await chrome.storage.sync.set({ userDictionary: [...userDictionary, key] });
  await renderDictionary();
  showStatus("Palavra adicionada ao dicionário.");
}

async function removeWord(word) {
  const { userDictionary = [] } = await chrome.storage.sync.get("userDictionary");
  const updated = userDictionary.filter((key) => key !== `word::${word}`);
  await chrome.storage.sync.set({ userDictionary: updated });
  await renderDictionary();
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
