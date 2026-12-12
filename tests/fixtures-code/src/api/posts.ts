// Fixture: API bài viết. Từ khoá phân biệt duy nhất: harbor-lantern-90210

export interface Post {
  id: number;
  authorId: number;
  title: string;
  excerpt: string;
  tags: string[];
  published: boolean;
}

export async function fetchPosts(baseUrl: string, tag?: string): Promise<Post[]> {
  const query = tag ? `?tag=${encodeURIComponent(tag)}` : "";
  const res = await fetch(`${baseUrl}/api/posts${query}`);
  if (!res.ok) throw new Error(`Tải bài viết thất bại: HTTP ${res.status}`);
  const payload = (await res.json()) as { data: Post[] };
  return payload.data.filter((p) => p.published);
}

export function postUrl(baseUrl: string, post: Post): string {
  return `${baseUrl}/posts/${post.id}-${post.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
}
