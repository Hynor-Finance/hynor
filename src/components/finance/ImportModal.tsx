"use client";

import { CheckCircle2, FileSpreadsheet, FileUp } from "lucide-react";
import { useMemo, useState } from "react";

import { Badge, Check, FIELD, FormError, GHOST, Modal, Money, PRIMARY, SECONDARY, Select, brDate } from "@/components/finance/kit";
import { CategoryOptions } from "@/components/finance/TransactionModal";
import { HEADER_ACTION } from "@/components/layout/Header";
import { useAccounts, useCategories, useFinanceMutation, useImportTemplate, usePreviewImport } from "@/hooks/finance-queries";
import { commitImport } from "@/lib/api/finance";
import { cn } from "@/lib/cn";
import type { ImportPreview, ImportPreviewRow, ImportResult } from "@/types/finance";

const NEW = "new:";

/** Mesma descrição, sem acento nem caixa: "Energia" e "ENERGIA " são a mesma conta. */
const keyOf = (row: Pick<ImportPreviewRow, "kind" | "description">) =>
  `${row.kind}|${row.description.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim()}`;

function download(fileName: string, base64: string) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

const SOURCE_LABEL = { sheet: "da planilha", rule: "regra", history: "como da última vez" } as const;

/**
 * Importar: extrato do banco (OFX) ou planilha no formato Hynor (XLSX ou
 * CSV, com modelo para baixar). Nada é gravado antes da conferência. Ao
 * escolher a categoria de uma linha, todas com a mesma descrição recebem a
 * mesma — e, se quiser, viram regra para as próximas importações.
 */
export function ImportModal({ onClose }: { onClose: () => void }) {
  const accounts = useAccounts();
  const categories = useCategories();
  const preview = usePreviewImport();
  const template = useImportTemplate();
  const commit = useFinanceMutation(commitImport);
  const [accountId, setAccountId] = useState("");
  const [file, setFile] = useState<{ name: string; content: string; encoding: "text" | "base64" } | null>(null);
  const [data, setData] = useState<ImportPreview | null>(null);
  const [include, setInclude] = useState<Record<number, boolean>>({});
  const [category, setCategory] = useState<Record<number, string>>({});
  const [match, setMatch] = useState<Record<number, string>>({});
  const [taught, setTaught] = useState<Record<string, string>>({});
  const [remember, setRemember] = useState(true);
  const [onlyUncategorized, setOnlyUncategorized] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const live = (accounts.data ?? []).filter((a) => !a.archivedAt);
  const account = accountId || live[0]?.id || "";

  function load() {
    if (!file || !account) return;
    preview.mutate(
      { accountId: account, fileName: file.name, content: file.content, encoding: file.encoding },
      {
        onSuccess: (res) => {
          setData(res);
          setInclude(Object.fromEntries(res.rows.map((r, i) => [i, !r.duplicate])));
          setCategory(Object.fromEntries(res.rows.map((r, i) => [i, r.categoryId ?? (r.newCategory ? NEW + r.newCategory : "")])));
          setMatch(Object.fromEntries(res.rows.map((r, i) => [i, r.matches.length === 1 ? r.matches[0]!.id : ""])));
          setTaught({});
        },
      },
    );
  }

  /** Categoria escolhida numa linha vale para todas as linhas com a mesma descrição. */
  function choose(index: number, value: string) {
    if (!data) return;
    const key = keyOf(data.rows[index]!);
    setCategory((state) => {
      const next = { ...state };
      data.rows.forEach((row, i) => {
        if (keyOf(row) === key) next[i] = value;
      });
      return next;
    });
    setTaught((state) => ({ ...state, [key]: value }));
  }

  function save() {
    if (!data) return;
    const rows = data.rows
      .map((row, i) => ({ row, i }))
      .filter(({ i }) => include[i])
      .map(({ row, i }) => {
        const chosen = category[i] ?? "";
        return {
          date: row.date,
          description: row.description,
          amount: row.amount,
          externalId: row.externalId,
          categoryId: chosen && !chosen.startsWith(NEW) ? chosen : null,
          newCategory: chosen.startsWith(NEW) ? chosen.slice(NEW.length) : null,
          status: row.status,
          notes: row.notes,
          matchId: match[i] || null,
        };
      });
    // Regras só para categorias existentes escolhidas aqui, com a descrição original como padrão.
    const rules = remember
      ? Object.entries(taught)
          .filter(([, value]) => value && !value.startsWith(NEW))
          .map(([key, value]) => ({ pattern: data.rows.find((row) => keyOf(row) === key)!.description.slice(0, 80), categoryId: value }))
          .filter((rule) => rule.pattern.trim().length >= 2)
      : [];
    commit.mutate({ accountId: account, fileName: file!.name, format: data.format, rows, rules }, { onSuccess: setResult });
  }

  const visible = useMemo(
    () => (data ? data.rows.map((row, i) => ({ row, i })).filter(({ i }) => !onlyUncategorized || !category[i]) : []),
    [data, onlyUncategorized, category],
  );
  const chosen = Object.values(include).filter(Boolean).length;
  const uncategorized = data ? data.rows.filter((_, i) => include[i] && !category[i] && !match[i]).length : 0;
  const creating = data
    ? [...new Set(data.rows.map((_, i) => i).filter((i) => include[i] && category[i]?.startsWith(NEW)).map((i) => category[i]!.slice(NEW.length)))]
    : [];

  function toggleSheet(sheet: string, value: boolean) {
    if (!data) return;
    setInclude((state) => {
      const next = { ...state };
      data.rows.forEach((row, i) => {
        if (row.sheet === sheet && !row.duplicate) next[i] = value;
      });
      return next;
    });
  }

  if (result) {
    return (
      <Modal title="Importação concluída" onClose={onClose} width={480}>
        <div className="flex flex-col gap-4">
          <p className="text-14 flex items-center gap-2">
            <CheckCircle2 size={18} aria-hidden className="text-up" />
            {result.created} lançamento{result.created === 1 ? "" : "s"} importado{result.created === 1 ? "" : "s"}.
          </p>
          <ul className="text-13 text-text-muted flex flex-col gap-1">
            {result.linked > 0 && <li>{result.linked} conciliado(s) com lançamentos que você já tinha.</li>}
            {result.skipped > 0 && <li>{result.skipped} já existia(m) e foi(ram) ignorado(s).</li>}
            {result.categoriesCreated > 0 && <li>{result.categoriesCreated} categoria(s) nova(s) criada(s).</li>}
            {result.rulesCreated > 0 && <li>{result.rulesCreated} regra(s) salva(s) para as próximas importações.</li>}
            <li>Errou? Desfaça a importação inteira em “Importações recentes”.</li>
          </ul>
          <button type="button" className={cn(PRIMARY, "self-end")} onClick={onClose}>
            Fechar
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="Importar lançamentos" onClose={onClose} width={data ? 1040 : 580}>
      {!data ? (
        <div className="flex flex-col gap-4">
          <p className="text-13 text-text-muted">
            Extrato do banco em <b className="text-text">OFX</b>, ou planilha <b className="text-text">.xlsx</b> ou <b className="text-text">.csv</b> no formato
            Hynor: uma linha por lançamento, com Data, Descrição e Valor (Tipo, Categoria, Situação e Observação são opcionais). Nada é gravado
            antes da conferência, e reimportar o mesmo arquivo não duplica nada.
          </p>
          <button
            type="button"
            className={cn(SECONDARY, "self-start")}
            disabled={template.isPending}
            onClick={() => template.mutate(undefined, { onSuccess: (res) => download(res.fileName, res.content) })}
          >
            <FileSpreadsheet size={16} aria-hidden />
            {template.isPending ? "Gerando…" : "Baixar modelo de planilha"}
          </button>
          <FormError error={template.error} />
          <Select label="Conta dos lançamentos" value={account} onChange={setAccountId} hint="Tudo do arquivo entra nesta conta.">
            {live.length === 0 && <option value="">Cadastre uma conta antes</option>}
            {live.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
          <label className="border-border hover:border-focus flex cursor-pointer flex-col items-center gap-2 rounded-[20px] border border-dashed px-6 py-8 text-center">
            <FileUp size={22} aria-hidden className="text-text-muted" />
            <span className="text-14">{file ? file.name : "Escolher arquivo .xlsx, .csv ou .ofx"}</span>
            <input
              type="file"
              accept=".xlsx,.csv,.txt,.ofx"
              className="sr-only"
              onChange={async (e) => {
                const picked = e.target.files?.[0];
                if (!picked) return;
                const buffer = await picked.arrayBuffer();
                if (/\.xlsx$/i.test(picked.name)) {
                  setFile({ name: picked.name, content: toBase64(buffer), encoding: "base64" });
                  return;
                }
                // Bancos brasileiros ainda exportam em Latin-1: se o UTF-8 falhar, tenta ele.
                let content = new TextDecoder("utf-8", { fatal: false }).decode(buffer);
                if (content.includes("\uFFFD")) content = new TextDecoder("windows-1252").decode(buffer);
                setFile({ name: picked.name, content, encoding: "text" });
              }}
            />
          </label>
          <FormError error={preview.error} />
          <button type="button" className={cn(PRIMARY, "self-end")} disabled={!file || !account || preview.isPending} onClick={load}>
            {preview.isPending ? "Lendo…" : "Conferir"}
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {data.sheets.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {data.sheets.map((sheet) => {
                const indexes = data.rows.map((row, i) => (row.sheet === sheet.name ? i : -1)).filter((i) => i >= 0);
                const on = indexes.some((i) => include[i]);
                return (
                  <label key={sheet.name} className={cn("text-12 border-border flex cursor-pointer items-center gap-2 rounded-[14px] border px-3 py-1.5", on ? "bg-surface" : "opacity-60")}>
                    <input type="checkbox" className="accent-[var(--color-up)]" checked={on} onChange={(e) => toggleSheet(sheet.name, e.target.checked)} />
                    <span className="font-medium">{sheet.name}</span>
                    <span className="text-text-muted tabular-nums">{sheet.rows}</span>
                    <Money value={sheet.income} signed="in" />
                    <Money value={sheet.expense} signed="out" />
                  </label>
                );
              })}
            </div>
          )}

          {data.errors.length > 0 && (
            <details className="text-13 text-warn">
              <summary className="cursor-pointer">
                {data.errors.length} linha{data.errors.length === 1 ? "" : "s"} não {data.errors.length === 1 ? "pôde" : "puderam"} ser lida{data.errors.length === 1 ? "" : "s"}
              </summary>
              <ul className="mt-1">
                {data.errors.slice(0, 30).map((e) => (
                  <li key={e}>{e}</li>
                ))}
                {data.errors.length > 30 && <li>… e mais {data.errors.length - 30}.</li>}
              </ul>
            </details>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-13 text-text-muted">
              {chosen} de {data.rows.length} selecionado{chosen === 1 ? "" : "s"}
              {uncategorized > 0 && ` · ${uncategorized} sem categoria`}
            </p>
            <button type="button" className={GHOST} onClick={() => setOnlyUncategorized(!onlyUncategorized)} aria-pressed={onlyUncategorized}>
              {onlyUncategorized ? "Mostrar todos" : "Só os sem categoria"}
            </button>
          </div>

          <div className="max-h-[50dvh] overflow-auto">
            <table className="text-13 w-full min-w-[860px]">
              <thead className="bg-surface sticky top-0 z-10">
                <tr className="text-text-muted text-left">
                  <th className="w-8 py-2 font-normal" />
                  <th className="py-2 font-normal">Data</th>
                  <th className="py-2 font-normal">Descrição</th>
                  <th className="py-2 font-normal">Categoria</th>
                  <th className="py-2 font-normal">Correspondência</th>
                  <th className="py-2 text-right font-normal">Valor</th>
                </tr>
              </thead>
              <tbody>
                {visible.map(({ row, i }) => (
                  <tr key={`${row.externalId}-${i}`} className={cn("border-border border-t align-top", !include[i] && "opacity-50")}>
                    <td className="py-2">
                      <input type="checkbox" aria-label={`Importar ${row.description}`} className="accent-[var(--color-up)]" checked={Boolean(include[i])} onChange={(e) => setInclude((s) => ({ ...s, [i]: e.target.checked }))} />
                    </td>
                    <td className="py-2 whitespace-nowrap tabular-nums">{brDate(row.date)}</td>
                    <td className="py-2 pe-2">
                      <span className="block max-w-[260px] truncate">{row.description}</span>
                      <span className="mt-0.5 flex flex-wrap gap-1">
                        {row.sheet && data.sheets.length > 1 && <Badge>{row.sheet}</Badge>}
                        {row.duplicate && <Badge tone="warn">já importado</Badge>}
                        {row.status === "pending" && <Badge tone="warn">pendente</Badge>}
                      </span>
                      {row.notes && <span className="text-12 text-text-muted block max-w-[260px] truncate">{row.notes}</span>}
                    </td>
                    <td className="py-2 pe-2">
                      <select aria-label="Categoria" className={cn(FIELD, "h-9")} value={category[i] ?? ""} onChange={(e) => choose(i, e.target.value)} disabled={Boolean(match[i])}>
                        {row.newCategory && <option value={NEW + row.newCategory}>Criar “{row.newCategory}”</option>}
                        <CategoryOptions categories={categories.data ?? []} kind={row.kind} />
                      </select>
                      {row.categorySource && category[i] === row.categoryId && <span className="text-12 text-text-muted mt-0.5 block">{SOURCE_LABEL[row.categorySource]}</span>}
                    </td>
                    <td className="py-2 pe-2">
                      {row.matches.length > 0 ? (
                        <select aria-label="Correspondência" className={cn(FIELD, "h-9")} value={match[i] ?? ""} onChange={(e) => setMatch((s) => ({ ...s, [i]: e.target.value }))}>
                          <option value="">Lançamento novo</option>
                          {row.matches.map((m) => (
                            <option key={m.id} value={m.id}>
                              Conciliar com “{m.description}” ({brDate(m.date).slice(0, 5)})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-text-muted">—</span>
                      )}
                    </td>
                    <td className="py-2 text-right">
                      <Money value={row.value} signed={row.kind === "income" ? "in" : "out"} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-2">
            <Check
              label="Lembrar as categorias que escolhi"
              description="Cria uma regra por descrição: na próxima importação, elas já vêm categorizadas."
              checked={remember}
              onChange={setRemember}
            />
            {creating.length > 0 && (
              <p className="text-13 text-text-muted">
                Categorias novas que serão criadas: {creating.slice(0, 8).join(", ")}
                {creating.length > 8 ? ` e mais ${creating.length - 8}` : ""}.
              </p>
            )}
          </div>
          <FormError error={commit.error} />
          <div className="flex items-center justify-between gap-3">
            <button type="button" className={SECONDARY} onClick={() => setData(null)}>
              Voltar
            </button>
            <button type="button" className={PRIMARY} disabled={chosen === 0 || commit.isPending} onClick={save}>
              {commit.isPending ? "Importando…" : `Importar ${chosen} lançamento${chosen === 1 ? "" : "s"}`}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

export function ImportAction() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={HEADER_ACTION} onClick={() => setOpen(true)} aria-label="Importar lançamentos">
        <span className="max-lg:sr-only">Importar</span>
        <FileUp size={18} strokeWidth={2} aria-hidden />
      </button>
      {open && <ImportModal onClose={() => setOpen(false)} />}
    </>
  );
}
