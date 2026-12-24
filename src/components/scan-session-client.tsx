"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";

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
  setName: string;
  imgUrl: string | null;
};

const MIN_FILES = 2;
const MAX_FILES = 6;

export function ScanSessionClient({
  visionEnabled,
}: {
  visionEnabled: boolean;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [selections, setSelections] = useState<
    Record<string, { printingId?: string; quantity: number; skip?: boolean }>
  >({});
  const [searchResults, setSearchResults] = useState<
    Record<string, SearchResult[]>
  >({});
  const [searchDraft, setSearchDraft] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [messageIsError, setMessageIsError] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const debounceRefs = useRef<Record<string, ReturnType<typeof setTimeout>>>(
    {},
  );

  const fileCountValid =
    files.length >= MIN_FILES && files.length <= MAX_FILES;

  async function fileToDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function setStatus(text: string, isError = false) {
    setMessage(text);
    setMessageIsError(isError);
  }

  async function startSession() {
    if (!fileCountValid) {
      setStatus(
        `Escolhe entre ${MIN_FILES} e ${MAX_FILES} fotos ou ficheiros de imagem.`,
        true,
      );
      return;
    }
    setLoading(true);
    setStatus("");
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
      setStatus(data.error ?? "Falha ao analisar as imagens.", true);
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
    setSearchResults({});
    if (!visionEnabled) {
      setStatus(
        "Sugestão automática indisponível — pesquisa e escolhe cada carta na lista.",
        false,
      );
    } else {
      setStatus("Confirma ou ajusta cada carta antes de adicionar à coleção.");
    }
  }

  const runSearch = useCallback(async (candidateId: string, q: string) => {
    if (q.trim().length < 2) {
      setSearchResults((prev) => ({ ...prev, [candidateId]: [] }));
      return;
    }
    const res = await fetch(`/api/printings/search?q=${encodeURIComponent(q)}`);
    const data = (await res.json()) as { results: SearchResult[] };
    setSearchResults((prev) => ({ ...prev, [candidateId]: data.results }));
  }, []);

  useEffect(() => {
    const timers = debounceRefs.current;
    return () => {
      for (const id of Object.keys(timers)) {
        clearTimeout(timers[id]);
      }
    };
  }, []);

  function onSearchChange(candidateId: string, value: string) {
    setSearchDraft((prev) => ({ ...prev, [candidateId]: value }));
    const existing = debounceRefs.current[candidateId];
    if (existing) {
      clearTimeout(existing);
    }
    debounceRefs.current[candidateId] = setTimeout(() => {
      void runSearch(candidateId, value);
    }, 300);
  }

  function pickPrinting(candidateId: string, printingId: string) {
    setSelections((prev) => ({
      ...prev,
      [candidateId]: { ...prev[candidateId], printingId, skip: false },
    }));
  }

  function toggleSkip(candidateId: string) {
    setSelections((prev) => {
      const cur = prev[candidateId];
      const nextSkip = !cur?.skip;
      return {
        ...prev,
        [candidateId]: {
          ...cur,
          quantity: cur?.quantity ?? 1,
          skip: nextSkip,
          printingId: nextSkip ? undefined : cur?.printingId,
        },
      };
    });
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
      setStatus("Cartas adicionadas à coleção.");
      setMessageIsError(false);
      setFiles([]);
      setCandidates([]);
      setSessionId(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } else {
      setStatus("Não foi possível confirmar. Tenta outra vez.", true);
    }
  }

  return (
    <div className="space-y-6">
      {!visionEnabled ? (
        <div className="rounded-xl border border-brand-amber/40 bg-brand-amber/10 px-4 py-3 text-sm text-foreground">
          A identificação automática por foto não está activa neste servidor.
          Podes enviar imagens e escolher cada carta manualmente na pesquisa.
        </div>
      ) : null}

      <section className="card space-y-3">
        <h2 className="font-display text-lg">
          1. Fotos ou ficheiros ({MIN_FILES}–{MAX_FILES} cartas)
        </h2>
        <p className="text-sm text-muted">
          Envia uma foto por carta ou vários ficheiros de imagem — uma imagem
          corresponde a uma carta na confirmação (não há recorte automático de
          várias cartas numa só foto).
        </p>
        <label className="upload-zone">
          <span className="font-medium text-foreground">
            Escolher imagens ou tirar foto
          </span>
          <span className="text-xs">
            JPEG ou PNG · {MIN_FILES}–{MAX_FILES} ficheiros
          </span>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            multiple
            className="sr-only"
            onChange={(e) => {
              const next = Array.from(e.target.files ?? []);
              setFiles(next);
              if (
                next.length > 0 &&
                (next.length < MIN_FILES || next.length > MAX_FILES)
              ) {
                setStatus(
                  `Precisas de ${MIN_FILES} a ${MAX_FILES} imagens (tens ${next.length}).`,
                  true,
                );
              } else {
                setMessage(null);
              }
            }}
          />
        </label>
        {files.length > 0 ? (
          <p
            className={`text-sm ${fileCountValid ? "text-muted" : "text-danger"}`}
          >
            {files.length} ficheiro(s) selecionado(s)
            {!fileCountValid
              ? ` — escolhe entre ${MIN_FILES} e ${MAX_FILES}.`
              : null}
          </p>
        ) : null}
        <button
          type="button"
          onClick={startSession}
          disabled={loading || !fileCountValid}
          className="btn-primary text-sm disabled:opacity-60"
        >
          {loading ? "A processar…" : "Analisar"}
        </button>
      </section>

      {candidates.length > 0 ? (
        <section className="space-y-4">
          <h2 className="font-display text-lg">2. Confirmar</h2>
          {candidates.map((c) => {
            const skipped = selections[c.id]?.skip;
            return (
              <article
                key={c.id}
                className={`rounded-2xl border border-border bg-surface/40 p-4 ${skipped ? "opacity-60" : ""}`}
              >
                <div className="flex flex-col gap-4 sm:flex-row">
                  {c.imageDataUrl ? (
                    <Image
                      src={c.imageDataUrl}
                      alt=""
                      width={96}
                      height={132}
                      className="h-32 w-24 shrink-0 rounded object-cover"
                      unoptimized
                    />
                  ) : null}
                  <div className="flex-1 space-y-2 text-sm">
                    <p>
                      Sugestão:{" "}
                      <span className="text-foreground/90">
                        {c.suggestedName ?? "—"}
                      </span>
                    </p>
                    <input
                      placeholder="Pesquisar carta manualmente"
                      className="input-field w-full py-1 text-sm"
                      value={searchDraft[c.id] ?? ""}
                      disabled={skipped}
                      onChange={(e) => onSearchChange(c.id, e.target.value)}
                    />
                    {(searchResults[c.id]?.length ?? 0) > 0 ? (
                      <ul className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-border p-1">
                        {searchResults[c.id].map((r) => (
                          <li key={r.id}>
                            <button
                              type="button"
                              disabled={skipped}
                              onClick={() => pickPrinting(c.id, r.id)}
                              className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-surface-elevated ${
                                selections[c.id]?.printingId === r.id
                                  ? "ring-1 ring-brand-aquamarine"
                                  : ""
                              }`}
                            >
                              {r.imgUrl ? (
                                <Image
                                  src={r.imgUrl}
                                  alt=""
                                  width={28}
                                  height={40}
                                  className="h-10 w-7 rounded object-cover"
                                  unoptimized
                                />
                              ) : null}
                              <span>
                                <span className="block font-medium">{r.name}</span>
                                <span className="text-xs text-muted">
                                  {r.setCode} · {r.setName}
                                </span>
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    <label className="flex items-center gap-2">
                      Quantidade
                      <input
                        type="number"
                        min={1}
                        max={99}
                        disabled={skipped}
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
                        className="input-field w-16 py-1 text-sm"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => toggleSkip(c.id)}
                      className="btn-ghost text-sm"
                    >
                      {skipped ? "Incluir carta" : "Ignorar"}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
          <button
            type="button"
            onClick={confirmAll}
            disabled={loading}
            className="btn-primary w-full"
          >
            Adicionar à coleção
          </button>
        </section>
      ) : null}

      {message ? (
        <p
          role={messageIsError ? "alert" : "status"}
          className={`text-sm ${messageIsError ? "text-danger" : "text-muted"}`}
        >
          {message}
        </p>
      ) : null}
    </div>
  );
}