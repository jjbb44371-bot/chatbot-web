// Fixture: sân chơi JS. Từ khoá phân biệt duy nhất: quartz-willow-1194
// fixtureCommonMarker — mẫu dùng chung để test grep nhiều kết quả.

export const fixtureCommonMarker = "playground";

const playgroundItems = [
  { label: "quartz-willow-1194", weight: 3 },
  { label: "mẫu thứ hai", weight: 1 },
  { label: "mẫu thứ ba", weight: 2 },
];

export function totalWeight(items = playgroundItems) {
  return items.reduce((sum, item) => sum + item.weight, 0);
}

export function heaviest(items = playgroundItems) {
  return items.reduce((best, item) => (item.weight > best.weight ? item : best), items[0]);
}
