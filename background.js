// background.js — service worker (Manifest V3)
// Centraliza as chamadas de rede: verificação ortográfica/gramatical e,
// opcionalmente, a melhoria de texto com IA (Anthropic Claude ou OpenAI).

const DEFAULT_SETTINGS = {
  enabled: true,
  apiUrl: "https://api.languagetool.org/v2/check",
  language: "pt-BR",
  apiKey: "",       // opcional: chave de conta Premium do serviço de verificação
  username: "",     // opcional: usuário da conta Premium
  minTextLength: 3,
  debounceMs: 900,
  userDictionary: [], // palavras marcadas como "Adicionar ao dicionário"

  // Melhoria de texto com IA (opcional, requer chave própria do usuário)
  aiProvider: "anthropic",   // "anthropic" | "openai"
  aiApiKey: "",
  aiModel: "claude-haiku-4-5-20251001"
};

chrome.runtime.onInstalled.addListener(async () => {
  const current = await chrome.storage.sync.get(Object.keys(DEFAULT_SETTINGS));
  const merged = { ...DEFAULT_SETTINGS, ...current };
  await chrome.storage.sync.set(merged);
  chrome.alarms.create("checkForUpdate", { periodInMinutes: 720 });
  checkForUpdate();
});

chrome.runtime.onStartup.addListener(() => checkForUpdate());
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "checkForUpdate") checkForUpdate();
});

// ---------- Verificação de nova versão publicada no GitHub ----------
// A extensão é carregada "sem compactação" (modo desenvolvedor), então o
// Chrome não a atualiza sozinho. Isto apenas avisa quando o manifest.json do
// repositório tem uma versão mais nova do que a instalada — a atualização em
// si continua manual (git pull + recarregar em chrome://extensions).
const UPDATE_MANIFEST_URL =
  "https://raw.githubusercontent.com/rodrigogus94/pt-br-corrector/main/manifest.json";

async function checkForUpdate() {
  try {
    const res = await fetch(`${UPDATE_MANIFEST_URL}?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) return;
    const remote = await res.json();
    const localVersion = chrome.runtime.getManifest().version;
    const isNewer = compareVersions(remote.version, localVersion) > 0;

    if (isNewer) {
      await chrome.storage.local.set({ updateAvailable: true, latestVersion: remote.version });
      chrome.action.setBadgeText({ text: "1" });
      chrome.action.setBadgeBackgroundColor({ color: "#E8A33D" });
    } else {
      await chrome.storage.local.set({ updateAvailable: false });
      chrome.action.setBadgeText({ text: "" });
    }
  } catch (_) {
    // sem internet ou GitHub indisponível: não faz nada, tenta de novo depois
  }
}

function compareVersions(a, b) {
  const pa = String(a).split(".").map(Number);
  const pb = String(b).split(".").map(Number);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === "CHECK_TEXT") {
    checkText(msg.text)
      .then((data) => sendResponse({ ok: true, data }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }
  if (msg?.type === "AI_IMPROVE") {
    improveText(msg.text)
      .then((text) => sendResponse({ ok: true, text }))
      .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }
});

async function checkText(text) {
  const settings = await chrome.storage.sync.get(Object.keys(DEFAULT_SETTINGS));
  const cfg = { ...DEFAULT_SETTINGS, ...settings };

  const body = new URLSearchParams();
  body.set("text", text);
  body.set("language", cfg.language || "pt-BR");
  body.set("enabledOnly", "false");
  if (cfg.apiKey) body.set("apiKey", cfg.apiKey);
  if (cfg.username) body.set("username", cfg.username);

  const res = await fetch(cfg.apiUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString()
  });

  if (!res.ok) {
    throw new Error(`O serviço de verificação respondeu ${res.status}`);
  }
  return res.json();
}

async function improveText(text) {
  const settings = await chrome.storage.sync.get(Object.keys(DEFAULT_SETTINGS));
  const cfg = { ...DEFAULT_SETTINGS, ...settings };

  if (!cfg.aiApiKey) {
    throw new Error(
      "Configure sua chave de API de IA nas configurações da extensão (clique no ícone da extensão)."
    );
  }

  const prompt =
    "Melhore o texto a seguir, escrito em português do Brasil. Corrija erros, " +
    "deixe mais claro, fluido e bem escrito, mantendo o significado original, o " +
    "tom e o tamanho aproximado. Responda apenas com o texto melhorado, sem " +
    "aspas, sem comentários e sem explicações.\n\nTexto:\n\"\"\"\n" +
    text +
    "\n\"\"\"";

  let improved;
  if (cfg.aiProvider === "openai") {
    improved = await callOpenAI(cfg, prompt);
  } else {
    improved = await callAnthropic(cfg, prompt);
  }

  return improved.trim().replace(/^["“]|["”]$/g, "");
}

async function callAnthropic(cfg, prompt) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": cfg.aiApiKey,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true"
    },
    body: JSON.stringify({
      model: cfg.aiModel || "claude-haiku-4-5-20251001",
      max_tokens: 1024,
      messages: [{ role: "user", content: prompt }]
    })
  });
  if (!res.ok) {
    const errText = await safeErrorText(res);
    throw new Error(`Falha na API da Anthropic (${res.status}): ${errText}`);
  }
  const data = await res.json();
  const textBlock = (data.content || []).find((b) => b.type === "text");
  if (!textBlock) throw new Error("Resposta da IA sem texto utilizável.");
  return textBlock.text;
}

async function callOpenAI(cfg, prompt) {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${cfg.aiApiKey}`
    },
    body: JSON.stringify({
      model: cfg.aiModel || "gpt-4o-mini",
      temperature: 0.4,
      messages: [
        { role: "system", content: "Você é um assistente de edição de texto em português do Brasil." },
        { role: "user", content: prompt }
      ]
    })
  });
  if (!res.ok) {
    const errText = await safeErrorText(res);
    throw new Error(`Falha na API da OpenAI (${res.status}): ${errText}`);
  }
  const data = await res.json();
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("Resposta da IA sem texto utilizável.");
  return content;
}

async function safeErrorText(res) {
  try {
    const data = await res.json();
    return data?.error?.message || JSON.stringify(data).slice(0, 200);
  } catch (_) {
    return res.statusText;
  }
}
