/**
 * Orientação pelo texto das regras. A heurística da caixa branca pode ficar
 * indecisa, ou enganar-se: numa foil invertida o brilho da arte em baixo
 * parece uma caixa de texto e a carta é dada como ao alto. O texto das
 * regras, na metade de baixo, lê-se numa orientação e quase não produz
 * letras na outra.
 */

/** Região das regras numa carta ao alto (fração da carta rectificada). */
export const RULES_TEXT_REGION = {
  x: 0.06,
  y: 0.66,
  width: 0.88,
  height: 0.26,
} as const;

/** Mínimo de letras para confiar na leitura de uma orientação. */
export const RULES_TEXT_MIN_LETTERS = 28;
/** A orientação certa tem de ter pelo menos o dobro das letras, mais esta folga. */
export const RULES_TEXT_LETTER_GAP = 8;

export type RulesOrientationChoice = "upright" | "flipped" | "unknown";

/**
 * Escolhe a orientação em que o texto das regras se lê.
 * `uprightLetters` é a leitura da imagem como está; `flippedLetters`, depois de 180°.
 * `sidewaysLetters` é a melhor leitura depois de 90°/270°: num battlefield
 * seguro ao alto o texto fica de lado, e rodar 180° pioraria a foto.
 */
export function chooseOrientationByRulesText(
  uprightLetters: number,
  flippedLetters: number,
  sidewaysLetters = 0,
): RulesOrientationChoice {
  const portraitBest = Math.max(uprightLetters, flippedLetters);
  const sidewaysWins =
    sidewaysLetters >= RULES_TEXT_MIN_LETTERS &&
    sidewaysLetters >= portraitBest * 2 + RULES_TEXT_LETTER_GAP;
  if (sidewaysWins) {
    return "unknown";
  }
  const uprightWins =
    uprightLetters >= RULES_TEXT_MIN_LETTERS &&
    uprightLetters >= flippedLetters * 2 + RULES_TEXT_LETTER_GAP;
  const flippedWins =
    flippedLetters >= RULES_TEXT_MIN_LETTERS &&
    flippedLetters >= uprightLetters * 2 + RULES_TEXT_LETTER_GAP;
  if (uprightWins === flippedWins) {
    return "unknown";
  }
  return uprightWins ? "upright" : "flipped";
}
