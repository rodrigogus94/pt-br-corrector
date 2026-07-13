const textarea = document.getElementById("scratchpad");
const copyBtn = document.getElementById("copyBtn");
const clearBtn = document.getElementById("clearBtn");
const statusEl = document.getElementById("copyStatus");

textarea.focus();

copyBtn.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(textarea.value);
    showStatus("Copiado! Agora é só colar no documento.");
  } catch (err) {
    textarea.select();
    document.execCommand("copy");
    showStatus("Copiado! Agora é só colar no documento.");
  }
});

clearBtn.addEventListener("click", () => {
  textarea.value = "";
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
  textarea.focus();
  showStatus("");
});

let statusTimer;
function showStatus(msg) {
  statusEl.textContent = msg;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => (statusEl.textContent = ""), 2500);
}
