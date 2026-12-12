// app.js — tải /api/catalog, vẽ bảng file và nối xem trước khi bấm dòng.
// Thuần browser script (không import/export) để chạy trực tiếp từ máy chủ tĩnh.
(function () {
  "use strict";

  var bodyEl = document.getElementById("file-body");
  var countEl = document.getElementById("file-count");
  var statusEl = document.getElementById("status");
  var frameEl = document.getElementById("preview-frame");
  var nameEl = document.getElementById("preview-name");
  var metaEl = document.getElementById("preview-meta");

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(2) + " MB";
  }

  function selectFile(file, rowEl) {
    var rows = bodyEl.querySelectorAll("tr");
    for (var i = 0; i < rows.length; i++) rows[i].classList.remove("selected");
    if (rowEl) rowEl.classList.add("selected");
    nameEl.textContent = file.path;
    metaEl.textContent =
      "Tiêu đề: " + file.title + "\n" +
      "Kích thước: " + formatBytes(file.size) + "\n" +
      "Loại: " + file.type + "\n" +
      "Xem trực tiếp: " + (file.previewable ? "được (nạp vào khung bên dưới)" : "không — chỉ hiện siêu dữ liệu");
    frameEl.removeAttribute("src");
    if (file.previewable && file.type.indexOf("text/html") === 0) {
      frameEl.src = file.path;
    } else if (file.previewable && file.type.indexOf("image/") === 0) {
      frameEl.src = file.path;
    }
  }

  function render(catalog) {
    countEl.textContent = catalog.total + " file";
    bodyEl.innerHTML = "";
    catalog.files.forEach(function (file) {
      var tr = document.createElement("tr");
      tr.innerHTML =
        "<td>" + escapeHtml(file.title) + "</td>" +
        "<td><code>" + escapeHtml(file.path) + "</code></td>" +
        "<td>" + formatBytes(file.size) + "</td>" +
        "<td>" + escapeHtml(file.type.split(";")[0]) + "</td>";
      tr.addEventListener("click", function () { selectFile(file, tr); });
      bodyEl.appendChild(tr);
    });
    if (!catalog.files.length) {
      statusEl.textContent = "Thư mục public/ đang trống.";
    }
  }

  fetch("/api/catalog")
    .then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    })
    .then(render)
    .catch(function (err) {
      countEl.textContent = "lỗi tải";
      statusEl.textContent = "Không tải được /api/catalog: " + err.message;
    });
})();
