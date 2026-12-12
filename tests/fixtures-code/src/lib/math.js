// Fixture: tiện ích toán. Từ khoá phân biệt duy nhất: cobalt-anvil-5566

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function sum(values) {
  return values.reduce((total, n) => total + Number(n || 0), 0);
}

export function average(values) {
  if (!values.length) return 0;
  return sum(values) / values.length;
}

export function percent(part, total) {
  if (!total) return 0;
  return Math.round((part / total) * 1000) / 10;
}
