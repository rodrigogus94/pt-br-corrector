// docs-integration.js — roda somente em docs.google.com/document/*
//
// O Google Docs desenha o texto num <canvas>, então não existe um DOM de
// texto normal pra gente ler (diferente do restante da extensão). Por isso
// este arquivo usa uma estratégia totalmente diferente: fala direto com a
// API oficial do Google Docs (via OAuth), busca o conteúdo do documento,
// manda pro mesmo serviço de verificação usado no resto da extensão, e
// aplica as correções de volta através da própria API — sem tocar no
// canvas. Por isso a experiência aqui é um painel lateral, e não um
// sublinhado ao vivo como nos outros sites.

(() => {
  const STATE = {
    documentId: null,
    matches: [],
    checking: false
  };

  init();

  function init() {
    STATE.documentId = extractDocumentId(location.href);
    if (!STATE.documentId) return;
    injectActivateButton();
  }

  function extractDocumentId(url) {
    const m = url.match(/\/document\/d\/([a-zA-Z0-9_-]+)/);
    return m ? m[1] : null;
  }

  // ---------- Botão flutuante de ativação ----------

  function injectActivateButton() {
    if (document.getElementById("ptbr-docs-activate")) return;
    const btn = document.createElement("button");
    btn.id = "ptbr-docs-activate";
    btn.type = "button";
    btn.textContent = "✓ Ativar Corretor PT-BR neste documento";
    btn.addEventListener("click", onActivateClick);
    document.documentElement.appendChild(btn);
  }

  async function onActivateClick() {
    const btn = document.getElementById("ptbr-docs-activate");
    btn.disabled = true;
    btn.textContent = "Conectando à sua conta Google…";

    const auth = await chrome.runtime.sendMessage({ type: "DOCS_GET_TOKEN", interactive: true });
    if (!auth?.ok) {
      btn.disabled = false;
      btn.textContent = "Falha ao autorizar — clique para tentar de novo";
      console.warn("[Corretor PT-BR] Falha na autorização:", auth?.error);
      return;
    }

    btn.remove();
    renderPanel();
    runCheck();
  }

  // ---------- Painel lateral ----------

  function renderPanel() {
    if (document.getElementById("ptbr-docs-panel")) return;
    const panel = document.createElement("div");
    panel.id = "ptbr-docs-panel";
    panel.innerHTML = `
      <div class="ptbr-docs-header">
        <span>Corretor PT-BR — este documento</span>
        <button id="ptbr-docs-recheck" title="Verificar novamente">↻</button>
      </div>
      <div id="ptbr-docs-status" class="ptbr-docs-status">Verificando…</div>
      <div id="ptbr-docs-list" class="ptbr-docs-list"></div>
    `;
    document.documentElement.appendChild(panel);
    document.getElementById("ptbr-docs-recheck").addEventListener("click", runCheck);
  }

  async function runCheck() {
    if (STATE.checking) return;
    STATE.checking = true;
    const statusEl = document.getElementById("ptbr-docs-status");
    const listEl = document.getElementById("ptbr-docs-list");
    if (statusEl) statusEl.textContent = "Verificando o documento…";
    if (listEl) listEl.innerHTML = "";

    const resp = await chrome.runtime.sendMessage({
      type: "DOCS_CHECK_DOCUMENT",
      documentId: STATE.documentId
    });

    STATE.checking = false;

    if (!resp?.ok) {
      if (statusEl) statusEl.textContent = `Erro: ${resp?.error || "falha desconhecida"}`;
      return;
    }

    STATE.matches = resp.result.matches || [];
    renderList();
  }

  function renderList() {
    const statusEl = document.getElementById("ptbr-docs-status");
    const listEl = document.getElementById("ptbr-docs-list");
    if (!listEl) return;
    listEl.innerHTML = "";

    if (STATE.matches.length === 0) {
      if (statusEl) statusEl.textContent = "Nenhum problema encontrado. 🎉";
      return;
    }
    if (statusEl) statusEl.textContent = `${STATE.matches.length} sugestão${STATE.matches.length > 1 ? "ões" : ""} encontrada${STATE.matches.length > 1 ? "s" : ""}.`;

    STATE.matches.forEach((match) => {
      listEl.appendChild(buildItem(match));
    });
  }

  function buildItem(match) {
    const isSpelling = (match.rule?.issueType || "") === "misspelling";
    const item = document.createElement("div");
    item.className = `ptbr-docs-item ${isSpelling ? "ptbr-docs-item-spell" : "ptbr-docs-item-style"}`;

    const msg = document.createElement("div");
    msg.className = "ptbr-docs-item-msg";
    msg.textContent = match.message;
    item.appendChild(msg);

    const ctx = match.context;
    if (ctx) {
      const before = ctx.text.slice(0, ctx.offset);
      const bad = ctx.text.slice(ctx.offset, ctx.offset + ctx.length);
      const after = ctx.text.slice(ctx.offset + ctx.length);
      const ctxEl = document.createElement("div");
      ctxEl.className = "ptbr-docs-item-context";
      ctxEl.innerHTML = `${escapeHtml(before)}<mark>${escapeHtml(bad)}</mark>${escapeHtml(after)}`;
      item.appendChild(ctxEl);
    }

    if (match.replacements?.length) {
      const chips = document.createElement("div");
      chips.className = "ptbr-docs-chips";
      match.replacements.slice(0, 5).forEach((rep) => {
        const chip = document.createElement("button");
        chip.className = "ptbr-docs-chip";
        chip.textContent = rep.value;
        chip.addEventListener("click", () => applyFix(match, rep.value, item));
        chips.appendChild(chip);
      });
      item.appendChild(chips);
    }

    const ignoreBtn = document.createElement("button");
    ignoreBtn.className = "ptbr-docs-ignore";
    ignoreBtn.textContent = "Ignorar";
    ignoreBtn.addEventListener("click", () => {
      STATE.matches = STATE.matches.filter((m) => m !== match);
      renderList();
    });
    item.appendChild(ignoreBtn);

    return item;
  }

  async function applyFix(match, replacement, itemEl) {
    itemEl.style.opacity = "0.5";
    itemEl.style.pointerEvents = "none";

    const resp = await chrome.runtime.sendMessage({
      type: "DOCS_APPLY_EDIT",
      documentId: STATE.documentId,
      startIndex: match.docStartIndex,
      endIndex: match.docEndIndex,
      replacement
    });

    if (!resp?.ok) {
      console.warn("[Corretor PT-BR] Falha ao aplicar correção:", resp?.error);
      itemEl.style.opacity = "1";
      itemEl.style.pointerEvents = "auto";
      const statusEl = document.getElementById("ptbr-docs-status");
      if (statusEl) statusEl.textContent = `Erro ao aplicar: ${resp?.error || "falha desconhecida"}`;
      return;
    }

    // Como o documento mudou, os índices das outras sugestões podem ter
    // deslocado — a forma mais segura é buscar tudo de novo.
    runCheck();
  }

  function escapeHtml(s) {
    return s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }
})();
