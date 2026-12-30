/** Mensagens de erro para a UI em PT-PT (auth, API, callback). */

export const AUTH_QUERY_ERROR_MESSAGES: Record<string, string> = {
  missing_code:
    "O link de acesso está incompleto. Pede um novo link no email.",
  auth: "Não foi possível iniciar sessão. Envia o link de acesso outra vez.",
  invite: "Convite inválido ou expirado. Verifica o código e tenta registar de novo.",
  no_profile:
    "Esta conta ainda não tem perfil. Regista-te com um convite válido.",
  callback:
    "Não foi possível concluir o registo. Tenta de novo com o mesmo convite.",
  display_name:
    "Indica o nome que os amigos vão ver e tenta o registo outra vez.",
  config:
    "A aplicação não está configurada (Supabase em falta). Contacta quem gere o projeto.",
};

export function authQueryErrorMessage(code: string | undefined | null): string | null {
  if (!code?.trim()) {
    return null;
  }
  return (
    AUTH_QUERY_ERROR_MESSAGES[code] ??
    "Ocorreu um erro. Tenta de novo ou pede um novo link de acesso."
  );
}

export const API_ERROR_PT = {
  invalidJson: "Pedido inválido.",
  invalidRequest: "Dados inválidos. Verifica o formulário.",
  unauthorized: "Tens de iniciar sessão.",
  profileMissing: "Perfil em falta. Usa um convite para te registar.",
  inviteRequired: "O código de convite é obrigatório.",
  inviteInvalid: "Convite inválido ou expirado.",
  friendCodeNotFound: "Código de amigo não encontrado.",
  cannotAddSelf: "Não podes adicionar-te a ti próprio.",
  notFriends: "Ainda não são amigos.",
  friendNotFound: "Amigo não encontrado.",
  magicLinkFailed: "Não foi possível enviar o link de acesso. Tenta de novo.",
} as const;

/** Traduz mensagens comuns do Supabase Auth para PT-PT. */
export function translateSupabaseAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("signups not allowed") || lower.includes("user not found")) {
    return "Email não registado. Usa registo com convite ou verifica o endereço.";
  }
  if (lower.includes("rate limit") || lower.includes("too many")) {
    return "Demasiados pedidos. Espera um pouco e tenta outra vez.";
  }
  if (lower.includes("email") && lower.includes("invalid")) {
    return "Endereço de email inválido.";
  }
  return API_ERROR_PT.magicLinkFailed;
}