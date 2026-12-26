import { z } from "zod";

export const catalogFinishSchema = z.enum(["normal", "foil"]);

const finishPriceSchema = z.object({
  low: z.number().nullable(),
  trend: z.number().nullable().optional(),
  mid: z.number().nullable().optional(),
  market: z.number().nullable().optional(),
});

// Campos descritivos podem vir em falta ou a `null` (p.ex. cartas novas ainda
// sem ficha na Cardmarket); só os identificadores são obrigatórios.
const bulkCardsSchema = z.object({
  fetched: z.string(),
  cards: z.array(
    z.object({
      printing_id: z.string().uuid(),
      oracle_id: z.string().uuid().nullish(),
      oracleId: z.string().uuid().nullish(),
      riftboundId: z.string(),
      name: z.string(),
      cleanName: z.string().nullish(),
      num: z.number().nullish(),
      type: z.string().nullish(),
      rarity: z.string().nullish(),
      set: z.string(),
      setName: z.string().nullish(),
      imgUrl: z.string().nullish(),
      cardmarketId: z.string().nullish(),
      cardmarketUrl: z.string().nullish(),
      /** Algumas impressões vêm com `finishes: null` (RiftHunt ainda sem metadado). */
      finishes: z.array(catalogFinishSchema).nullish(),
    }),
  ),
});

const bulkPricesSchema = z.object({
  cardmarket: z.object({
    currency: z.string(),
    prices: z.array(
      z.object({
        printing_id: z.string().uuid(),
        updatedAt: z.string().optional(),
        finishes: z.object({
          normal: finishPriceSchema,
          foil: finishPriceSchema,
        }),
      }),
    ),
  }),
});

export type RiftHuntCard = z.infer<typeof bulkCardsSchema>["cards"][number];

export function parseBulkCards(json: unknown): z.infer<typeof bulkCardsSchema> {
  return bulkCardsSchema.parse(json);
}

export async function fetchBulkCards(): Promise<{
  fetched: string;
  cards: RiftHuntCard[];
}> {
  const res = await fetch("https://api.rifthunt.com/bulk/cards", {
    headers: { Accept: "application/json" },
    next: { revalidate: 0 },
  });
  if (!res.ok) {
    throw new Error(`RiftHunt cards failed: ${res.status} ${res.statusText}`);
  }
  const json: unknown = await res.json();
  return parseBulkCards(json);
}

export async function fetchBulkCardmarketPrices() {
  const res = await fetch("https://api.rifthunt.com/bulk/prices", {
    headers: { Accept: "application/json" },
    next: { revalidate: 0 },
  });
  if (!res.ok) {
    throw new Error(`RiftHunt prices failed: ${res.status} ${res.statusText}`);
  }
  const json: unknown = await res.json();
  return bulkPricesSchema.parse(json).cardmarket;
}