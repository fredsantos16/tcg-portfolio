/** Impede o telemóvel de reescrever a pesquisa ao tocar numa sugestão. */
export const catalogSearchInputProps = {
  autoCorrect: "off",
  autoCapitalize: "none",
  autoComplete: "off",
  spellCheck: false,
} as const;
