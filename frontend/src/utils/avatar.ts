export type AvatarPreviewStatus = "empty" | "invalid" | "loading" | "loaded" | "error";

export function normalizeAvatarUrl(raw?: string | null): string | null {
  if (!raw) {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? trimmed : null;
  } catch {
    return null;
  }
}

export function isValidAvatarUrl(raw?: string | null): boolean {
  return normalizeAvatarUrl(raw) !== null;
}

export function getUserInitials(name?: string | null): string {
  const cleaned = (name ?? "").trim();
  if (!cleaned) {
    return "";
  }
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return parts[0].slice(0, 2).toUpperCase();
}
