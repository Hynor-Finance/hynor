"use client";

import { Check, Download, HandCoins, LoaderCircle, PieChart, Receipt, type LucideIcon } from "lucide-react";
import { useState } from "react";

import { Card } from "@/components/ui/Card";
import { useExportSources } from "@/hooks/queries";
import { labelOf } from "@/lib/asset-classes";
import { cn } from "@/lib/cn";
import { dividendsCsv, positionsCsv, transactionsCsv } from "@/lib/csv-export";

type Sources = ReturnType<typeof useExportSources>;

type Report = {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
  /** Nome do arquivo sem data nem extensão. */
  file: string;
  build: (sources: Sources) => Promise<string>;
};

const REPORTS: Report[] = [
  {
    id: "extrato",
    title: "Extrato de operações",
    description: "Todas as compras, vendas e desdobramentos, com preço e taxas.",
    icon: Receipt,
    file: "extrato-de-operacoes",
    build: async (sources) => transactionsCsv((await sources.history()).transactions, labelOf),
  },
  {
    id: "posicao",
    title: "Posição consolidada",
    description: "Quantidade, preço médio, valor de mercado e resultado de hoje.",
    icon: PieChart,
    file: "posicao-consolidada",
    build: async (sources) => positionsCsv((await sources.wallet()).positions, labelOf),
  },
  {
    id: "proventos",
    title: "Proventos",
    description: "Dividendos, JCP e rendimentos dos últimos doze meses, com IR retido.",
    icon: HandCoins,
    file: "proventos",
    build: async (sources) => dividendsCsv((await sources.dividends()).payments),
  },
];

type Status = "idle" | "working" | "done" | "error";

/** Hoje em `AAAA-MM-DD`, no fuso do usuário. */
function stamp(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function save(filename: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  // Um tique depois: alguns navegadores ainda leem a URL depois do clique.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/**
 * Relatórios para baixar.
 *
 * Cada arquivo é montado na hora, no navegador, a partir dos mesmos dados que
 * as telas mostram — nada sai do seu servidor. CSV no formato do Excel em
 * português, que abre direto com acento e vírgula decimal.
 */
export function ReportsList({ className }: { className?: string }) {
  const sources = useExportSources();
  const [status, setStatus] = useState<Record<string, Status>>({});

  async function download(report: Report) {
    setStatus((current) => ({ ...current, [report.id]: "working" }));
    try {
      save(`${report.file}-${stamp()}.csv`, await report.build(sources));
      setStatus((current) => ({ ...current, [report.id]: "done" }));
      setTimeout(() => setStatus((current) => ({ ...current, [report.id]: "idle" })), 2_000);
    } catch {
      setStatus((current) => ({ ...current, [report.id]: "error" }));
    }
  }

  return (
    <Card className={cn("flex flex-col", className)}>
      <h2 className="text-16 mb-4 font-medium">Relatórios</h2>

      <ul className="flex flex-1 flex-col justify-between gap-4">
        {REPORTS.map((report) => {
          const state = status[report.id] ?? "idle";

          return (
            <li key={report.id} className="flex items-center gap-3">
              <span
                aria-hidden
                className="bg-surface-sunken text-text-muted grid size-9 shrink-0 place-items-center rounded-full"
              >
                <report.icon size={16} strokeWidth={1.75} />
              </span>

              <div className="min-w-0 flex-1">
                <p className="text-14 truncate font-medium">{report.title}</p>
                <p className={cn("text-13 truncate", state === "error" ? "text-down" : "text-text-muted")} aria-live="polite">
                  {state === "error" ? "Não foi possível gerar o arquivo. Tente de novo." : report.description}
                </p>
              </div>

              <span className="text-12 text-text-muted hidden shrink-0 uppercase sm:block">csv</span>

              <button
                type="button"
                onClick={() => void download(report)}
                disabled={state === "working"}
                aria-label={`Baixar ${report.title} em CSV`}
                className="text-13 border-border bg-surface-sunken hover:border-focus press flex h-9 w-[104px] shrink-0 items-center justify-center gap-1.5 rounded-full border font-medium disabled:opacity-60 max-sm:w-9"
              >
                {state === "working" ? (
                  <LoaderCircle size={16} strokeWidth={2} aria-hidden className="animate-spin" />
                ) : state === "done" ? (
                  <Check size={16} strokeWidth={2.5} aria-hidden className="text-up" />
                ) : (
                  <Download size={16} strokeWidth={2} aria-hidden />
                )}
                <span className="max-sm:sr-only">
                  {state === "working" ? "Gerando" : state === "done" ? "Baixado" : "Baixar"}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
