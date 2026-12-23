import { z } from "zod";

const finishPriceSchema = z.object({
  low: z.number().nullable(),
  trend: z.number().nullable().optional(),
  mid: z.number().nullable().optional(),
  market: z.number().nullable().optional(),
});

const bulkCardsSchema = z.object({
  fetched: z.string(),
  cards: z.array(
    z.object({
      printing_id: z.string().uuid(),
      oracle_id: z.string().uuid().optional(),
      oracleId: z.string().uuid().optional(),
      riftboundId: z.string(),
      name: z.string(),
      cleanName: z.string().optional(),
      num: z.number().optional(),
      type: z.string().optional(),
      rarity: z.string().optional(),
      set: z.string(),
      setName: z.string().optional(),
      imgUrl: z.string().optional(),
      cardmarketId: z.string().optional(),
      cardmarketUrl: z.string().optional(),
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
  return bulkCardsSchema.parse(json);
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