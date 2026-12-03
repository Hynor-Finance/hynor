"use client";

import { FileUp, Undo2, Upload, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { errorMessage } from "@/components/auth/form";
import { HEADER_ACTION } from "@/components/layout/Header";
import { AssetIcon } from "@/components/ui/AssetIcon";
import { useCommitImport, useImports, usePreviewImport, useUndoImport } from "@/hooks/queries";
import { ASSET_CLASS_LABEL } from "@/lib/asset-classes";
import { cn } from "@/lib/cn";
import { formatCurrency, formatQuantity, formatRelativeDateTime } from "@/lib/format";
import { ASSET_CLASSES, type AssetClass, type ImportPreview, type ImportResult } from "@/types/domain";

const PRIMARY =
  "text-14 bg-text text-bg flex h-11 items-center gap-2 rounded-full px-5 font-medium press hover:opacity-90 disabled:opacity-40";
const GHOST = "text-14 text-text-muted hover:text-text h-11 rounded-full px-5 font-medium press";
const FIELD =
  "text-13 border-border bg-surface-sunken focus-visible:border-focus h-9 rounded-full border px-3 outline-none transition-colors";

/** Linhas exibidas na revisão; o resto entra igual, só não é desenhado. */
const PREVIEW_LIMIT = 200;
const MAX_BYTES = 2_000_000;

/**
 * Texto do arquivo. Planilha salva no Excel brasileiro costuma vir em
 * Windows-1252, não UTF-8 — "Negócio" viraria "Neg�cio" e a coluna não seria
 * achada. Tenta UTF-8 estrito e, se falhar, lê como Windows-1252.
 */
async function readText(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("windows-1252").decode(buffer);
  }
}

function brDate(date: string): string {
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}

type Step =
  | { name: "pick" }
  | { name: "review"; csv: string; filename: string; preview: ImportPreview }
  | { name: "done"; result: ImportResult };

/**
 * Importação de negociações por CSV.
 *
 * Nada é gravado antes da revisão: a prévia mostra exatamente o que entraria
 * (a API usa a mesma função para as duas coisas), com as linhas recusadas e o
 * motivo de cada uma. Gravar é tudo-ou-nada, e cada importação pode ser
 * desfeita inteira depois — inclusive os ativos que só existiam nela.
 */
export function ImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const fileId = useId();

  const [step, setStep] = useState<Step>({ name: "pick" });
  const [classes, setClasses] = useState<Record<string, AssetClass>>({});
  const [readError, setReadError] = useState<string | null>(null);

  const preview = usePreviewImport();
  const commit = useCommitImport();
  const undo = useUndoImport();
  const imports = useImports();
  const [confirmingUndo, setConfirmingUndo] = useState<string | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  function close() {
    setStep({ name: "pick" });
    setClasses({});
    setReadError(null);
    preview.reset();
    commit.reset();
    undo.reset();
    setConfirmingUndo(null);
    onClose();
  }

  async function choose(file: File | undefined) {
    setReadError(null);
    preview.reset();
    if (!file) return;
    if (file.size > MAX_BYTES) {
      setReadError("Arquivo grande demais (máx. 2 MB). Divida em partes menores.");
      return;
    }
    const csv = await readText(file);
    preview.mutate(
      { csv, classes: {} },
      {
        onSuccess: (result) => {
          setClasses(Object.fromEntries(result.newAssets.map((asset) => [asset.symbol, asset.assetClass])));
          setStep({ name: "review", csv, filename: file.name, preview: result });
        },
      },
    );
  }

  function save() {
    if (step.name !== "review") return;
    commit.mutate(
      { csv: step.csv, filename: step.filename, classes },
      { onSuccess: (result) => setStep({ name: "done", result }) },
    );
  }

  return (
    <dialog
      ref={ref}
      onClose={close}
      aria-labelledby={titleId}
      className="bg-surface border-border text-text rounded-card m-auto w-[min(820px,94vw)] border p-0 backdrop:bg-black/70 backdrop:backdrop-blur-sm"
    >
      <div className="border-border flex items-center justify-between gap-4 border-b px-6 py-4">
        <h2 id={titleId} className="text-16 font-medium">
          Importar negociações
        </h2>
        <button
          type="button"
          onClick={close}
          aria-label="Fechar"
          className="text-text-muted hover:text-text grid size-9 shrink-0 place-items-center rounded-full transition-colors"
        >
          <X size={18} strokeWidth={2} aria-hidden />
        </button>
      </div>

      <div className="px-6 py-5">
        {step.name === "pick" && (
          <>
            <label
              htmlFor={fileId}
              className="border-border bg-surface-sunken hover:border-focus rounded-card flex cursor-pointer flex-col items-center gap-3 border border-dashed px-6 py-10 text-center transition-colors"
            >
              <FileUp size={28} strokeWidth={1.75} aria-hidden className="text-text-muted" />
              <span className="text-14 font-medium">
                {preview.isPending ? "Lendo o arquivo…" : "Escolher arquivo CSV"}
              </span>
              <span id={`${fileId}-hint`} className="text-13 text-text-muted max-w-md">
                O extrato de negociação da Área do Investidor da B3 funciona como está. Uma planilha
                própria também serve: colunas de data, ativo, tipo (compra/venda), quantidade, preço e,
                se quiser, taxas.
              </span>
            </label>
            <input
              id={fileId}
              type="file"
              accept=".csv,text/csv,text/plain"
              aria-label="Escolher arquivo CSV"
              aria-describedby={`${fileId}-hint`}
              className="sr-only"
              disabled={preview.isPending}
              onChange={(event) => {
                void choose(event.target.files?.[0]);
                event.target.value = "";
              }}
            />

            {(readError || preview.isError) && (
              <p role="alert" className="text-13 text-down mt-4">
                {readError ?? errorMessage(preview.error)}
              </p>
            )}

            {imports.data && imports.data.length > 0 && (
              <section className="mt-6">
                <h3 className="text-13 text-text-muted mb-2">Importações anteriores</h3>
                {undo.isError && (
                  <p role="alert" className="text-13 text-down mb-2">
                    {errorMessage(undo.error)}
                  </p>
                )}
                <ul className="border-border divide-border divide-y rounded-2xl border">
                  {imports.data.map((batch) => (
                    <li key={batch.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <span className="min-w-0">
                        <span className="text-14 block truncate">{batch.filename}</span>
                        <span className="text-12 text-text-muted block">
                          {batch.entryCount} lançamentos · {formatRelativeDateTime(batch.createdAt)}
                        </span>
                      </span>
                      {confirmingUndo === batch.id ? (
                        <span className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            autoFocus
                            disabled={undo.isPending}
                            onClick={() => undo.mutate(batch.id, { onSettled: () => setConfirmingUndo(null) })}
                            className="text-13 text-down bg-down/10 h-8 rounded-full px-3 font-medium disabled:opacity-40"
                          >
                            {undo.isPending ? "Desfazendo…" : "Desfazer"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmingUndo(null)}
                            className="text-13 text-text-muted hover:text-text h-8 rounded-full px-3 font-medium"
                          >
                            Manter
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            undo.reset();
                            setConfirmingUndo(batch.id);
                          }}
                          className="text-13 text-text-muted hover:text-text flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 font-medium transition-colors"
                        >
                          <Undo2 size={14} strokeWidth={2} aria-hidden />
                          Desfazer
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}

        {step.name === "review" && (
          <Review
            preview={step.preview}
            filename={step.filename}
            classes={classes}
            onClassChange={(symbol, assetClass) => setClasses((current) => ({ ...current, [symbol]: assetClass }))}
          />
        )}

        {step.name === "done" && (
          <div className="flex flex-col items-center gap-2 py-8 text-center" role="status">
            <p className="text-16 font-medium">
              {step.result.imported} {step.result.imported === 1 ? "lançamento importado" : "lançamentos importados"}
            </p>
            <p className="text-13 text-text-muted">
              {step.result.newAssets > 0 && `${step.result.newAssets} ativos novos na carteira. `}
              {step.result.skipped > 0 && `${step.result.skipped} linhas já existiam e ficaram de fora. `}
              Se algo saiu errado, a importação pode ser desfeita inteira.
            </p>
            {undo.isError && (
              <p role="alert" className="text-13 text-down">
                {errorMessage(undo.error)}
              </p>
            )}
          </div>
        )}

        {commit.isError && (
          <p role="alert" className="text-13 text-down mt-4">
            {errorMessage(commit.error)}
          </p>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
          {step.name === "review" && (
            <>
              <button type="button" onClick={() => setStep({ name: "pick" })} className={GHOST}>
                Outro arquivo
              </button>
              <button
                type="button"
                onClick={save}
                disabled={
                  commit.isPending ||
                  step.preview.problem !== null ||
                  step.preview.rows.every((row) => row.duplicate)
                }
                className={PRIMARY}
              >
                <Upload size={16} strokeWidth={2.5} aria-hidden />
                {commit.isPending
                  ? "Importando…"
                  : `Importar ${step.preview.rows.filter((row) => !row.duplicate).length}`}
              </button>
            </>
          )}
          {step.name === "done" && (
            <>
              <button
                type="button"
                disabled={undo.isPending}
                onClick={() => undo.mutate(step.result.importId, { onSuccess: close })}
                className={cn(GHOST, "flex items-center gap-2")}
              >
                <Undo2 size={16} strokeWidth={2} aria-hidden />
                {undo.isPending ? "Desfazendo…" : "Desfazer importação"}
              </button>
              <button type="button" onClick={close} className={PRIMARY}>
                Concluir
              </button>
            </>
          )}
          {step.name === "pick" && (
            <button type="button" onClick={close} className={GHOST}>
              Cancelar
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}

function Review({
  preview,
  filename,
  classes,
  onClassChange,
}: {
  preview: ImportPreview;
  filename: string;
  classes: Record<string, AssetClass>;
  onClassChange: (symbol: string, assetClass: AssetClass) => void;
}) {
  const fresh = preview.rows.filter((row) => !row.duplicate);
  const duplicates = preview.rows.length - fresh.length;

  return (
    <div className="flex flex-col gap-5">
      <p className="text-14">
        <span className="font-medium">{filename}</span>
        <span className="text-text-muted">
          {" "}
          · {fresh.length} {fresh.length === 1 ? "lançamento novo" : "lançamentos novos"}
          {duplicates > 0 && ` · ${duplicates} já na carteira`}
          {preview.errors.length > 0 && ` · ${preview.errors.length} com erro`}
        </span>
      </p>

      {preview.problem && (
        <p role="alert" className="text-13 text-down bg-down/10 rounded-2xl px-4 py-3">
          {preview.problem}
        </p>
      )}

      {preview.newAssets.length > 0 && (
        <section>
          <h3 className="text-13 text-text-muted mb-2">
            Ativos novos — confira a classe sugerida antes de importar
          </h3>
          <ul className="grid gap-2 sm:grid-cols-2">
            {preview.newAssets.map((asset) => (
              <li
                key={asset.symbol}
                className="border-border flex items-center justify-between gap-3 rounded-2xl border px-3 py-2"
              >
                <span className="text-14 font-medium">{asset.symbol}</span>
                <select
                  aria-label={`Classe de ${asset.symbol}`}
                  value={classes[asset.symbol] ?? asset.assetClass}
                  onChange={(event) => onClassChange(asset.symbol, event.target.value as AssetClass)}
                  className={FIELD}
                >
                  {ASSET_CLASSES.map((option) => (
                    <option key={option} value={option}>
                      {ASSET_CLASS_LABEL[option]}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
        </section>
      )}

      {preview.errors.length > 0 && (
        <section>
          <h3 className="text-13 text-text-muted mb-2">Linhas que ficam de fora</h3>
          <ul className="text-13 border-border flex max-h-32 flex-col gap-1 overflow-y-auto rounded-2xl border px-4 py-3">
            {preview.errors.map((error) => (
              <li key={`${error.line}-${error.message}`}>
                <span className="text-down font-medium">Linha {error.line}:</span> {error.message}
              </li>
            ))}
          </ul>
        </section>
      )}

      {preview.rows.length > 0 && (
        <div className="border-border max-h-72 overflow-auto rounded-2xl border">
          <table className="w-full min-w-[620px] border-collapse text-left">
            <caption className="sr-only">Lançamentos lidos do arquivo, na ordem do arquivo.</caption>
            <thead className="bg-surface sticky top-0">
              <tr className="border-border text-12 text-text-muted border-b">
                <th scope="col" className="py-2 pl-4 font-normal">Linha</th>
                <th scope="col" className="py-2 pl-4 font-normal">Ativo</th>
                <th scope="col" className="py-2 pl-4 font-normal">Tipo</th>
                <th scope="col" className="py-2 pl-4 font-normal">Data</th>
                <th scope="col" className="py-2 pl-4 text-right font-normal">Quantidade</th>
                <th scope="col" className="py-2 px-4 text-right font-normal">Preço</th>
              </tr>
            </thead>
            <tbody>
              {preview.rows.slice(0, PREVIEW_LIMIT).map((row) => (
                <tr
                  key={row.line}
                  className={cn("border-border text-13 border-b last:border-b-0", row.duplicate && "text-text-muted")}
                >
                  <td className="py-2 pl-4">{row.line}</td>
                  <td className="py-2 pl-4">
                    <span className="flex items-center gap-2">
                      <AssetIcon assetClass={classes[row.symbol] ?? row.assetClass} className="size-4" />
                      <span className="font-medium">{row.symbol}</span>
                      {row.duplicate && <span className="text-12">(já existe)</span>}
                    </span>
                  </td>
                  <td className="py-2 pl-4">{row.type === "buy" ? "Compra" : "Venda"}</td>
                  <td className="py-2 pl-4">{brDate(row.date)}</td>
                  <td data-sensitive className="py-2 pl-4 text-right">
                    {formatQuantity(row.quantity)}
                  </td>
                  <td data-sensitive className="py-2 px-4 text-right">
                    {formatCurrency(row.price)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {preview.rows.length > PREVIEW_LIMIT && (
            <p className="text-12 text-text-muted px-4 py-2">
              Mostrando {PREVIEW_LIMIT} de {preview.rows.length} linhas. Todas entram na importação.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** Pill de header que abre a importação, ao lado do lançamento manual. */
export function ImportAction() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={HEADER_ACTION}>
        <span className="max-lg:sr-only">Importar CSV</span>
        <FileUp size={18} strokeWidth={2} aria-hidden />
      </button>
      <ImportModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}
