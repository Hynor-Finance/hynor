# 04 — Camada de dados

## Princípio de isolamento

Nenhum componente busca dado nem importa conteúdo diretamente. Todos consomem hooks do TanStack Query
com chaves centralizadas. A migração para a API real na fase 2 deve alterar
**apenas** as funções de busca em `lib/api/`, deixando a interface intacta.

```
componente → hook (useMarketSentiment) → queryFn (lib/api/sentiment.ts) → HTTP | src/content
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

Na fase 1 os mocks devolviam o mesmo envelope; desde a etapa 8 da fase 2 não há mock.

---

# Fase 2 — Back-end NestJS

Em andamento, em `api/`. Etapa 1 (login, 2FA, Postgres, Docker Compose), etapa 2
(carteira real) e etapa 3 (cotações, CDI/Ibovespa, TWR e TIR) prontas — ver
`10-self-hosting.md`.

**Sem mock.** `lib/api/transport.ts` manda toda leitura e escrita para a API. O que
não é dado de conta nem de mercado — o glossário e os modelos de distribuição — vem de
`src/content/`, versionado no repositório, pelas mesmas funções de busca e hooks.

## Fonte da verdade

**Transações são a única fonte da verdade.** Posições e snapshots são derivações
recalculáveis de forma **idempotente** — reprocessar o histórico inteiro precisa
produzir exatamente o mesmo estado.

Na API isso é literal: as tabelas são `assets`, `entries` (compra, venda,
desdobramento) e `imports`; não existe tabela de posição. Cada leitura refaz o
histórico em `api/src/portfolio/ledger.ts`, um módulo puro em ponto fixo com
`BigInt`. Toda escrita — lançar, excluir, importar, desfazer — refaz o histórico
**depois** de gravar, dentro da transação, sob um advisory lock por usuário: se
alguma venda ficar maior que a posição na data dela, tudo volta e a API responde
409 dizendo qual venda, de quê, em que data e quanto havia. Duas vendas
simultâneas que juntas estouram a posição não passam (verificado).

Cada posição é avaliada pelo **fechamento mais recente da fonte**
(`priceSource: "quote"`) — salvo quando o último lançamento é mais novo que a
cotação, ou o ativo não tem fonte (Tesouro, renda fixa, fundos): aí vale o
**último preço lançado** (`"last-trade"`, com `priceDate`). A carteira diz
`priceSource: "quotes" | "mixed" | "last-trade"`. A variação do dia compara com o
fechamento anterior da fonte; preço digitado não tem "ontem" e varia 0. `cash`
vem `null` — a interface esconde a linha em vez de mostrar R$ 0,00.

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

Um detalhe que o teste de ponta a ponta pegou: arredondar para o centavo o custo
tirado por cada venda já basta para mexer no preço médio (7.004,90 por 200 →
35,0245; vender 50 tira 1.751,225, e 1.751,23 deixaria 35,024467). Por isso o
ledger carrega custo e resultado na escala exata de quantidade × preço (14 casas)
e só arredonda para centavos na saída. A compra entra pelo que foi pago, em
centavos, como na nota de corretagem.

- **Desdobramento / grupamento** (`from` → `to`): quantidade × `to/from`,
  arredondada para baixo (a fração que some num grupamento é vendida pela
  corretora, e essa venda é outro lançamento); custo intacto.
- **Mesmo dia:** desdobramento primeiro (negócios do dia já são pós-evento), depois
  compras, depois vendas — um day trade lançado venda-primeiro ainda fecha em zero.
- **Ticker** em maiúsculas, e o sufixo do fracionário cai (`PETR4F` → `PETR4`).

## Importação de CSV

`api/src/portfolio/csv.ts`, puro e testado. Acha as colunas pelo nome — em
português ou inglês, com ou sem acento —, então o extrato de negociação da Área do
Investidor da B3 entra como foi baixado, e uma planilha feita à mão também. Aceita
`;`, `,` ou tab; `1.234,56` e `1,234.56`; `DD/MM/AAAA` e `AAAA-MM-DD`; sem coluna
de tipo, quantidade negativa é venda. O front lê UTF-8 e, se falhar, Windows-1252
(o padrão do Excel brasileiro).

Fluxo: **prévia** (nada gravado; linhas com erro listadas por número de linha;
classe sugerida para cada ticker novo, editável), **gravação** (tudo ou nada, mesma
função da prévia) e **desfazer** (apaga a importação inteira e os ativos que só
existiam nela). Linha idêntica a um lançamento já gravado — mesmo ativo, data,
tipo, quantidade e preço — é marcada como duplicada e não entra de novo.

## Métricas

| Métrica | Cálculo |
| --- | --- |
| Performance | Retorno ponderado pelo tempo (TWR), encadeado dia a dia: `(V_t + vendas_t) / (V_{t−1} + compras_t) − 1`. Aporte não é ganho |
| Retorno do investidor | TIR (XIRR) sobre compras, vendas e o valor final; resolvida no período e anualizada só com período ≥ 1 ano |
| CDI | `Π(1 + taxa diária/100)` sobre os dias úteis do período (SGS 12) |
| Ibovespa | Razão entre o fechamento do fim e o da base (`^BVSP`) |
| % do CDI | `TWR / CDI`; omitido com CDI do período abaixo de 0,1 p.p. |

Implementação em `api/src/portfolio/performance.ts` (puro, testado). Períodos da
comparação: mês, ano, 12 meses e desde o primeiro lançamento; a base é o fim do
dia anterior ao período, nunca antes do primeiro lançamento.
| Drawdown máximo | `min(patrimônio corrente / máximo histórico)` |
| Volatilidade anualizada | `desvio padrão dos retornos diários × √252` |

## Jobs

**Snapshots diários** — gerados às **18:30** no fuso `America/Sao_Paulo`, apenas em
dias úteis da B3 (requer calendário de feriados, não só dia de semana).

**Cotações** — fechamentos diários sincronizados a cada **5 minutos** no pregão da
B3 (9h45–18h45, dias úteis) e a cada **30 minutos** fora dele; um lançamento novo
dispara uma sincronização em segundos. Os gráficos de 1D e 7D buscam candles de
5 e 30 minutos na hora, com cache de 2 minutos. Tudo fica em `market_series`,
`market_quotes` e `market_splits`, **compartilhadas entre usuários** — cotação é
dado público.

**Só fontes gratuitas e sem chave** (decisão de 2026-12-02). Numa instalação
self-hosted, cada pessoa teria de criar conta e colar token em cada serviço pago
ou com chave — e uma chave compartilhada no repositório seria um segredo público.

| Fonte | Cobertura | Observação |
| --- | --- | --- |
| Yahoo Finance | Ações, FIIs, ETFs e BDRs da B3 (`PETR4.SA`), Ibovespa (`^BVSP`), ativos dos EUA | Não oficial: a integração precisa tolerar falha e manter a última cotação |
| CoinGecko (API pública) | Cripto, já em reais | Limite baixo por IP (chamadas espaçadas em 6,5 s); histórico público de no máximo 365 dias |
| SGS — Banco Central | CDI (série 12), dólar PTAX (série 1) | Oficial; séries diárias pedidas em janelas de até 10 anos |
| Tesouro Transparente | Preços e taxas do Tesouro Direto | **Ainda não integrado**: títulos ficam no último preço lançado |

Fora: brapi (sem token cobre só quatro tickers) e Alpha Vantage (exige chave).

**Agendador: timers dentro do próprio processo da API** (decisão da etapa 3).
BullMQ exigiria Redis e pg-boss uma dependência, ambos para coordenar workers que
não existem: a instalação tem um processo só. Execuções sobrepostas são fundidas
em memória.

**Preços sem ajuste de desdobramento.** O `close` do Yahoo já vem dividido por
todo desdobramento posterior (Apple fechou a 499,23 em 2020-08-28; o gráfico diz
124,81). Como desdobramento aqui é um lançamento, a quantidade antes dele é a
antiga — então o preço guardado é o negociado de fato: o `close` multiplicado de
volta pelos desdobramentos seguintes. Um desdobramento que a fonte informa e que
não foi lançado aparece como aviso na linha do ativo (`pendingSplit`).

**Ativos em dólar** são convertidos pela PTAX do dia (do dia útil anterior, se
faltar). Os lançamentos são sempre em reais.

**Limitações conhecidas:** cripto comprada há mais de 365 dias usa o preço lançado
até onde a CoinGecko alcança; Tesouro, renda fixa e fundos não têm cotação;
ticker que a fonte não conhece (`unavailable`) é tentado de novo uma vez por dia.

**Formulário de lançamento.** `GET /market/search?q=` sugere ativos enquanto se
digita (busca do Yahoo: ticker **ou nome**, "itausa" acha `ITSA4`), já com a
classe da carteira — o nome decide se um `…11` é FII, ETF ou unit — e ordenados
para quem investe no Brasil: ticker exato, B3, cripto, EUA. `GET /market/price`
devolve o fechamento da data escolhida (ou do último pregão antes dela), em reais;
o campo de preço vem preenchido com ele **só enquanto não foi tocado**. Preço
digitado vale mais que cotação: é o que a nota de corretagem diz.

## Proventos

**Fonte: a própria B3**, que publica por empresa (`listedCompaniesProxy`) e por
fundo listado (`fundsProxy`) os proventos em dinheiro com o que nenhuma outra
fonte gratuita tem junto: **tipo** (dividendo, JCP, rendimento — tributação
diferente), **data-com**, **data de pagamento** e os **anunciados** ainda não
pagos. Cobre cerca de um ano para trás; como tudo fica em `market_dividends`, o
histórico se acumula daí em diante. Consultada a cada 12 horas por emissor.

O ISIN separa a classe: ITSA3 (`…ACNOR…`) e ITSA4 (`…ACNPR…`) dividem a mesma
lista; unit é `CD`, cota de FII `CT…F` (os recibos de subscrição ficam de fora),
BDR `BD`. **Ações dos EUA** vêm do Yahoo (`events=div`): só data-com e valor, sem
data de pagamento — a tela mostra "a definir" e o mês conta pela data-com.

A conta (`api/src/portfolio/dividends.ts`, pura): quantidade **no fim da
data-com**, refeita dos lançamentos (compra no dia recebe, venda no dia não);
bruto = quantidade × valor por cota, em centavos exatos; **total é líquido**:
15% retido no JCP, 30% no dividendo americano; dividendo e rendimento de FII da
B3 são isentos. Dólar convertido pela PTAX da data.

**Limitações:** bonificação em ações (ex.: ITSA 2% em 2025) não vira lançamento
sozinha — a quantidade só muda se for lançada como desdobramento; Tesouro e renda
fixa não têm fonte; amortização de FII (devolução de capital) não é provento e
fica de fora.

**`MARKET_DATA=off`** desliga tudo: nenhuma chamada sai da instalação.

## Layout persistido

Coluna `layout` em **JSONB** em `investor_plans`, sincronizada com o
`layout-store` do front pela `LayoutSync` (`PUT /api/plan/layout`). O formato é o
mesmo do `localStorage` (`order`, `hidden`, `spans`, `heights`, `columns`): o layout de quem
já usava o painel sobe sem transformação no primeiro acesso. `columns` guarda as colunas
livres (largura e pilha de cards `{id, h}`) e é opcional, para backups anteriores continuarem válidos;
`order` só é lida quando não há `columns`; `spans` e `heights` são da versão antiga e não são mais lidos.
