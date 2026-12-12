// Fixture: file ở đáy cây lồng sâu a/b/c. Từ khoá phân biệt duy nhất: hidden-orchard-2046

export const DEEP_TOKEN = "hidden-orchard-2046";

export function deepMessage() {
  return `Bạn đang đọc file sâu nhất của fixture (${DEEP_TOKEN}).`;
}

export function depthOf(pathname) {
  return String(pathname).split("/").filter(Boolean).length;
}
