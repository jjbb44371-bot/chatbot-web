// Ví dụ trang tĩnh: lưu việc vào bộ nhớ trang (không gửi đi đâu cả).
// Mở lại trang sẽ rỗng — cố ý vậy để ví dụ giữ đúng mức nhỏ nhất.
const form = document.querySelector("#form");
const input = document.querySelector("#text");
const list = document.querySelector("#list");
const empty = document.querySelector("#empty");

function render(items) {
  list.replaceChildren();
  empty.hidden = items.length > 0;
  for (const item of items) {
    const li = document.createElement("li");
    const span = document.createElement("span");
    span.textContent = item;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "Xóa";
    btn.addEventListener("click", () => {
      items.splice(items.indexOf(item), 1);
      render(items);
    });
    li.append(span, btn);
    list.append(li);
  }
}

const items = [];
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const value = input.value.trim();
  if (!value) return;
  items.push(value);
  input.value = "";
  input.focus();
  render(items);
});
