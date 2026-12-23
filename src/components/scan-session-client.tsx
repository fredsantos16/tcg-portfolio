"use client";

import Image from "next/image";
import { useState } from "react";

type Candidate = {
  id: string;
  imageDataUrl: string | null;
  suggestedName: string | null;
  suggestedPrintingId: string | null;
};

type SearchResult = {
  id: string;
  name: string;
  setCode: string;
  imgUrl: string | null;
};

export function ScanSessionClient() {
  const [files, setFiles] = useState<File[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [selections, setSelections] = useState<
    Record<string, { printingId?: string; quantity: number; skip?: boolean }>
  >({});
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function fileToDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  async function startSession() {
    if (files.length === 0) {
      return;
    }
    setLoading(true);
    setMessage(null);
    const images = await Promise.all(
      files.map(async (file) => ({
        dataUrl: await fileToDataUrl(file),
        mimeType: file.type || "image/jpeg",
      })),
    );

    const res = await fetch("/api/scan/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ images }),
    });
    const data = (await res.json()) as {
      sessionId: string;
      candidates: Candidate[];
      error?: string;
    };
    setLoading(false);
    if (!res.ok) {
      setMessage(data.error ?? "Falha no scan");
      return;
    }
    setSessionId(data.sessionId);
    setCandidates(data.candidates);
    const initial: typeof selections = {};
    for (const c of data.candidates) {
      initial[c.id] = {
        printingId: c.suggestedPrintingId ?? undefined,
        quantity: 1,
      };
    }
    setSelections(initial);
    setMessage(
      "Confirma cada crop — sem OPENAI_API_KEY podes pesquisar manualmente.",
    );
  }

  async function searchForCandidate(candidateId: string, q: string) {
    if (q.trim().length < 2) {
      return;
    }
    const res = await fetch(`/api/printings/search?q=${encodeURIComponent(q)}`);
    const data = (await res.json()) as { results: SearchResult[] };
    const first = data.results[0];
    if (first) {
      setSelections((prev) => ({
        ...prev,
        [candidateId]: { ...prev[candidateId], printingId: first.id },
      }));
    }
  }

  async function confirmAll() {
    if (!sessionId) {
      return;
    }
    setLoading(true);
    const items = candidates.map((c) => ({
      candidateId: c.id,
      printingId: selections[c.id]?.printingId,
      quantity: selections[c.id]?.quantity ?? 1,
      skip: selections[c.id]?.skip,
    }));
    const res = await fetch("/api/scan/session", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, items }),
    });
    setLoading(false);
    if (res.ok) {
      setMessage("Cartas adicionadas à coleção.");
      setFiles([]);
      setCandidates([]);
      setSessionId(null);
    } else {
      setMessage("Não foi possível confirmar.");
    }
  }

  return (
    <div className="space-y-6">
      <section className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
        <h2 className="text-lg font-medium">1. Fotos (2–6 cartas)</h2>
        <input
          type="file"
          accept="image/*"
          capture="environment"
          multiple
          onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
          className="w-full text-sm"
        />
        {files.length > 0 ? (
          <p className="text-sm text-zinc-400">{files.length} ficheiro(s) seleccionado(s)</p>
        ) : null}
        <button
          type="button"
          onClick={startSession}
          disabled={loading || files.length === 0}
          className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-medium disabled:opacity-60"
        >
          {loading ? "A processar…" : "Analisar"}
        </button>
      </section>

      {candidates.length > 0 ? (
        <section className="space-y-4">
          <h2 className="text-lg font-medium">2. Confirmar</h2>
          {candidates.map((c) => (
            <article
              key={c.id}
              className="rounded-2xl border border-zinc-800 bg-zinc-900/30 p-4"
            >
              <div className="flex gap-4">
                {c.imageDataUrl ? (
                  <Image
                    src={c.imageDataUrl}
                    alt=""
                    width={96}
                    height={132}
                    className="h-32 w-24 rounded object-cover"
                    unoptimized
                  />
                ) : null}
                <div className="flex-1 space-y-2 text-sm">
                  <p>
                    Sugestão:{" "}
                    <span className="text-zinc-300">
                      {c.suggestedName ?? "—"}
                    </span>
                  </p>
                  <input
                    placeholder="Pesquisar carta manualmente"
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1"
                    onChange={(e) => searchForCandidate(c.id, e.target.value)}
                  />
                  <label className="flex items-center gap-2">
                    Qtd
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={selections[c.id]?.quantity ?? 1}
                      onChange={(e) =>
                        setSelections((prev) => ({
                          ...prev,
                          [c.id]: {
                            ...prev[c.id],
                            quantity: Number(e.target.value),
                          },
                        }))
                      }
                      className="w-16 rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1"
                    />
                  </label>
                </div>
              </div>
            </article>
          ))}
          <button
            type="button"
            onClick={confirmAll}
            disabled={loading}
            className="w-full rounded-xl bg-emerald-600 py-2 font-medium"
          >
            Adicionar à coleção
          </button>
        </section>
      ) : null}

      {message ? <p className="text-sm text-zinc-300">{message}</p> : null}
    </div>
  );
}