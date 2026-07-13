const els = {
  enabled: document.getElementById("enabledToggle"),
  language: document.getElementById("languageSelect"),
  apiUrl: document.getElementById("apiUrl"),
  apiKey: document.getElementById("apiKey"),
  username: document.getElementById("username"),
  aiProvider: document.getElementById("aiProvider"),
  aiApiKey: document.getElementById("aiApiKey"),
  aiModel: document.getElementById("aiModel"),
  githubRepo: document.getElementById("githubRepo"),
  status: document.getElementById("statusMsg"),

  docsClientId: document.getElementById("docsClientId"),
  docsClientSecret: document.getElementById("docsClientSecret"),
  docsRedirectUri: document.getElementById("docsRedirectUri"),
  docsDisconnectBtn: document.getElementById("docsDisconnectBtn"),
  docsAuthStatus: document.getElementById("docsAuthStatus"),

  dictCount: document.getElementById("dictCount"),
  dictList: document.getElementById("dictList"),
  dictWordInput: document.getElementById("dictWordInput"),
  dictAddBtn: document.getElementById("dictAddBtn"),

  currentVersion: document.getElementById("currentVersion"),
  checkUpdatesBtn: document.getElementById("checkUpdatesBtn"),
  updateCheckStatus: document.getElementById("updateCheckStatus"),
  updateBanner: document.getElementById("updateBanner"),
  updateBannerText: document.getElementById("updateBannerText"),
  updateBannerLink: document.getElementById("updateBannerLink")
};

const KEYS = [
  "enabled", "language", "apiUrl", "apiKey", "username",
  "aiProvider", "aiApiKey", "aiModel", "githubRepo",
  "docsClientId", "docsClientSecret"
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
  els.githubRepo.value = stored.githubRepo || "";
  els.docsClientId.value = stored.docsClientId || "";
  els.docsClientSecret.value = stored.docsClientSecret || "";
  els.docsRedirectUri.textContent = `https://${chrome.runtime.id}.chromiumapp.org/`;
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
  els.githubRepo.addEventListener("change", save);
  els.docsClientId.addEventListener("change", save);
  els.docsClientSecret.addEventListener("change", save);
  els.docsDisconnectBtn.addEventListener("click", onDocsDisconnectClick);

  els.currentVersion.textContent = `v${chrome.runtime.getManifest().version}`;
  els.checkUpdatesBtn.addEventListener("click", onCheckUpdatesClick);

  els.dictAddBtn.addEventListener("click", onAddWord);
  els.dictWordInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") onAddWord();
  });

  await renderDictionary();
  await renderUpdateBanner();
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
    aiModel: els.aiModel.value.trim() || MODEL_PLACEHOLDER[els.aiProvider.value],
    githubRepo: els.githubRepo.value.trim().replace(/^https?:\/\/github\.com\//i, "").replace(/\/+$/, ""),
    docsClientId: els.docsClientId.value.trim(),
    docsClientSecret: els.docsClientSecret.value.trim()
  });
  els.githubRepo.value = (await chrome.storage.sync.get("githubRepo")).githubRepo || "";
  showStatus("Configurações salvas.");
}

let statusTimer;
function showStatus(msg) {
  els.status.textContent = msg;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => (els.status.textContent = ""), 1800);
}

// ---------- Dicionário pessoal ----------

async function renderDictionary() {
  const { userDictionary } = await chrome.storage.local.get(["userDictionary"]);
  const words = (userDictionary || []).slice().sort();
  els.dictCount.textContent = words.length;
  els.dictList.innerHTML = "";

  if (words.length === 0) {
    const li = document.createElement("li");
    li.className = "pb-dict-empty";
    li.textContent = "Nenhuma palavra adicionada ainda.";
    els.dictList.appendChild(li);
    return;
  }

  words.forEach((word) => {
    const li = document.createElement("li");
    const span = document.createElement("span");
    span.textContent = word;
    const removeBtn = document.createElement("button");
    removeBtn.className = "pb-dict-remove";
    removeBtn.textContent = "✕";
    removeBtn.title = "Remover do dicionário";
    removeBtn.addEventListener("click", () => removeWord(word));
    li.appendChild(span);
    li.appendChild(removeBtn);
    els.dictList.appendChild(li);
  });
}

async function onAddWord() {
  const word = els.dictWordInput.value.trim().toLowerCase();
  if (!word) return;
  const { userDictionary } = await chrome.storage.local.get(["userDictionary"]);
  const set = new Set(userDictionary || []);
  set.add(word);
  await chrome.storage.local.set({ userDictionary: Array.from(set) });
  els.dictWordInput.value = "";
  await renderDictionary();
  showStatus("Palavra adicionada ao dicionário.");
}

async function removeWord(word) {
  const { userDictionary } = await chrome.storage.local.get(["userDictionary"]);
  const set = new Set(userDictionary || []);
  set.delete(word);
  await chrome.storage.local.set({ userDictionary: Array.from(set) });
  await renderDictionary();
}

// ---------- Google Docs (OAuth) ----------

async function onDocsDisconnectClick() {
  await chrome.runtime.sendMessage({ type: "DOCS_DISCONNECT" });
  els.docsAuthStatus.textContent = "Desconectado. Na próxima vez você vai autorizar de novo.";
}

// ---------- Checagem de atualizações ----------

async function renderUpdateBanner() {
  const { updateAvailable } = await chrome.storage.local.get(["updateAvailable"]);
  if (!updateAvailable) {
    els.updateBanner.classList.add("pb-hidden");
    return;
  }
  els.updateBannerText.textContent = `Nova versão disponível: v${updateAvailable.version}`;
  els.updateBannerLink.href = updateAvailable.url;
  els.updateBanner.classList.remove("pb-hidden");
}

async function onCheckUpdatesClick() {
  els.checkUpdatesBtn.disabled = true;
  els.updateCheckStatus.textContent = "Verificando…";
  const resp = await chrome.runtime.sendMessage({ type: "CHECK_UPDATES" });
  els.checkUpdatesBtn.disabled = false;

  if (!resp?.ok) {
    els.updateCheckStatus.textContent = `Erro: ${resp?.error || "falha desconhecida"}`;
    return;
  }
  if (!resp.result.checked) {
    els.updateCheckStatus.textContent = resp.result.reason || "Configure o repositório acima.";
    return;
  }
  els.updateCheckStatus.textContent = resp.result.isNewer
    ? `Nova versão disponível: v${resp.result.latestVersion}`
    : "Você já está na versão mais recente.";
  await renderUpdateBanner();
}
