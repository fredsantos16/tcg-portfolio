/**
 * Limites de cartas por lote no scan (UI e API devem alinhar).
 */

import { TABLE_GRID_SLOTS } from "@/lib/scan/grid-layout";

/** Máximo na Mesa (grelha 2×3) e na foto completa com deteção automática. */
export const MAX_MESA_BATCH = TABLE_GRID_SLOTS;

/**
 * Máximo na câmara ao vivo e em Ficheiros (1 imagem = 1 carta).
 * Um booster Riftbound tem 14 slots; por vezes sai um token em vez de rune
 * alt art, e o utilizador pode não querer scannear todas as cartas.
 */
export const MAX_LIVE_BATCH = 14;