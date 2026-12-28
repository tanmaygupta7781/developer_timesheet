/**
 * Lightweight JSON fetch helper for client components calling API routes.
 */
export async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    credentials: "same-origin",
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });

  const text = await res.text();
  let data: (T & { error?: { message?: string } }) | null = null;
  if (text) {
    try {
      data = JSON.parse(text) as T & { error?: { message?: string } };
    } catch {
      if (!res.ok) {
        throw new Error(`Request failed (${res.status}).`);
      }
      throw new Error("Invalid JSON response from server.");
    }
  }

  if (!res.ok) {
    throw new Error(data?.error?.message ?? `Request failed (${res.status}).`);
  }
  return (data ?? {}) as T;
}
