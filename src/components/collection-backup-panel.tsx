"use client";

import { useState } from "react";
import { BACKUP_CONFIRM_PHRASE, BACKUP_MAX_BYTES } from "@/lib/backup/limits";

type BackupPreview = {
  exportedAt: string;
  currentCollectionLines: number;
  currentCollectionCopies: number;
  currentWishlistLines: number;
  incomingCollectionLines: number;
  incomingCollectionCopies: number;
  incomingWishlistLines: number;
  holdingEvents: number;
  willBaseline: boolean;
  skippedCollection: Array<{
    name: string;
    setCode: string;
    collectorNumber: number | null;
    finish: "normal" | "foil";
  }>;
  skippedWishlist: Array<{ name: string }>;
};

function finishLabel(finish: "normal" | "foil"): string {
  return finish === "foil" ? "Foil" : "Normal";
}

function countLabel(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function formatExportedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat("pt-PT", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

async function readError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: string; message?: string };
    return data.error ?? data.message ?? "Não foi possível concluir o pedido.";
  } catch {
    return "Não foi possível concluir o pedido.";
  }
}

export function CollectionBackupPanel() {
  const [exporting, setExporting] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [backup, setBackup] = useState<unknown>(null);
  const [preview, setPreview] = useState<BackupPreview | null>(null);
  const [previewHash, setPreviewHash] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [phrase, setPhrase] = useState("");

  async function downloadBackup() {
    setExporting(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/backup/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!response.ok) {
        setError(await readError(response));
        return;
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "sealedup-collection-backup.json";
      link.click();
      URL.revokeObjectURL(url);
      setNotice("A cópia foi descarregada. Guarda o ficheiro num sítio seguro.");
    } catch {
      setError("Sem ligação. Verifica a rede e tenta outra vez.");
    } finally {
      setExporting(false);
    }
  }

  async function previewFile(file: File) {
    setPreviewing(true);
    setError(null);
    setNotice(null);
    setPreview(null);
    setPreviewHash(null);
    setBackup(null);
    setConfirmed(false);
    setPhrase("");
    try {
      if (file.size > BACKUP_MAX_BYTES) {
        setError("O ficheiro é demasiado grande.");
        return;
      }
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text) as unknown;
      } catch {
        setError("O ficheiro não é JSON válido.");
        return;
      }
      const response = await fetch("/api/backup/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ backup: parsed }),
      });
      if (!response.ok) {
        setError(await readError(response));
        return;
      }
      const data = (await response.json()) as {
        previewHash?: string;
        preview?: BackupPreview;
      };
      if (!data.previewHash || !data.preview) {
        setError("Não foi possível ler a pré-visualização.");
        return;
      }
      setBackup(parsed);
      setPreview(data.preview);
      setPreviewHash(data.previewHash);
    } catch {
      setError("Sem ligação. Verifica a rede e tenta outra vez.");
    } finally {
      setPreviewing(false);
    }
  }

  async function restoreBackup() {
    if (!backup || !previewHash || !confirmed || phrase.trim() !== BACKUP_CONFIRM_PHRASE) {
      setError("Confirma a substituição e escreve SUBSTITUIR.");
      return;
    }
    setRestoring(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/backup/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          backup,
          confirmReplace: true,
          confirmPhrase: BACKUP_CONFIRM_PHRASE,
          previewHash,
        }),
      });
      if (!response.ok) {
        setError(await readError(response));
        return;
      }
      setNotice(
        "A coleção e a Wishlist foram substituídas pelo ficheiro. Abre a Coleção para confirmar.",
      );
      setPreview(null);
      setPreviewHash(null);
      setBackup(null);
      setConfirmed(false);
      setPhrase("");
    } catch {
      setError("Sem ligação. Verifica a rede e tenta outra vez.");
    } finally {
      setRestoring(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="card space-y-3">
        <h2 className="font-display">Descarregar cópia</h2>
        <p className="text-sm text-muted">
          O ficheiro guarda a coleção, o histórico de cópias do Valor e a
          Wishlist. Não inclui o email, o código de amigo nem o histórico do
          Play. Guarda-o fora desta app.
        </p>
        <button
          type="button"
          className="btn-primary"
          disabled={exporting}
          onClick={() => void downloadBackup()}
        >
          {exporting ? "A preparar…" : "Descarregar cópia"}
        </button>
      </section>

      <section className="card space-y-3">
        <h2 className="font-display">Restaurar cópia</h2>
        <p className="text-sm text-muted">
          Restaurar substitui a coleção e a Wishlist actuais pelo conteúdo do
          ficheiro. Primeiro vês um resumo. Cartas que já não existem no
          catálogo ficam de fora.
        </p>
        <label className="flex flex-col gap-1.5">
          <span className="field-label">Ficheiro da cópia</span>
          <input
            type="file"
            accept="application/json,.json"
            className="input-field w-full"
            disabled={previewing || restoring}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) {
                void previewFile(file);
              }
            }}
          />
        </label>
        {previewing ? <p className="text-sm text-muted">A ler o ficheiro…</p> : null}
      </section>

      {preview ? (
        <section className="card space-y-3">
          <h2 className="font-display">Resumo antes de substituir</h2>
          <p className="text-sm text-muted">
            Cópia de {formatExportedAt(preview.exportedAt)}. Agora tens{" "}
            {countLabel(preview.currentCollectionCopies, "cópia", "cópias")} em{" "}
            {countLabel(preview.currentCollectionLines, "linha", "linhas")} e{" "}
            {countLabel(preview.currentWishlistLines, "carta", "cartas")} na
            Wishlist. O ficheiro traz{" "}
            {countLabel(preview.incomingCollectionCopies, "cópia", "cópias")} em{" "}
            {countLabel(preview.incomingCollectionLines, "linha", "linhas")} e{" "}
            {countLabel(preview.incomingWishlistLines, "carta", "cartas")} na
            Wishlist.
          </p>
          {preview.willBaseline ? (
            <p className="text-sm text-muted">
              Este ficheiro não traz o histórico de cópias. O desempenho do
              Valor começa de novo com o preço de hoje.
            </p>
          ) : null}
          {preview.skippedCollection.length > 0 ? (
            <div className="space-y-1">
              <p className="text-sm font-semibold">Cartas da coleção que ficam de fora</p>
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
                {preview.skippedCollection.map((row) => (
                  <li key={`${row.name}-${row.setCode}-${row.collectorNumber}-${row.finish}`}>
                    {row.name} · {row.setCode}
                    {row.collectorNumber != null ? ` ${row.collectorNumber}` : ""} ·{" "}
                    {finishLabel(row.finish)}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {preview.skippedWishlist.length > 0 ? (
            <div className="space-y-1">
              <p className="text-sm font-semibold">Cartas da Wishlist que ficam de fora</p>
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
                {preview.skippedWishlist.map((row) => (
                  <li key={row.name}>{row.name}</li>
                ))}
              </ul>
            </div>
          ) : null}
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={confirmed}
              onChange={(event) => setConfirmed(event.target.checked)}
            />
            <span>
              Percebo que a coleção e a Wishlist actuais vão ser substituídas.
            </span>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="field-label">Escreve SUBSTITUIR para confirmar</span>
            <input
              value={phrase}
              onChange={(event) => setPhrase(event.target.value)}
              className="input-field w-full"
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <button
            type="button"
            className="btn-primary"
            disabled={
              restoring ||
              !confirmed ||
              phrase.trim() !== BACKUP_CONFIRM_PHRASE
            }
            onClick={() => void restoreBackup()}
          >
            {restoring ? "A restaurar…" : "Substituir coleção e Wishlist"}
          </button>
        </section>
      ) : null}

      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      {notice ? <p className="text-sm text-muted">{notice}</p> : null}
    </div>
  );
}
