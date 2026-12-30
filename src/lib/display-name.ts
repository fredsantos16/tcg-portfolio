/** Limite partilhado pelo nome de perfil e pela alcunha privada de um amigo. */
export const PERSON_NAME_MAX_LENGTH = 40;

export const PENDING_DISPLAY_NAME_COOKIE = "pending_display_name";

export const DISPLAY_NAME_REQUIRED_PT =
  "Indica o nome que os amigos vão ver.";
export const DISPLAY_NAME_TOO_LONG_PT = `O nome pode ter no máximo ${PERSON_NAME_MAX_LENGTH} caracteres.`;
export const NICKNAME_TOO_LONG_PT = `A alcunha pode ter no máximo ${PERSON_NAME_MAX_LENGTH} caracteres.`;

export type ParsedPersonName =
  | { ok: true; value: string }
  | { ok: false; error: string };

export type ParsedNickname =
  | { ok: true; value: string | null }
  | { ok: false; error: string };

function trimmedName(raw: unknown): string | null {
  if (typeof raw !== "string") {
    return null;
  }
  return raw.trim();
}

/** Nome de perfil: obrigatório, sem espaços nas pontas, até 40 caracteres. */
export function parseDisplayName(raw: unknown): ParsedPersonName {
  const value = trimmedName(raw);
  if (!value) {
    return { ok: false, error: DISPLAY_NAME_REQUIRED_PT };
  }
  if (value.length > PERSON_NAME_MAX_LENGTH) {
    return { ok: false, error: DISPLAY_NAME_TOO_LONG_PT };
  }
  return { ok: true, value };
}

/**
 * Alcunha privada: vazia (depois de trim) limpa a alcunha.
 * Só o próprio utilizador a vê.
 */
export function parseFriendNickname(raw: unknown): ParsedNickname {
  if (raw == null) {
    return { ok: true, value: null };
  }
  const value = trimmedName(raw);
  if (value == null) {
    return { ok: false, error: "Dados inválidos. Verifica o formulário." };
  }
  if (!value) {
    return { ok: true, value: null };
  }
  if (value.length > PERSON_NAME_MAX_LENGTH) {
    return { ok: false, error: NICKNAME_TOO_LONG_PT };
  }
  return { ok: true, value };
}

/**
 * Nome que o viewer vê para um amigo.
 * A alcunha privada ganha; senão o display name; senão o fallback (Jogador / amigo).
 */
export function friendVisibleName(input: {
  nickname?: string | null;
  displayName?: string | null;
  fallback: string;
}): string {
  const nickname = input.nickname?.trim();
  if (nickname) {
    return nickname;
  }
  const displayName = input.displayName?.trim();
  if (displayName) {
    return displayName;
  }
  return input.fallback;
}

/** Nome próprio no menu da conta. Sem nome gravado, mantém Jogador. */
export function ownVisibleName(displayName?: string | null): string {
  return displayName?.trim() || "Jogador";
}

/**
 * Nome a gravar no registo. Nunca usa o prefixo do email.
 * Magic link: `user_metadata.display_name`. Google: cookie definido antes do OAuth.
 */
export function resolveSignupDisplayName(input: {
  metadataName?: unknown;
  cookieName?: unknown;
}): ParsedPersonName {
  const fromMetadata = parseDisplayName(input.metadataName);
  if (fromMetadata.ok) {
    return fromMetadata;
  }
  return parseDisplayName(input.cookieName);
}

export function pendingDisplayNameCookieOptions(maxAgeSeconds = 60 * 20) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

export function encodePendingDisplayName(displayName: string): string {
  return encodeURIComponent(displayName);
}

export function decodePendingDisplayName(
  raw: string | undefined,
): string | undefined {
  if (!raw) {
    return undefined;
  }
  try {
    return decodeURIComponent(raw);
  } catch {
    return undefined;
  }
}
