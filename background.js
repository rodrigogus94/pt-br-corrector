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

  // Melhoria de texto com IA (opcional, requer chave própria do usuário)
  aiProvider: "anthropic",   // "anthropic" | "openai"
  aiApiKey: "",
  aiModel: "claude-haiku-4-5-20251001",

  // Checagem de novas versões via GitHub Releases (opcional)
  githubRepo: "", // formato "usuario/repositorio"

  // Integração com o Google Docs (OAuth do tipo "Aplicativo da Web",
  // criado pelo próprio usuário no Google Cloud Console — veja o README)
  docsClientId: "",
  docsClientSecret: ""
};

const UPDATE_ALARM = "ptbr-check-updates";

chrome.runtime.onInstalled.addListener(async () => {
  const current = await chrome.storage.sync.get(Object.keys(DEFAULT_SETTINGS));
  const merged = { ...DEFAULT_SETTINGS, ...current };
  await chrome.storage.sync.set(merged);

  chrome.alarms.create(UPDATE_ALARM, { periodInMinutes: 720, delayInMinutes: 1 });
  checkForUpdates();
});

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create(UPDATE_ALARM, { periodInMinutes: 720, delayInMinutes: 1 });
  checkForUpdates();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === UPDATE_ALARM) checkForUpdates();
});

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
  if (msg?.type === "CHECK_UPDATES") {
    checkForUpdates()
      .then((result) => sendResponse({ ok: true, result }))
      .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }
  if (msg?.type === "DOCS_GET_TOKEN") {
    getValidAccessToken(msg.interactive !== false)
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }
  if (msg?.type === "DOCS_DISCONNECT") {
    chrome.storage.local.remove("docsAuth")
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }
  if (msg?.type === "DOCS_CHECK_DOCUMENT") {
    checkGoogleDoc(msg.documentId)
      .then((result) => sendResponse({ ok: true, result }))
      .catch((err) => sendResponse({ ok: false, error: String(err?.message || err) }));
    return true;
  }
  if (msg?.type === "DOCS_APPLY_EDIT") {
    applyDocEdit(msg.documentId, msg.startIndex, msg.endIndex, msg.replacement)
      .then(() => sendResponse({ ok: true }))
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

// ---------- Checagem de novas versões (GitHub Releases) ----------

async function checkForUpdates() {
  const { githubRepo } = await chrome.storage.sync.get(["githubRepo"]);
  if (!githubRepo || !githubRepo.includes("/")) {
    await chrome.storage.local.remove("updateAvailable");
    chrome.action.setBadgeText({ text: "" });
    return { checked: false, reason: "Repositório do GitHub não configurado." };
  }

  const currentVersion = chrome.runtime.getManifest().version;

  const res = await fetch(`https://api.github.com/repos/${githubRepo}/releases/latest`, {
    headers: { Accept: "application/vnd.github+json" }
  });
  if (!res.ok) {
    throw new Error(`GitHub respondeu ${res.status} ao buscar a última versão.`);
  }
  const data = await res.json();
  const latestVersion = String(data.tag_name || "").replace(/^v/i, "");
  if (!latestVersion) throw new Error("Não foi possível identificar a versão mais recente.");

  const isNewer = compareVersions(latestVersion, currentVersion) > 0;

  if (isNewer) {
    await chrome.storage.local.set({
      updateAvailable: {
        version: latestVersion,
        url: data.html_url,
        publishedAt: data.published_at
      }
    });
    chrome.action.setBadgeText({ text: "•" });
    chrome.action.setBadgeBackgroundColor({ color: "#E8A33D" });
  } else {
    await chrome.storage.local.remove("updateAvailable");
    chrome.action.setBadgeText({ text: "" });
  }

  return { checked: true, currentVersion, latestVersion, isNewer };
}

function compareVersions(a, b) {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

// ---------- Integração com a API do Google Docs ----------
//
// chrome.identity.getAuthToken só funciona no Google Chrome oficial (outros
// navegadores baseados em Chromium, como Edge, Brave, Opera etc., retornam
// sempre "Function unsupported"). Por isso usamos aqui o fluxo padrão OAuth
// 2.0 com PKCE via chrome.identity.launchWebAuthFlow, que funciona em
// qualquer navegador Chromium, usando o client OAuth "Aplicativo da Web"
// que o usuário cria no Google Cloud Console (veja o README).

function getRedirectUri() {
  return `https://${chrome.runtime.id}.chromiumapp.org/`;
}

function base64UrlEncode(bytes) {
  let str = "";
  for (let i = 0; i < bytes.byteLength; i++) str += String.fromCharCode(bytes[i]);
  return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function randomUrlSafeString(byteLength) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

async function sha256Base64Url(text) {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return base64UrlEncode(new Uint8Array(digest));
}

async function getDocsOAuthConfig() {
  const { docsClientId, docsClientSecret } = await chrome.storage.sync.get([
    "docsClientId",
    "docsClientSecret"
  ]);
  if (!docsClientId || !docsClientSecret) {
    throw new Error(
      "Configure o Client ID e o Client Secret do Google Docs nas configurações da extensão."
    );
  }
  return { clientId: docsClientId, clientSecret: docsClientSecret };
}

async function storeTokens(tokenData, previousRefreshToken) {
  const expiresAt = Date.now() + Math.max(tokenData.expires_in - 60, 30) * 1000;
  const docsAuth = {
    accessToken: tokenData.access_token,
    refreshToken: tokenData.refresh_token || previousRefreshToken || null,
    expiresAt
  };
  await chrome.storage.local.set({ docsAuth });
  return docsAuth;
}

async function exchangeToken(body) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body)
  });
  if (!res.ok) {
    const errText = await safeErrorText(res);
    throw new Error(`Falha ao obter token do Google (${res.status}): ${errText}`);
  }
  return res.json();
}

// Abre a tela de consentimento do Google (só quando não há refresh token
// válido ainda) e troca o código de autorização por tokens.
async function launchAuthFlow(clientId, clientSecret) {
  const codeVerifier = randomUrlSafeString(64);
  const codeChallenge = await sha256Base64Url(codeVerifier);
  const state = randomUrlSafeString(16);
  const redirectUri = getRedirectUri();

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("scope", "https://www.googleapis.com/auth/documents");
  authUrl.searchParams.set("access_type", "offline");
  authUrl.searchParams.set("prompt", "consent");
  authUrl.searchParams.set("code_challenge", codeChallenge);
  authUrl.searchParams.set("code_challenge_method", "S256");
  authUrl.searchParams.set("state", state);

  const responseUrl = await new Promise((resolve, reject) => {
    chrome.identity.launchWebAuthFlow({ url: authUrl.toString(), interactive: true }, (url) => {
      if (chrome.runtime.lastError || !url) {
        reject(new Error(chrome.runtime.lastError?.message || "Autorização cancelada."));
        return;
      }
      resolve(url);
    });
  });

  const params = new URL(responseUrl).searchParams;
  if (params.get("state") !== state) {
    throw new Error("Resposta de autorização inválida (state não confere).");
  }
  const code = params.get("code");
  if (!code) {
    throw new Error(params.get("error") || "A autorização não retornou um código.");
  }

  const tokenData = await exchangeToken({
    client_id: clientId,
    client_secret: clientSecret,
    code,
    code_verifier: codeVerifier,
    grant_type: "authorization_code",
    redirect_uri: redirectUri
  });
  return storeTokens(tokenData);
}

async function refreshAccessToken(clientId, clientSecret, refreshToken) {
  const tokenData = await exchangeToken({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token"
  });
  return storeTokens(tokenData, refreshToken);
}

// Retorna um access token válido, renovando ou pedindo autorização
// conforme necessário. `interactive` controla se a tela de consentimento
// pode ser mostrada quando não há sessão válida.
async function getValidAccessToken(interactive) {
  const { clientId, clientSecret } = await getDocsOAuthConfig();
  const { docsAuth } = await chrome.storage.local.get(["docsAuth"]);

  if (docsAuth?.accessToken && docsAuth.expiresAt > Date.now()) {
    return docsAuth.accessToken;
  }

  if (docsAuth?.refreshToken) {
    try {
      const refreshed = await refreshAccessToken(clientId, clientSecret, docsAuth.refreshToken);
      return refreshed.accessToken;
    } catch (_) {
      // refresh token pode ter expirado/sido revogado — cai para reautorizar
    }
  }

  if (!interactive) {
    throw new Error("Não autorizado. Clique em ativar para conectar sua conta Google.");
  }

  const auth = await launchAuthFlow(clientId, clientSecret);
  return auth.accessToken;
}

async function docsApiFetch(path, options = {}) {
  const token = await getValidAccessToken(true);
  const res = await fetch(`https://docs.googleapis.com/v1/${path}`, {
    ...options,
    headers: {
      ...(options.headers || {}),
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    }
  });
  if (res.status === 401) {
    // token inválido apesar de "válido" no cache local — força renovação
    await chrome.storage.local.remove("docsAuth");
    const freshToken = await getValidAccessToken(true);
    const retry = await fetch(`https://docs.googleapis.com/v1/${path}`, {
      ...options,
      headers: {
        ...(options.headers || {}),
        Authorization: `Bearer ${freshToken}`,
        "Content-Type": "application/json"
      }
    });
    if (!retry.ok) throw new Error(`API do Google Docs respondeu ${retry.status}`);
    return retry.json();
  }
  if (!res.ok) {
    const errText = await safeErrorText(res);
    throw new Error(`API do Google Docs respondeu ${res.status}: ${errText}`);
  }
  return res.json();
}

// Percorre a estrutura do documento (apenas parágrafos do corpo principal —
// tabelas, cabeçalhos/rodapés e notas de rodapé ficam de fora nesta versão)
// e monta um texto plano junto com o mapeamento de cada trecho para o
// índice real usado pela API do Docs.
function flattenDocument(doc) {
  const runs = []; // { text, startIndex }
  let plainText = "";

  const content = doc.body?.content || [];
  for (const el of content) {
    const paragraph = el.paragraph;
    if (!paragraph) continue;
    for (const pe of paragraph.elements || []) {
      const textRun = pe.textRun;
      if (!textRun || typeof textRun.content !== "string") continue;
      runs.push({ text: textRun.content, startIndex: pe.startIndex });
      plainText += textRun.content;
    }
  }

  return { plainText, runs };
}

// Converte um offset dentro do texto plano concatenado para o índice real
// de caractere do documento (usado nas chamadas de edição da API).
function plainOffsetToDocIndex(runs, offset) {
  let acc = 0;
  for (const run of runs) {
    const len = run.text.length;
    if (offset <= acc + len) {
      return run.startIndex + (offset - acc);
    }
    acc += len;
  }
  const last = runs[runs.length - 1];
  return last ? last.startIndex + last.text.length : 1;
}

async function checkGoogleDoc(documentId) {
  const doc = await docsApiFetch(`documents/${documentId}`);
  const { plainText, runs } = flattenDocument(doc);

  if (!plainText.trim()) {
    return { title: doc.title, matches: [], plainText };
  }

  const checkResult = await checkText(plainText);
  const matches = (checkResult.matches || []).map((m) => ({
    ...m,
    docStartIndex: plainOffsetToDocIndex(runs, m.offset),
    docEndIndex: plainOffsetToDocIndex(runs, m.offset + m.length)
  }));

  return { title: doc.title, matches, plainText };
}

async function applyDocEdit(documentId, startIndex, endIndex, replacement) {
  const requests = [];
  if (endIndex > startIndex) {
    requests.push({
      deleteContentRange: { range: { startIndex, endIndex } }
    });
  }
  if (replacement) {
    requests.push({
      insertText: { location: { index: startIndex }, text: replacement }
    });
  }
  if (requests.length === 0) return;

  await docsApiFetch(`documents/${documentId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({ requests })
  });
}
