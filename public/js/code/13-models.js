"use strict";
/* ---------- Danh sách model ---------- */


/* ---------- Model picker (tìm kiếm / gần đây / yêu thích) ---------- */
function updateModelPickerLabel() {
  if (!modelPickerLabel || !modelSelect) return;
  modelPickerLabel.textContent = modelSelect.value === "auto" ? "Tự động (Auto)" : (modelSelect.value || "Chưa có model khả dụng");
}
function persistModelLists() {
  try {
    localStorage.setItem("coding_recent_models", JSON.stringify(recentModels.slice(0, 8)));
    localStorage.setItem("coding_fav_models", JSON.stringify(favModels));
  } catch (e) {}
}
function pickModel(id) {
  if (!id) return;
  modelSelect.value = id;
  modelSelect.dispatchEvent(new Event("change", { bubbles: true }));
  recentModels = [id, ...recentModels.filter((m) => m !== id)].slice(0, 8);
  persistModelLists();
  updateModelPickerLabel();
  renderModelPickerList(modelSearch ? modelSearch.value.trim().toLowerCase() : "");
}
function renderModelPickerList(filter) {
  if (!modelPickerList) return;
  const ids = [...modelSelect.options].map((o) => o.value).filter(Boolean);
  const q = String(filter || "").trim().toLowerCase();
  const match = (id) => !q || id.toLowerCase().includes(q);
  modelPickerList.innerHTML = "";
  const addSection = (title, list) => {
    const shown = list.filter(match);
    if (!shown.length) return;
    const h = document.createElement("div");
    h.className = "mp-section";
    h.textContent = title;
    modelPickerList.appendChild(h);
    for (const id of shown) {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "mp-item";
      const check = document.createElement("span");
      check.className = "mp-check";
      check.textContent = modelSelect.value === id ? "✓" : "";
      const name = document.createElement("span");
      name.className = "mp-name";
      name.textContent = id === "auto" ? "Tự động (Auto)" : id;
      const fav = document.createElement("button");
      fav.type = "button";
      fav.className = "mp-fav" + (favModels.includes(id) ? " on" : "");
      fav.textContent = favModels.includes(id) ? "★" : "☆";
      fav.title = "Yêu thích";
      fav.addEventListener("click", (ev) => {
        ev.stopPropagation();
        favModels = favModels.includes(id) ? favModels.filter((m) => m !== id) : [...favModels, id];
        persistModelLists();
        renderModelPickerList(modelSearch.value.trim().toLowerCase());
      });
      row.append(check, name, fav);
      row.addEventListener("click", () => pickModel(id));
      modelPickerList.appendChild(row);
    }
  };
  addSection("Gần đây", recentModels.filter((id) => ids.includes(id)));
  addSection("Yêu thích", favModels.filter((id) => ids.includes(id)));
  addSection(q ? "Kết quả tìm kiếm" : "Tất cả model", ids);
  if (![...modelPickerList.children].length) {
    const empty = document.createElement("div");
    empty.className = "mp-empty";
    empty.textContent = ids.length ? "Không tìm thấy model phù hợp" : "Chưa có model khả dụng";
    modelPickerList.appendChild(empty);
  }
}
function openModelPicker() {
  if (!modelPickerPanel) { if (modelSelect) modelSelect.focus(); return; }
  renderModelPickerList(modelSearch.value.trim().toLowerCase());
  modelPickerPanel.style.display = "";
  if (modelSearch) modelSearch.focus();
}
function closeModelPicker() {
  if (modelPickerPanel) modelPickerPanel.style.display = "none";
}
if (modelPickerBtn) {
  modelPickerBtn.addEventListener("click", () => {
    if (modelPickerPanel.style.display === "none") openModelPicker();
    else closeModelPicker();
  });
}
if (modelSearch) modelSearch.addEventListener("input", () => renderModelPickerList(modelSearch.value.trim().toLowerCase()));
document.addEventListener("click", (ev) => {
  if (modelPickerPanel && modelPickerPanel.style.display !== "none" && !modelPickerWrap.contains(ev.target)) closeModelPicker();
});
modelSelect.addEventListener("change", updateModelPickerLabel);

async function loadModels() {
  try {
    const res = await fetch("/api/coding/models", {
      headers: { Authorization: "Bearer " + token },
    });
    if (res.status === 401) { expireAuth(); return; }
    if (!res.ok) throw new Error("models failed");
    const data = await res.json().catch(() => ({}));
    const list = Array.isArray(data.data) ? data.data : (Array.isArray(data) ? data : []);
    const ids = list.map((m) => (typeof m === "string" ? m : (m && m.id) || "")).filter(Boolean);
    modelSelect.innerHTML = "";
    if (!ids.length) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "Chưa có model khả dụng";
      modelSelect.appendChild(opt);
      return;
    }
    const autoOpt = document.createElement("option");
    autoOpt.value = "auto";
    autoOpt.textContent = "Tự động (Auto)";
    modelSelect.appendChild(autoOpt);
    ids.forEach((id) => {
      if (id === "auto") return;
      const opt = document.createElement("option");
      opt.value = id;
      opt.textContent = id;
      modelSelect.appendChild(opt);
    });
    modelSelect.value = savedModel === "auto" ? "auto"
      : (savedModel && ids.includes(savedModel) ? savedModel : "auto");
    codeSaveSettings();
    updateModelPickerLabel();
  } catch (e) {
    modelSelect.innerHTML = "";
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "Không tải được danh sách model";
    modelSelect.appendChild(opt);
    setCodeStatus("Không tải được danh sách model. Vui lòng tải lại trang.");
  }
}
