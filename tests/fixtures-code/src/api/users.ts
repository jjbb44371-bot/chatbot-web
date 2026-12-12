// Fixture: API người dùng. Từ khoá phân biệt duy nhất: otter-quantum-4815
// fixtureCommonMarker — mẫu dùng chung để test grep nhiều kết quả.
import { formatDate } from "../lib/format.js";

export interface User {
  id: number;
  name: string;
  email: string;
  createdAt: string;
}

const fixtureCommonMarker = "users";

export async function fetchUsers(baseUrl: string): Promise<User[]> {
  const res = await fetch(`${baseUrl}/api/users`);
  if (!res.ok) throw new Error(`Tải người dùng thất bại: HTTP ${res.status}`);
  const payload = (await res.json()) as { data: User[] };
  return payload.data.map((u) => ({ ...u, createdAt: formatDate(u.createdAt) }));
}

export async function fetchUser(baseUrl: string, id: number): Promise<User> {
  const res = await fetch(`${baseUrl}/api/users/${id}`, {
    headers: { "X-Fixture-Source": fixtureCommonMarker },
  });
  if (!res.ok) throw new Error(`Không tìm thấy người dùng id=${id}`);
  return (await res.json()) as User;
}
