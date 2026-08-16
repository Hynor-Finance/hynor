"use client";

import { Download, FileSpreadsheet, FileText, Table2, type LucideIcon } from "lucide-react";

import { Skeleton } from "@/components/ui/Skeleton";
import { Widget } from "@/components/ui/Widget";
import { useReports } from "@/hooks/queries";
import type { ReportFile, ReportFormat } from "@/types/domain";

/** Um ícone por formato: o glifo diz o que o rótulo repetiria. */
const FORMAT_ICON: Record<ReportFormat, LucideIcon> = {
  pdf: FileText,
  csv: Table2,
  xlsx: FileSpreadsheet,
};

function ReportsSkeleton() {
  return (
    <ul className="flex flex-1 flex-col justify-between">
      {[0, 1, 2, 3].map((row) => (
        <li key={row} className="flex items-center gap-3">
          <Skeleton className="size-9 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-3.5 w-40 rounded-full" />
            <Skeleton className="h-3 w-56 rounded-full" />
          </div>
          <Skeleton className="h-9 w-24 shrink-0 rounded-full" />
        </li>
      ))}
    </ul>
  );
}

/**
 * Relatorios disponiveis para baixar.
 *
 * O botao ainda nao baixa nada — como "Adicionar widget" e os outros lugares
 * do produto onde a tela seguinte nao existe. O formato e o tamanho ficam
 * visiveis de proposito: sao o que decide se vale abrir agora ou depois.
 */
export function ReportsList({ className }: { className?: string }) {
  const query = useReports();

  return (
    <Widget<ReportFile[]>
      title="Relatórios"
      query={query}
      skeleton={<ReportsSkeleton />}
      className={className}
    >
      {(reports) => (
        <ul className="flex flex-1 flex-col justify-between gap-4">
          {reports.map((report) => {
            const Icon = FORMAT_ICON[report.format];

            return (
              <li key={report.id} className="flex items-center gap-3">
                <span
                  aria-hidden
                  className="bg-surface-sunken text-text-muted grid size-9 shrink-0 place-items-center rounded-full"
                >
                  <Icon size={16} strokeWidth={1.75} />
                </span>

                <div className="min-w-0 flex-1">
                  <p className="text-14 truncate font-medium">{report.title}</p>
                  <p className="text-13 text-text-muted truncate">{report.description}</p>
                </div>

                <span className="text-12 text-text-muted hidden shrink-0 text-right sm:block">
                  {report.period}
                  <span className="block uppercase">
                    {report.format} · {report.size}
                  </span>
                </span>

                <button
                  type="button"
                  aria-label={`Baixar ${report.title} em ${report.format.toUpperCase()}`}
                  className="text-13 border-border bg-surface-sunken hover:border-focus flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-4 font-medium transition-colors"
                >
                  <Download size={16} strokeWidth={2} aria-hidden />
                  <span className="max-sm:sr-only">Baixar</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Widget>
  );
}
