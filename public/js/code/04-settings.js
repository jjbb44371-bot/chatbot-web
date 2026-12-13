"use strict";
/* ---------- Cài đặt workspace/profile/mode/model ---------- */

const DEFAULT_WORKSPACE = "workspace/sample-app";
const VALID_PROFILES = ["build", "plan", "explore"];
const VALID_MODES = ["ask", "auto", "accept"];

function codeLoadSettings() {
  let settings = {};
  try {
    const raw = localStorage.getItem("coding_settings");
    if (raw) settings = JSON.parse(raw) || {};
  } catch (e) { settings = {}; }
  if (typeof settings.workspace === "string" && settings.workspace.trim())
    workspaceInput.value = settings.workspace;
  if (VALID_PROFILES.includes(settings.profile)) profileSelect.value = settings.profile;
  if (VALID_MODES.includes(settings.mode)) modeSelect.value = settings.mode;
  savedModel = typeof settings.model === "string" ? settings.model : "";
}

function codeSaveSettings() {
  try {
    localStorage.setItem("coding_settings", JSON.stringify({
      workspace: workspaceInput.value.trim() || DEFAULT_WORKSPACE,
      profile: profileSelect.value || "build",
      mode: modeSelect.value || "ask",
      model: modelSelect.value || "",
    }));
  } catch (e) {}
}

function syncModeWarning() {
  modeWarning.style.display = modeSelect.value === "accept" ? "" : "none";
}

[workspaceInput, profileSelect, modeSelect, modelSelect].forEach((el) => {
  el.addEventListener("change", () => { codeSaveSettings(); syncModeWarning(); });
});
workspaceInput.addEventListener("input", () => codeSaveSettings());
