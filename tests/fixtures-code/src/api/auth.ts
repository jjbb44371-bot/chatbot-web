// Fixture: API xác thực. Từ khoá phân biệt duy nhất: velvet-compass-7734

export interface Session {
  token: string;
  userId: number;
  expiresAt: string;
}

export async function login(baseUrl: string, username: string, password: string): Promise<Session> {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) throw new Error("Đăng nhập thất bại");
  return (await res.json()) as Session;
}

export function isSessionExpired(session: Session, now = new Date()): boolean {
  return new Date(session.expiresAt).getTime() <= now.getTime();
}
