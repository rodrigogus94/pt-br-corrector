// content.js — roda em todas as páginas
// Detecta campos de texto (input, textarea, contenteditable), verifica o
// texto no serviço de verificação configurado (via background.js) e permite corrigir
// clicando direto na palavra sublinhada (ou no ponto clicado do campo).

(() => {
  const STATE = {
    enabled: true,
    settings: null,
    activeEl: null,
    lastMatches: [],
    debounceTimer: null,
    checkToken: 0,
    ignoredKeys: new Set(),
    userDictionary: new Set(),
    aiSelection: null // { el, start, end, text }
  };

  const SUPPORTS_HIGHLIGHT_API =
    typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight !== "undefined";

  let spellHighlight = null;
  let styleHighlight = null;
  if (SUPPORTS_HIGHLIGHT_API) {
    spellHighlight = new Highlight();
    styleHighlight = new Highlight();
    CSS.highlights.set("ptbr-spell-error", spellHighlight);
    CSS.highlights.set("ptbr-style-suggestion", styleHighlight);
  }

  init();

  async function init() {
    const stored = await chrome.storage.sync.get(null);
    STATE.settings = stored;
    STATE.enabled = stored.enabled !== false;

    const localData = await chrome.storage.local.get(["userDictionary"]);
    STATE.userDictionary = new Set(localData.userDictionary || []);

    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === "sync") {
        if (changes.enabled) {
          STATE.enabled = changes.enabled.newValue !== false;
          if (!STATE.enabled) clearAll();
        }
        Object.keys(changes).forEach((k) => {
          STATE.settings[k] = changes[k].newValue;
        });
      }
      if (areaName === "local" && changes.userDictionary) {
        STATE.userDictionary = new Set(changes.userDictionary.newValue || []);
        if (STATE.activeEl) {
          STATE.lastMatches = STATE.lastMatches.filter((m) => !isInUserDictionary(m));
          renderBadge(STATE.activeEl);
          applyDomHighlights(STATE.activeEl);
          if (document.getElementById("ptbr-panel")) renderPanel(STATE.activeEl);
        }
      }
    });

    document.addEventListener("focusin", onFocusIn, true);
    document.addEventListener("input", onInput, true);
    document.addEventListener("click", onClick, true);
    document.addEventListener("selectionchange", onSelectionChange);
    document.addEventListener("scroll", () => repositionOpenFloaters(), true);
    window.addEventListener("resize", () => repositionOpenFloaters());
  }

  function isEditable(el) {
    if (!el) return false;
    if (el.isContentEditable) return true;
    const tag = el.tagName;
    if (tag === "TEXTAREA") return true;
    if (tag === "INPUT") {
      const type = (el.getAttribute("type") || "text").toLowerCase();
      return ["text", "search", "email", "url"].includes(type);
    }
    return false;
  }

  function onFocusIn(e) {
    const el = e.target;
    if (!STATE.enabled || !isEditable(el)) return;
    STATE.activeEl = el;
    scheduleCheck(el);
  }

  function onInput(e) {
    const el = e.target;
    if (!STATE.enabled || !isEditable(el)) return;
    STATE.activeEl = el;
    hideWordPopup();
    hideAiButton();
    scheduleCheck(el);
  }

  function scheduleCheck(el) {
    clearTimeout(STATE.debounceTimer);
    const delay = STATE.settings?.debounceMs ?? 900;
    STATE.debounceTimer = setTimeout(() => runCheck(el), delay);
  }

  function getText(el) {
    if (el.isContentEditable) return el.innerText;
    return el.value ?? "";
  }

  async function runCheck(el) {
    const text = getText(el);
    const minLen = STATE.settings?.minTextLength ?? 3;
    if (!text || text.trim().length < minLen) {
      clearAll();
      return;
    }

    const myToken = ++STATE.checkToken;
    const resp = await chrome.runtime.sendMessage({ type: "CHECK_TEXT", text });
    if (myToken !== STATE.checkToken) return; // resposta obsoleta
    if (!STATE.enabled || STATE.activeEl !== el) return;

    if (!resp?.ok) {
      console.warn("[Corretor PT-BR] Falha ao verificar texto:", resp?.error);
      return;
    }

    const allMatches = resp.data?.matches || [];
    STATE.lastMatches = allMatches.filter(
      (m) => !STATE.ignoredKeys.has(matchKey(m)) && !isInUserDictionary(m)
    );
    renderBadge(el);
    applyDomHighlights(el);
    if (document.getElementById("ptbr-panel")) renderPanel(el);
  }

  function matchWord(match) {
    const ctx = match.context;
    return ctx ? ctx.text.slice(ctx.offset, ctx.offset + ctx.length).trim() : "";
  }

  function isInUserDictionary(match) {
    const word = matchWord(match).toLowerCase();
    return word && STATE.userDictionary.has(word);
  }

  async function addToDictionary(word) {
    const normalized = word.trim().toLowerCase();
    if (!normalized) return;
    STATE.userDictionary.add(normalized);
    const list = Array.from(STATE.userDictionary);
    await chrome.storage.local.set({ userDictionary: list });
    STATE.lastMatches = STATE.lastMatches.filter((m) => matchWord(m).toLowerCase() !== normalized);
    if (STATE.activeEl) {
      renderBadge(STATE.activeEl);
      applyDomHighlights(STATE.activeEl);
      if (document.getElementById("ptbr-panel")) renderPanel(STATE.activeEl);
    }
  }

  function matchKey(match) {
    const ruleId = match.rule?.id || match.rule?.category?.id || "generic";
    const ctx = match.context;
    const surface = ctx
      ? ctx.text.slice(ctx.offset, ctx.offset + ctx.length)
      : String(match.offset);
    return `${ruleId}::${surface.trim().toLowerCase()}`;
  }

  function ignoreMatch(match) {
    STATE.ignoredKeys.add(matchKey(match));
    STATE.lastMatches = STATE.lastMatches.filter((m) => m !== match);
    if (STATE.activeEl) {
      renderBadge(STATE.activeEl);
      applyDomHighlights(STATE.activeEl);
      if (document.getElementById("ptbr-panel")) renderPanel(STATE.activeEl);
    }
  }

  // ---------- Clique numa palavra sublinhada / ponto do campo ----------

  function onClick(e) {
    const el = e.target.closest ? e.target : null;
    const isBadgeOrPopup =
      e.target.closest("#ptbr-badge, #ptbr-panel, #ptbr-word-popup, #ptbr-ai-button");
    if (isBadgeOrPopup) return; // deixa os handlers próprios cuidarem

    if (!STATE.enabled || !STATE.activeEl || !STATE.lastMatches.length) {
      hideWordPopup();
      return;
    }
    if (STATE.activeEl !== e.target && !STATE.activeEl.contains?.(e.target)) {
      hideWordPopup();
      return;
    }

    const offset = getClickedOffset(STATE.activeEl, e);
    if (offset == null) return;

    const match = STATE.lastMatches.find(
      (m) => offset >= m.offset && offset <= m.offset + m.length
    );

    if (!match) {
      hideWordPopup();
      return;
    }

    const anchorRect = getOffsetRect(STATE.activeEl, match.offset, match.offset + match.length, e);
    showWordPopup(STATE.activeEl, match, anchorRect);
  }

  function getClickedOffset(el, e) {
    if (el.isContentEditable) {
      let range;
      if (document.caretRangeFromPoint) {
        range = document.caretRangeFromPoint(e.clientX, e.clientY);
      } else if (document.caretPositionFromPoint) {
        const pos = document.caretPositionFromPoint(e.clientX, e.clientY);
        if (pos) {
          range = document.createRange();
          range.setStart(pos.offsetNode, pos.offset);
        }
      }
      if (!range || !el.contains(range.startContainer)) return null;
      return rangeToPlainTextOffset(el, range.startContainer, range.startOffset);
    }
    // input / textarea: o navegador já posiciona o cursor no clique
    return typeof el.selectionStart === "number" ? el.selectionStart : null;
  }

  function rangeToPlainTextOffset(root, node, nodeOffset) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    let pos = 0;
    let current;
    while ((current = walker.nextNode())) {
      if (current === node) return pos + nodeOffset;
      pos += current.textContent.length;
    }
    return pos;
  }

  // Retorna o retângulo (em coordenadas do viewport) do trecho com erro,
  // para servir de âncora ao balão de sugestão.
  function getOffsetRect(el, start, end, clickEvent) {
    if (el.isContentEditable) {
      const range = plainTextOffsetToRange(el, start, end);
      if (range) {
        const rect = range.getBoundingClientRect();
        if (rect && (rect.width || rect.height)) return rect;
      }
      return { top: clickEvent.clientY, bottom: clickEvent.clientY, left: clickEvent.clientX, right: clickEvent.clientX, width: 0, height: 0 };
    }
    // input / textarea: usa técnica de "div espelho" para achar a posição do caractere
    const coords = getCaretCoordinatesInField(el, start);
    const fieldRect = el.getBoundingClientRect();
    const top = fieldRect.top - el.scrollTop + coords.top;
    const left = fieldRect.left - el.scrollLeft + coords.left;
    return { top, bottom: top + coords.height, left, right: left + 2, width: 2, height: coords.height };
  }

  // ---------- Melhorar texto selecionado com IA ----------

  let selectionDebounce = null;

  function onSelectionChange() {
    clearTimeout(selectionDebounce);
    selectionDebounce = setTimeout(computeAiSelection, 150);
  }

  function computeAiSelection() {
    if (!STATE.enabled) return hideAiButton();
    const el = STATE.activeEl;
    if (!el || document.activeElement !== el) return hideAiButton();

    if (el.isContentEditable) {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return hideAiButton();
      const range = sel.getRangeAt(0);
      if (!el.contains(range.commonAncestorContainer)) return hideAiButton();
      const text = range.toString();
      if (text.trim().length < 8) return hideAiButton();
      const start = rangeToPlainTextOffset(el, range.startContainer, range.startOffset);
      const end = rangeToPlainTextOffset(el, range.endContainer, range.endOffset);
      const rect = range.getBoundingClientRect();
      showAiButton(el, start, end, text, rect);
    } else {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      if (start == null || end == null || end - start < 8) return hideAiButton();
      const text = el.value.slice(start, end);
      const coords = getCaretCoordinatesInField(el, end);
      const fieldRect = el.getBoundingClientRect();
      const rect = {
        top: fieldRect.top - el.scrollTop + coords.top,
        bottom: fieldRect.top - el.scrollTop + coords.top + coords.height,
        left: fieldRect.left - el.scrollLeft + coords.left,
        right: fieldRect.left - el.scrollLeft + coords.left + 2
      };
      showAiButton(el, start, end, text, rect);
    }
  }

  function getAiButton() {
    let btn = document.getElementById("ptbr-ai-button");
    if (!btn) {
      btn = document.createElement("button");
      btn.id = "ptbr-ai-button";
      btn.type = "button";
      document.documentElement.appendChild(btn);
    }
    return btn;
  }

  function showAiButton(el, start, end, text, anchorRect) {
    STATE.aiSelection = { el, start, end, text };
    const btn = getAiButton();
    btn.textContent = "✨ Melhorar com IA";
    btn.disabled = false;
    btn.classList.remove("ptbr-ai-error");
    btn.onclick = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      runAiImprove();
    };
    btn.__anchorRect = anchorRect;
    positionFloating(btn, anchorRect, { preferBelow: false, minWidth: 160, gap: 8 });
    btn.classList.add("ptbr-visible");
  }

  function hideAiButton() {
    const btn = document.getElementById("ptbr-ai-button");
    if (btn) btn.classList.remove("ptbr-visible");
    STATE.aiSelection = null;
  }

  async function runAiImprove() {
    const sel = STATE.aiSelection;
    if (!sel) return;
    const btn = getAiButton();
    btn.disabled = true;
    btn.textContent = "Melhorando…";
    btn.classList.remove("ptbr-ai-error");

    const resp = await chrome.runtime.sendMessage({ type: "AI_IMPROVE", text: sel.text });

    if (!resp?.ok) {
      btn.disabled = false;
      btn.textContent = resp?.error || "Não foi possível melhorar o texto.";
      btn.classList.add("ptbr-ai-error");
      return;
    }

    const improved = resp.text;
    if (sel.el.isContentEditable) {
      replaceInContentEditable(sel.el, sel.start, sel.end - sel.start, improved);
    } else {
      replaceInFormField(sel.el, sel.start, sel.end - sel.start, improved);
    }
    hideAiButton();
    scheduleCheck(sel.el);
  }

  // ---------- Selo (badge) flutuante ----------

  function getBadge() {
    let badge = document.getElementById("ptbr-badge");
    if (!badge) {
      badge = document.createElement("div");
      badge.id = "ptbr-badge";
      badge.addEventListener("click", (ev) => {
        ev.stopPropagation();
        togglePanel();
      });
      document.documentElement.appendChild(badge);
    }
    return badge;
  }

  function renderBadge(el) {
    const badge = getBadge();
    const n = STATE.lastMatches.length;
    if (n === 0) {
      badge.classList.add("ptbr-hidden");
      const panel = document.getElementById("ptbr-panel");
      if (panel) panel.remove();
      return;
    }
    badge.classList.remove("ptbr-hidden");
    badge.textContent = n;
    badge.title = `${n} sugestão${n > 1 ? "ões" : ""} de escrita`;
    positionBadge();
  }

  function positionBadge() {
    const el = STATE.activeEl;
    const badge = document.getElementById("ptbr-badge");
    if (!el || !badge || badge.classList.contains("ptbr-hidden")) return;
    const r = el.getBoundingClientRect();
    const badgeSize = badge.offsetWidth || 20;
    const vw = document.documentElement.clientWidth;

    // Fica encostado na quina externa superior-direita do campo, fora da
    // área de digitação (nunca sobrepondo o texto digitado).
    let left = r.right + window.scrollX + 4;
    let top = r.top + window.scrollY - badgeSize / 2;

    // Se não houver espaço à direita (campo colado na borda da tela),
    // encosta o selo por fora, acima do campo, em vez de invadir o texto.
    if (left + badgeSize > window.scrollX + vw - 4) {
      left = r.right + window.scrollX - badgeSize;
      top = r.top + window.scrollY - badgeSize - 4;
    }

    badge.style.top = `${Math.max(top, window.scrollY + 2)}px`;
    badge.style.left = `${left}px`;
    const panel = document.getElementById("ptbr-panel");
    if (panel) positionFloating(panel, r, { preferBelow: true, minWidth: 320 });
  }

  function repositionOpenFloaters() {
    positionBadge();
    const wordPopup = document.getElementById("ptbr-word-popup");
    if (wordPopup && wordPopup.__anchorRect) {
      positionFloating(wordPopup, wordPopup.__anchorRect, { preferBelow: true, minWidth: 280 });
    }
    const aiBtn = document.getElementById("ptbr-ai-button");
    if (aiBtn && aiBtn.classList.contains("ptbr-visible") && aiBtn.__anchorRect) {
      positionFloating(aiBtn, aiBtn.__anchorRect, { preferBelow: false, minWidth: 160, gap: 8 });
    }
  }

  // ---------- Painel de sugestões (lista completa) ----------

  function togglePanel() {
    const existing = document.getElementById("ptbr-panel");
    if (existing) {
      existing.remove();
      return;
    }
    hideWordPopup();
    if (STATE.activeEl) renderPanel(STATE.activeEl);
  }

  function renderPanel(el) {
    let panel = document.getElementById("ptbr-panel");
    if (!panel) {
      panel = document.createElement("div");
      panel.id = "ptbr-panel";
      document.documentElement.appendChild(panel);
    }
    panel.innerHTML = "";

    const header = document.createElement("div");
    header.className = "ptbr-panel-header";
    header.innerHTML = `<span>Sugestões de escrita (PT-BR)</span>`;
    const closeBtn = document.createElement("button");
    closeBtn.className = "ptbr-close-btn";
    closeBtn.textContent = "✕";
    closeBtn.addEventListener("click", () => panel.remove());
    header.appendChild(closeBtn);
    panel.appendChild(header);

    const list = document.createElement("div");
    list.className = "ptbr-list";

    if (STATE.lastMatches.length === 0) {
      const empty = document.createElement("div");
      empty.className = "ptbr-empty";
      empty.textContent = "Nenhum problema encontrado. 🎉";
      list.appendChild(empty);
    }

    STATE.lastMatches.forEach((match) => {
      list.appendChild(buildMatchItem(el, match, () => panel.remove()));
    });

    panel.appendChild(list);
    const r = el.getBoundingClientRect();
    positionFloating(panel, r, { preferBelow: true, minWidth: 320 });
  }

  function buildMatchItem(el, match, onApplied) {
    const item = document.createElement("div");
    const isSpelling = (match.rule?.issueType || "") === "misspelling";
    item.className = `ptbr-item ${isSpelling ? "ptbr-item-spell" : "ptbr-item-style"}`;

    const msg = document.createElement("div");
    msg.className = "ptbr-item-msg";
    msg.textContent = match.message;
    item.appendChild(msg);

    const ctx = match.context;
    if (ctx) {
      const before = ctx.text.slice(0, ctx.offset);
      const bad = ctx.text.slice(ctx.offset, ctx.offset + ctx.length);
      const after = ctx.text.slice(ctx.offset + ctx.length);
      const ctxEl = document.createElement("div");
      ctxEl.className = "ptbr-item-context";
      ctxEl.innerHTML = `${escapeHtml(before)}<mark>${escapeHtml(bad)}</mark>${escapeHtml(after)}`;
      item.appendChild(ctxEl);
    }

    const actionsRow = document.createElement("div");
    actionsRow.className = "ptbr-actions-row";

    if (match.replacements?.length) {
      const chips = document.createElement("div");
      chips.className = "ptbr-chips";
      match.replacements.slice(0, 5).forEach((rep) => {
        const chip = document.createElement("button");
        chip.className = "ptbr-chip";
        chip.textContent = rep.value;
        chip.addEventListener("click", (ev) => {
          ev.stopPropagation();
          applyReplacement(el, match, rep.value);
          if (onApplied) onApplied();
        });
        chips.appendChild(chip);
      });
      actionsRow.appendChild(chips);
    }

    const ignoreBtn = document.createElement("button");
    ignoreBtn.className = "ptbr-ignore-btn";
    ignoreBtn.textContent = "Ignorar";
    ignoreBtn.title = "Ignorar este tipo de sugestão nesta página";
    ignoreBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      ignoreMatch(match);
      if (onApplied) onApplied();
    });
    actionsRow.appendChild(ignoreBtn);

    if (isSpelling && matchWord(match)) {
      const dictBtn = document.createElement("button");
      dictBtn.className = "ptbr-ignore-btn";
      dictBtn.textContent = "+ Dicionário";
      dictBtn.title = "Adicionar esta palavra ao seu dicionário pessoal";
      dictBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        addToDictionary(matchWord(match));
        if (onApplied) onApplied();
      });
      actionsRow.appendChild(dictBtn);
    }

    item.appendChild(actionsRow);

    return item;
  }

  // ---------- Balão de sugestão ao clicar na palavra ----------

  function showWordPopup(el, match, anchorRect) {
    hidePanel();
    let popup = document.getElementById("ptbr-word-popup");
    if (!popup) {
      popup = document.createElement("div");
      popup.id = "ptbr-word-popup";
      document.documentElement.appendChild(popup);
    }
    popup.innerHTML = "";
    popup.appendChild(buildMatchItem(el, match, () => hideWordPopup()));
    popup.__anchorRect = anchorRect;
    positionFloating(popup, anchorRect, { preferBelow: true, minWidth: 260, gap: 8 });

    // fecha ao clicar fora
    setTimeout(() => {
      document.addEventListener("click", outsideClickCloser, true);
    }, 0);
  }

  function outsideClickCloser(e) {
    const popup = document.getElementById("ptbr-word-popup");
    if (!popup) return;
    if (!popup.contains(e.target)) hideWordPopup();
  }

  function hideWordPopup() {
    const popup = document.getElementById("ptbr-word-popup");
    if (popup) popup.remove();
    document.removeEventListener("click", outsideClickCloser, true);
  }

  function hidePanel() {
    const panel = document.getElementById("ptbr-panel");
    if (panel) panel.remove();
  }

  // ---------- Posicionamento inteligente (evita sair da tela) ----------

  function positionFloating(floatEl, anchorRect, opts = {}) {
    const gap = opts.gap ?? 6;
    const margin = 8;
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;

    // mede a caixa (precisa estar renderizada; usamos visibility hidden 1º frame se necessário)
    const wasHidden = floatEl.style.visibility === "hidden";
    floatEl.style.visibility = "hidden";
    floatEl.style.top = "0px";
    floatEl.style.left = "0px";
    const w = floatEl.offsetWidth || opts.minWidth || 280;
    const h = floatEl.offsetHeight || 120;

    const spaceBelow = vh - anchorRect.bottom;
    const spaceAbove = anchorRect.top;

    let top;
    if (spaceBelow >= h + gap || spaceBelow >= spaceAbove) {
      // cabe embaixo (ou tem mais espaço embaixo do que em cima)
      top = anchorRect.bottom + gap;
      if (top + h > vh - margin) top = Math.max(margin, vh - margin - h);
    } else {
      // não cabe embaixo: abre para cima, "flip"
      top = anchorRect.top - gap - h;
      if (top < margin) top = margin;
    }

    let left = anchorRect.left;
    if (left + w > vw - margin) left = vw - margin - w;
    if (left < margin) left = margin;

    floatEl.style.top = `${top + window.scrollY}px`;
    floatEl.style.left = `${left + window.scrollX}px`;
    if (!wasHidden) floatEl.style.visibility = "visible";
  }

  function escapeHtml(s) {
    return s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  // ---------- Aplicar correção ----------

  function applyReplacement(el, match, replacement) {
    const offset = match.offset;
    const length = match.length;

    if (el.isContentEditable) {
      replaceInContentEditable(el, offset, length, replacement);
    } else {
      replaceInFormField(el, offset, length, replacement);
    }
    scheduleCheck(el);
  }

  function replaceInFormField(el, offset, length, replacement) {
    const current = el.value ?? "";
    const newValue =
      current.slice(0, offset) + replacement + current.slice(offset + length);
    setNativeValue(el, newValue);
    const caret = offset + replacement.length;
    try {
      el.setSelectionRange(caret, caret);
    } catch (_) {
      /* alguns tipos de input não suportam seleção */
    }
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.focus();
  }

  function setNativeValue(element, value) {
    const proto = Object.getPrototypeOf(element);
    const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
    if (descriptor && descriptor.set) {
      descriptor.set.call(element, value);
    } else {
      element.value = value;
    }
  }

  function replaceInContentEditable(el, offset, length, replacement) {
    const range = plainTextOffsetToRange(el, offset, offset + length);
    if (!range) return;
    range.deleteContents();
    range.insertNode(document.createTextNode(replacement));
    el.normalize();
    const sel = window.getSelection();
    sel.removeAllRanges();
    const after = document.createRange();
    after.setStart(range.endContainer, range.endOffset);
    after.collapse(true);
    sel.addRange(after);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }

  // Converte um offset de texto plano (como o serviço de verificação calcula, baseado
  // em el.innerText) para um Range real dentro dos nós de texto do DOM.
  function plainTextOffsetToRange(root, start, end) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    let pos = 0;
    let startNode, startOffset, endNode, endOffset;
    let node;
    while ((node = walker.nextNode())) {
      const len = node.textContent.length;
      if (startNode === undefined && pos + len >= start) {
        startNode = node;
        startOffset = start - pos;
      }
      if (pos + len >= end) {
        endNode = node;
        endOffset = end - pos;
        break;
      }
      pos += len;
    }
    if (!startNode || !endNode) return null;
    const range = document.createRange();
    range.setStart(startNode, Math.max(0, startOffset));
    range.setEnd(endNode, Math.max(0, endOffset));
    return range;
  }

  // ---------- Sublinhado via CSS Custom Highlight API (contenteditable) ----------

  function applyDomHighlights(el) {
    if (!SUPPORTS_HIGHLIGHT_API || !el.isContentEditable) return;
    spellHighlight.clear();
    styleHighlight.clear();
    STATE.lastMatches.forEach((match) => {
      const range = plainTextOffsetToRange(el, match.offset, match.offset + match.length);
      if (!range) return;
      const isSpelling = (match.rule?.issueType || "") === "misspelling";
      (isSpelling ? spellHighlight : styleHighlight).add(range);
    });
  }

  // ---------- Coordenadas do caractere em <textarea>/<input> ("div espelho") ----------

  const MIRROR_PROPS = [
    "boxSizing", "width", "height", "overflowX", "overflowY",
    "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth",
    "borderStyle", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
    "fontStyle", "fontVariant", "fontWeight", "fontStretch", "fontSize", "fontSizeAdjust",
    "lineHeight", "fontFamily", "textAlign", "textTransform", "textIndent",
    "textDecoration", "letterSpacing", "wordSpacing", "tabSize", "whiteSpace",
    "wordWrap", "wordBreak"
  ];

  let mirrorDiv = null;

  function getCaretCoordinatesInField(el, position) {
    if (!mirrorDiv) {
      mirrorDiv = document.createElement("div");
      mirrorDiv.id = "ptbr-mirror-div";
      document.body.appendChild(mirrorDiv);
    }
    const style = mirrorDiv.style;
    const computed = window.getComputedStyle(el);

    style.position = "absolute";
    style.visibility = "hidden";
    style.whiteSpace = "pre-wrap";
    if (el.tagName === "INPUT") style.whiteSpace = "pre";
    style.wordWrap = "break-word";

    MIRROR_PROPS.forEach((prop) => {
      style[prop] = computed[prop];
    });

    style.width = `${el.clientWidth}px`;
    style.height = "auto";

    const value = el.value ?? "";
    mirrorDiv.textContent = value.substring(0, position);

    const span = document.createElement("span");
    span.textContent = value.substring(position) || ".";
    mirrorDiv.appendChild(span);

    const coords = {
      top: span.offsetTop,
      left: span.offsetLeft,
      height: parseInt(computed.lineHeight, 10) || span.offsetHeight || 16
    };

    mirrorDiv.innerHTML = "";
    return coords;
  }

  function clearAll() {
    STATE.lastMatches = [];
    const badge = document.getElementById("ptbr-badge");
    if (badge) badge.classList.add("ptbr-hidden");
    hidePanel();
    hideWordPopup();
    hideAiButton();
    if (SUPPORTS_HIGHLIGHT_API) {
      spellHighlight.clear();
      styleHighlight.clear();
    }
  }
})();
