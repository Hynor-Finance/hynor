"use client";

import { Download, Upload } from "lucide-react";
import { useState } from "react";

import { Field, FormError, GHOST_BUTTON, PRIMARY_BUTTON, SECONDARY_BUTTON } from "@/components/auth/form";
import { Card } from "@/components/ui/Card";
import { useDownloadBackup, useRestoreBackup } from "@/hooks/queries";
import { LAYOUT_STORAGE_KEY } from "@/stores/layout-store";
import { TARGET_STORAGE_KEY } from "@/stores/target-allocation-store";

/** Hoje em `AAAA-MM-DD`, no fuso do usuário. */
export function stamp(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function save(filename: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

type Picked = { name: string; content: unknown; assets: number; entries: number; exportedAt: string };

/**
 * Backup dos dados da conta.
 *
 * Baixar é um clique: um JSON com ativos, lançamentos, contratos de renda
 * fixa, metas e o layout do painel. Restaurar **substitui** a carteira, e por
 * isso pede o arquivo, mostra o que tem dentro, pede a senha de novo e só
 * então troca. Cotações não vão no arquivo: são públicas e voltam sozinhas.
 */
export function BackupCard() {
  const download = useDownloadBackup();
  const restore = useRestoreBackup();
  const [picked, setPicked] = useState<Picked | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [password, setPassword] = useState("");

  function onDownload() {
    download.mutate(undefined, {
      onSuccess: (backup) => save(`hynor-backup-${stamp()}.json`, JSON.stringify(backup)),
    });
  }

  async function onFile(file: File | undefined) {
    setReadError(null);
    setPicked(null);
    restore.reset();
    if (!file) return;
    try {
      const content = JSON.parse(await file.text()) as { format?: unknown; assets?: unknown; entries?: unknown; exportedAt?: unknown };
      if (content.format !== "hynor-backup" || !Array.isArray(content.assets) || !Array.isArray(content.entries)) {
        setReadError("Este arquivo não é um backup do Hynor.");
        return;
      }
      setPicked({
        name: file.name,
        content,
        assets: content.assets.length,
        entries: content.entries.length,
        exportedAt: typeof content.exportedAt === "string" ? content.exportedAt : "",
      });
    } catch {
      setReadError("Não foi possível ler o arquivo. Ele é um JSON?");
    }
  }

  function onRestore(event: React.FormEvent) {
    event.preventDefault();
    if (!picked || !password) return;
    restore.mutate(
      { password, backup: picked.content },
      {
        onSuccess: () => {
          // O que veio no backup vale; o que estava neste aparelho, não.
          try {
            localStorage.removeItem(LAYOUT_STORAGE_KEY);
            localStorage.removeItem(TARGET_STORAGE_KEY);
          } catch {
            // Armazenamento bloqueado: a API vence de qualquer jeito.
          }
          // Recarga completa de propósito: cache, stores e sincronizações começam do zero com a carteira nova.
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.assign("/investimentos/carteira");
        },
      },
    );
  }

  const exported = picked?.exportedAt ? new Date(picked.exportedAt) : null;

  return (
    <Card className="flex flex-col">
      <h2 className="text-16 font-medium">Backup da carteira</h2>
      <p className="text-13 text-text-muted mt-1">
        Ativos, lançamentos, renda fixa, metas e o layout do painel num arquivo JSON. Também traz a carteira da edição local do Hynor.
      </p>

      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" onClick={onDownload} disabled={download.isPending} className={SECONDARY_BUTTON}>
          <Download size={14} strokeWidth={2} aria-hidden />
          {download.isPending ? "Gerando…" : "Baixar backup"}
        </button>
        <label className={`${SECONDARY_BUTTON} cursor-pointer focus-within:border-focus`}>
          <Upload size={14} strokeWidth={2} aria-hidden />
          Restaurar de um arquivo
          <input
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(event) => {
              void onFile(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </label>
      </div>
      <FormError error={download.error} className="mt-3" />
      {readError && (
        <p role="alert" className="text-13 text-down mt-3">
          {readError}
        </p>
      )}

      {picked && (
        <form onSubmit={onRestore} className="border-border bg-surface-sunken rounded-card mt-5 flex flex-col gap-4 border p-4">
          <div>
            <p className="text-14 font-medium">{picked.name}</p>
            <p className="text-13 text-text-muted mt-1 tabular-nums">
              {picked.assets} {picked.assets === 1 ? "ativo" : "ativos"} e {picked.entries}{" "}
              {picked.entries === 1 ? "lançamento" : "lançamentos"}
              {exported && !Number.isNaN(exported.getTime()) && <>, de {exported.toLocaleDateString("pt-BR")}</>}.
            </p>
          </div>
          <p role="note" className="text-13 text-down">
            Restaurar apaga a carteira atual desta conta — ativos, lançamentos, importações, metas e layout — e põe a do
            arquivo no lugar. Não dá para desfazer: baixe um backup antes, se quiser guardar o que tem hoje.
          </p>
          <Field
            label="Sua senha, para confirmar"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              restore.reset();
            }}
            required
          />
          <FormError error={restore.error} />
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              className={GHOST_BUTTON}
              onClick={() => {
                setPicked(null);
                setPassword("");
                restore.reset();
              }}
            >
              Cancelar
            </button>
            <button type="submit" disabled={!password || restore.isPending} className={PRIMARY_BUTTON}>
              {restore.isPending ? "Restaurando…" : "Substituir carteira"}
            </button>
          </div>
        </form>
      )}
    </Card>
  );
}
