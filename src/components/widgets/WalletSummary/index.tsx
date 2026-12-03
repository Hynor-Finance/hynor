"use client";

import { Plus } from "lucide-react";
import { useState } from "react";

import { Card } from "@/components/ui/Card";
import { AddEntryModal } from "@/components/widgets/PositionsTable/AddEntryModal";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/StatusState";
import { SignedCurrency, Variation } from "@/components/ui/Variation";
import { useMarketStatus, useWallet } from "@/hooks/queries";
import { cn } from "@/lib/cn";
import { formatCurrency, formatRelativeDateTime } from "@/lib/format";
import type { Wallet } from "@/types/domain";

function SummarySkeleton() {
  return (
    <div className="flex flex-1 flex-col gap-5">
      <Skeleton className="h-9 w-3/4 rounded-2xl" />
      <Skeleton className="h-3 w-32 rounded-full" />
      <div className="flex flex-1 flex-col justify-center gap-4">
        {[0, 1, 2].map((row) => (
          <div key={row} className="flex items-center justify-between gap-3">
            <Skeleton className="h-3.5 w-28 rounded-full" />
            <Skeleton className="h-3.5 w-24 rounded-full" />
          </div>
        ))}
      </div>
      <Skeleton className="h-11 w-full rounded-full" />
    </div>
  );
}

/**
 * De onde vêm os preços. Quem olha o patrimônio precisa saber se é a cotação
 * de agora ou o preço que digitou meses atrás — e quais ativos ficaram de fora.
 */
function PriceNote({ wallet }: { wallet: Wallet }) {
  const status = useMarketStatus();
  if (wallet.positions.length === 0) return null;

  const unquoted = wallet.positions
    .filter((position) => position.priceSource !== "quote")
    .map((position) => position.symbol);
  const updated = status.data?.updatedAt ? formatRelativeDateTime(status.data.updatedAt) : null;

  let text: string;
  if (status.data && !status.data.enabled) {
    text = "Cotações desligadas nesta instalação: cada ativo vale o último preço lançado.";
  } else if (wallet.priceSource === "last-trade") {
    text = "Avaliado pelo último preço lançado de cada ativo. As cotações aparecem após a próxima atualização.";
  } else {
    const list = unquoted.length > 3 ? `${unquoted.slice(0, 3).join(", ")} e mais ${unquoted.length - 3}` : unquoted.join(", ");
    text =
      (updated ? `Cotações atualizadas ${updated.startsWith("Hoje") || updated.startsWith("Ontem") ? updated.toLowerCase() : `em ${updated}`}.` : "Avaliado por cotações.") +
      (unquoted.length ? ` Sem cotação gratuita, pelo último preço lançado: ${list}.` : "");
  }
  return <p className="text-12 text-text-muted mt-4">{text}</p>;
}

/**
 * Resumo da carteira.
 *
 * Mesma anatomia do card de portfolio do painel — valor grande, pill de
 * variacao alinhada ao topo dele, e uma acao ao pe. A diferenca esta no meio:
 * la vai a quebra por classe, aqui vai a conta que a classe nao mostra —
 * quanto custou, quanto rende o que ficou e quanto rendeu o que ja foi vendido.
 */
export function WalletSummary({ className }: { className?: string }) {
  const query = useWallet();
  /** Sem preset: aqui o lançamento começa em branco, escolhendo classe e ativo. */
  const [adding, setAdding] = useState(false);

  return (
    <Card className={cn("flex flex-col", className)}>
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 className="text-16 font-medium">Patrimônio investido</h2>
      </div>

      {query.isPending ? (
        <SummarySkeleton />
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : (
        <>
          <div className="flex items-start justify-between gap-3">
            <p data-sensitive className="text-34 font-semibold">
              {formatCurrency(query.data.totalValue)}
            </p>
            <Variation value={query.data.profitPercent} tone="tinted" className="mt-1" />
          </div>
          <p className="text-12 text-text-muted mt-1">Resultado desde o primeiro aporte</p>

          <dl className="mt-5 flex flex-1 flex-col justify-center gap-4">
            {/*
              `<dl>` e nao uma lista de `<div>`: sao pares rotulo/valor, e o
              leitor de tela anuncia "Custo total, 227.255,60" em vez de dois
              fragmentos soltos na mesma linha.
            */}
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-13 text-text-muted">Custo total</dt>
              <dd data-sensitive className="text-14">
                {formatCurrency(query.data.investedValue)}
              </dd>
            </div>

            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-13 text-text-muted">Resultado não realizado</dt>
              <dd>
                <SignedCurrency value={query.data.profit} />
              </dd>
            </div>

            {query.data.priceSource !== "last-trade" && query.data.dailyChange !== undefined && (
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-13 text-text-muted">Variação do dia</dt>
                <dd className="flex items-baseline gap-2">
                  <SignedCurrency value={query.data.dailyChange} />
                  <Variation value={query.data.dailyChangePercent ?? 0} />
                </dd>
              </div>
            )}

            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-13 text-text-muted">Resultado realizado</dt>
              <dd>
                <SignedCurrency value={query.data.realizedProfit} />
              </dd>
            </div>

            {/* Sem controle de caixa, a linha some — "R$ 0,00" seria mentira. */}
            {query.data.cash !== null && (
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-13 text-text-muted">Disponível em caixa</dt>
                <dd data-sensitive className="text-14">
                  {formatCurrency(query.data.cash)}
                </dd>
              </div>
            )}
          </dl>

          <PriceNote wallet={query.data} />

          <button
            type="button"
            onClick={() => setAdding(true)}
            className="text-13 border-border bg-surface-sunken hover:border-focus mt-5 flex h-11 items-center justify-center gap-1.5 rounded-full border font-medium press"
          >
            <Plus size={16} strokeWidth={2} aria-hidden />
            Adicionar lançamento
          </button>

          <AddEntryModal open={adding} onClose={() => setAdding(false)} />
        </>
      )}
    </Card>
  );
}
