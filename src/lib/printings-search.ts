export type PrintingSearchHit = {
  id: string;
  name: string;
  setCode: string;
  setName: string;
  imgUrl: string | null;
};

/** Resposta segura de GET /api/printings/search — nunca rebenta a UI. */
export function parsePrintingsSearchResponse(
  json: unknown,
): PrintingSearchHit[] {
  if (typeof json !== "object" || json === null) {
    return [];
  }
  const results = (json as { results?: unknown }).results;
  if (!Array.isArray(results)) {
    return [];
  }
  return results.filter(
    (r): r is PrintingSearchHit =>
      typeof r === "object" &&
      r !== null &&
      typeof (r as PrintingSearchHit).id === "string" &&
      typeof (r as PrintingSearchHit).name === "string",
  );
}