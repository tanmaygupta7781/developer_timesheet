/**
 * Normalize legacy `pg` SSL modes (`prefer`, `require`, `verify-ca`) to
 * `verify-full` unless `uselibpqcompat=true` is explicitly set, preserving
 * current `pg` verification behavior without emitting deprecation warnings.
 */
export function normalizePgConnectionString(
  rawUrl?: string
): string | undefined {
  if (!rawUrl) return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.searchParams.get("uselibpqcompat") === "true") {
      return rawUrl;
    }
    const mode = parsed.searchParams.get("sslmode");
    if (mode === "prefer" || mode === "require" || mode === "verify-ca") {
      parsed.searchParams.set("sslmode", "verify-full");
      return parsed.toString();
    }
    return rawUrl;
  } catch {
    return rawUrl;
  }
}
