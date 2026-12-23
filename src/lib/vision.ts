import { getServerEnv } from "@/lib/env";

export type VisionSuggestion = {
  cardName: string;
  confidence?: number;
  source: "openai" | "manual";
};

export async function recognizeCardFromImage(
  imageBase64: string,
  mimeType: string,
): Promise<VisionSuggestion[]> {
  const { OPENAI_API_KEY } = getServerEnv();
  if (!OPENAI_API_KEY) {
    return [];
  }

  const dataUrl = imageBase64.startsWith("data:")
    ? imageBase64
    : `data:${mimeType};base64,${imageBase64}`;

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${OPENAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: 'Identify the Riftbound TCG card in this image. Reply JSON only: {"names":["..."]} with up to 3 likely card names.',
            },
            { type: "image_url", image_url: { url: dataUrl } },
          ],
        },
      ],
      max_tokens: 200,
    }),
  });

  if (!response.ok) {
    return [];
  }

  const payload: unknown = await response.json();
  const content =
    typeof payload === "object" &&
    payload &&
    "choices" in payload &&
    Array.isArray((payload as { choices: unknown[] }).choices)
      ? (
          (
            (payload as { choices: { message?: { content?: string } }[] })
              .choices[0]?.message?.content
          ) ?? ""
        ).trim()
      : "";

  try {
    const parsed = JSON.parse(content) as { names?: string[] };
    return (parsed.names ?? []).slice(0, 3).map((name) => ({
      cardName: name,
      source: "openai" as const,
    }));
  } catch {
    return content
      ? [{ cardName: content.slice(0, 120), source: "openai" as const }]
      : [];
  }
}