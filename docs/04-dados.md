# 04 — Camada de dados

## Princípio de isolamento

Nenhum componente importa mock diretamente. Todos consomem hooks do TanStack Query
com chaves centralizadas. A migração para a API real na fase 2 deve alterar
**apenas** as funções de busca em `lib/api/`, deixando a interface intacta.

```
componente → hook (useMarketSentiment) → queryFn (lib/api/sentiment.ts) → mock | HTTP
```

Se um componente souber de onde o dado veio, a fase 2 vira refatoração ampla em vez
de troca de arquivo.

## Chaves de query

Centralizadas em `lib/query-keys.ts`:

```ts
export const queryKeys = {
  sentiment: ['sentiment'] as const,
  performance: (range: Range) => ['performance', range] as const,
  portfolio: ['portfolio'] as const,
  allocation: ['portfolio', 'allocation'] as const,
  tradingActivity: (months: number) => ['trading-activity', months] as const,
  marketHighlights: ['market', 'highlights'] as const,
  recentActivity: (limit: number) => ['activity', 'recent', limit] as const,
} as const
```

## Contrato de resposta

Envelope com `data` e `meta`:

```ts
type Envelope<T> = {
  data: T
  meta: { requestId: string; generatedAt: string; [k: string]: unknown }
}
```

Erros seguem **RFC 7807**:

```ts
type ProblemDetails = {
  type: string      // URI do tipo de erro
  title: string     // resumo legível
  status: number    // código HTTP
  detail: string    // descrição específica desta ocorrência
  instance: string  // URI da ocorrência
}
```

Na fase 1 os mocks retornam o mesmo envelope, com latência artificial de 300–800ms
para que os skeletons sejam realmente exercitados durante o desenvolvimento.

---

# Fase 2 — Back-end NestJS

Não implementar antes da fase 1 estar fechada, mas modelar o front sabendo destas
regras.

## Fonte da verdade

**Transações são a única fonte da verdade.** Posições e snapshots são derivações
recalculáveis de forma **idempotente** — reprocessar o histórico inteiro precisa
produzir exatamente o mesmo estado.

## Tipos numéricos

Todo valor monetário é `numeric` — **nunca** ponto flutuante.

| Grandeza | Tipo |
| --- | --- |
| Valores monetários | `numeric(18, 2)` |
| Preços unitários | `numeric(18, 6)` |
| Quantidades | `numeric(24, 8)` |

As 8 casas de quantidade são indispensáveis para criptomoedas.

Timestamps são sempre `timestamptz` em **UTC**. Conversão de fuso só na apresentação.

## Regras de posição

- **Compra** altera o preço médio pela razão entre custo total e quantidade.
- **Venda** reduz quantidade e custo proporcional, registrando resultado realizado,
  mas **jamais altera o preço médio**.

Essa assimetria é o erro mais comum em sistemas de carteira. Teste-a explicitamente.

## Métricas

| Métrica | Cálculo |
| --- | --- |
| Performance | Retorno ponderado pelo tempo (TWR) |
| Retorno do investidor | XIRR estendida, resolvida por Newton-Raphson |
| Drawdown máximo | `min(patrimônio corrente / máximo histórico)` |
| Volatilidade anualizada | `desvio padrão dos retornos diários × √252` |

## Jobs

**Snapshots diários** — gerados às **18:30** no fuso `America/Sao_Paulo`, apenas em
dias úteis da B3 (requer calendário de feriados, não só dia de semana).

**Cotações** — workers **BullMQ** a cada **2 minutos** em horário de mercado, com
cache **Redis** de 60 segundos.

| Fonte | Cobertura |
| --- | --- |
| brapi | Ativos brasileiros |
| CoinGecko | Cripto |
| Yahoo Finance / Alpha Vantage | Índices externos |
| SGS — Banco Central | CDI, Selic, IPCA, dólar |

## Layout persistido

Coluna `layout` em **JSONB** na tabela de usuário, sincronizada com o
`layout-store` do front. O formato é o mesmo array de ids usado no `localStorage`,
o que permite migrar sem transformação.
