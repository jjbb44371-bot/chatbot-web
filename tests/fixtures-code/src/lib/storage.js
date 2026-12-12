// Fixture: tiện ích lưu trữ cục bộ. Từ khoá phân biệt duy nhất: indigo-pickle-9902

const PREFIX = "fixture:";

function memoryFallback() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

function backend() {
  try {
    const testKey = `${PREFIX}__probe`;
    globalThis.localStorage.setItem(testKey, "1");
    globalThis.localStorage.removeItem(testKey);
    return globalThis.localStorage;
  } catch {
    return memoryFallback();
  }
}

export function saveJson(key, value) {
  backend().setItem(PREFIX + key, JSON.stringify(value));
}

export function loadJson(key, fallback = null) {
  const raw = backend().getItem(PREFIX + key);
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function clearSaved(key) {
  backend().removeItem(PREFIX + key);
}
