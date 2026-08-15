"use client";

import { Wallet as WalletIcon } from "lucide-react";

import { ASSET_COLOR } from "@/components/ui/Allocation";
import { Avatar } from "@/components/ui/Avatar";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/StatusState";
import { SignedCurrency, Variation } from "@/components/ui/Variation";
import { Widget, WidgetLink } from "@/components/ui/Widget";
import { useWallet } from "@/hooks/queries";
import { formatCurrency, formatQuantity, formatShare } from "@/lib/format";
import type { Position, Wallet } from "@/types/domain";

/** Cripto precisa de casas; ação e cota, não. */
function quantityOf(position: Position) {
  return formatQuantity(position.quantity, position.assetClass === "crypto" ? 8 : 0);
}

function PositionsSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      {[0, 1, 2, 3, 4, 5, 6, 7].map((row) => (
        <div key={row} className="flex items-center gap-4">
          <Skeleton className="size-8 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className="h-3.5 w-24 rounded-full" />
            <Skeleton className="h-3 w-32 rounded-full" />
          </div>
          {[0, 1, 2, 3, 4].map((cell) => (
            <Skeleton key={cell} className="h-3.5 w-20 shrink-0 rounded-full max-lg:hidden" />
          ))}
          <Skeleton className="h-3.5 w-24 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );
}

/** Cabeçalho de coluna numérica: alinhado à direita, como os valores abaixo. */
const NUMERIC = "text-12 text-text-muted py-2 pl-4 text-right font-normal whitespace-nowrap";

export function PositionsTable({ className }: { className?: string }) {
  const query = useWallet();

  return (
    <Widget<Wallet>
      title="Seus ativos"
      action={<WidgetLink href="/historico">Ver histórico</WidgetLink>}
      query={query}
      skeleton={<PositionsSkeleton />}
      className={className}
    >
      {(wallet) =>
        wallet.positions.length === 0 ? (
          <EmptyState
            icon={WalletIcon}
            title="Nenhuma posição ainda"
            description="Quando você fizer o primeiro aporte, seus ativos aparecem aqui com custo e resultado."
          />
        ) : (
          /*
            Rolagem horizontal em vez de compressão: com sete colunas de
            números, apertar a tabela quebra "R$ 249.196,00" no meio e destrói
            a leitura da coluna. `-mx-1 px-1` dá folga para o contorno de foco
            das linhas não ser cortado pela rolagem.
          */
          <div className="-mx-1 overflow-x-auto px-1">
            <table className="w-full min-w-[780px] border-collapse text-left">
              <caption className="sr-only">
                Posições da carteira, com quantidade, preço médio, cotação, valor, resultado não
                realizado e participação no total.
              </caption>

              <thead>
                <tr className="border-border border-b">
                  <th scope="col" className="text-12 text-text-muted py-2 font-normal">
                    Ativo
                  </th>
                  <th scope="col" className={NUMERIC}>
                    Quantidade
                  </th>
                  <th scope="col" className={NUMERIC}>
                    Preço médio
                  </th>
                  <th scope="col" className={NUMERIC}>
                    Cotação
                  </th>
                  <th scope="col" className={NUMERIC}>
                    Valor
                  </th>
                  <th scope="col" className={NUMERIC}>
                    Resultado
                  </th>
                  <th scope="col" className={NUMERIC}>
                    Participação
                  </th>
                </tr>
              </thead>

              <tbody>
                {wallet.positions.map((position) => (
                  <tr key={position.id} className="border-border border-b last:border-b-0">
                    <th scope="row" className="py-3 pr-4 font-normal">
                      <span className="flex items-center gap-3">
                        <Avatar>{position.avatar}</Avatar>
                        <span className="min-w-0">
                          <span className="text-14 flex items-center gap-2 font-medium">
                            {/*
                              A bolinha repete a cor da classe usada na barra de
                              alocação — é o que liga uma linha da tabela à
                              fatia correspondente sem precisar de outra coluna.
                            */}
                            <span
                              aria-hidden
                              className={`size-2 shrink-0 rounded-full ${ASSET_COLOR[position.assetClass]}`}
                            />
                            {position.symbol}
                          </span>
                          <span className="text-13 text-text-muted block truncate">
                            {position.name}
                          </span>
                        </span>
                      </span>
                    </th>

                    <td data-sensitive className="text-14 py-3 pl-4 text-right whitespace-nowrap">
                      {quantityOf(position)}
                    </td>
                    <td data-sensitive className="text-14 py-3 pl-4 text-right whitespace-nowrap">
                      {formatCurrency(position.averagePrice)}
                    </td>
                    <td className="text-14 py-3 pl-4 text-right whitespace-nowrap">
                      {/* Cotação é preço público de mercado: não leva `data-sensitive`. */}
                      {formatCurrency(position.lastPrice)}
                    </td>
                    <td
                      data-sensitive
                      className="text-14 py-3 pl-4 text-right font-medium whitespace-nowrap"
                    >
                      {formatCurrency(position.value)}
                    </td>
                    <td className="py-3 pl-4 text-right whitespace-nowrap">
                      <span className="flex flex-col items-end">
                        <SignedCurrency value={position.profit} />
                        <Variation value={position.profitPercent} />
                      </span>
                    </td>
                    <td data-sensitive className="text-14 py-3 pl-4 text-right whitespace-nowrap">
                      {formatShare(position.share, 1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      }
    </Widget>
  );
}
