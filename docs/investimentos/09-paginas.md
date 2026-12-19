# 09 — As páginas do produto

Sete rotas na dock, mais a configuração da carteira. Todas usam a
mesma casca, o mesmo grid de dez colunas e a mesma camada de dados.

| Rota | Título | Widgets |
| --- | --- | --- |
| `/` | Olá, Pedro | Bento arrastável de 8 widgets |
| `/carteira` | Carteira | Patrimônio investido, Performance, Alocação, Meus ativos |
| `/carteira/distribuicao` | Distribuição da carteira | Metas por classe |
| `/historico` | Histórico | Aporte líquido, Atividade de negociação, Lançamentos |
| `/proventos` | Proventos | Resumo de 12 meses, Evolução clicável, Agenda, Por ativo |
| `/relatorios` | Relatórios | Evolução de proventos, Performance, Imposto de renda, Relatórios |
| `/terminal` | Terminal | Busca e abas, Ativo + gráfico, Resumo, Lista de acompanhamento, Altas e baixas, Screener, Calendário econômico, Minha posição, Setores |
| `/terminal/ativos` | Ativos | Lista completa por aba (busca, setor, índice, ordenação, páginas), Mercado agora, Altas e baixas, Variação por setor |
| `/terminal/ativo/[ticker]` | Ativo | Cabeçalho com Acompanhar e Lançar na carteira, Retorno 12 meses, Minha posição, Gráfico, Resumo, Rentabilidade × índice, Proventos |
| `/educacao` | Educação | Glossário, Modelos de distribuição (fora da dock, pelo ⌘K) |
| `/perfil` | Perfil | Sua conta, Segurança, Backup dos dados, Preferências, Últimas atividades |
| `/comecar` | Primeiros passos | Os três passos depois da instalação (fora da dock) |

**Reaproveitar é a regra.** `PortfolioPerformance` aparece em três rotas,
`MarketSentiment` no painel, `TradingActivity` em duas, `DividendsChart` em duas. Não são
cópias: são os mesmos componentes, com os mesmos hooks e o mesmo cache do TanStack
Query — abrir Relatórios depois de Proventos não refaz a busca, e trocar a origem de um
dado muda todas as telas de uma vez.

## O que cada página resolve

**Histórico.** A carteira mostra o *estado*; o histórico mostra o *caminho*. A tabela
vem do mais recente para o mais antigo, com filtro de tudo / compras / vendas. O
número grande é o **aporte líquido** — compras menos vendas —, que não é o mesmo que
o custo da carteira: vender e recomprar mexe no custo e não no que se aportou. A ação
do header abre o lançamento em branco.

**Proventos.** Quatro perguntas, uma por card: **quanto** rendeu em doze meses, **como**
evoluiu mês a mês, **quando** cai o próximo e **de onde** vem. Tudo sai de um hook só,
`useDividends` — são leituras diferentes do mesmo fato, e quebrar em quatro buscas
multiplicaria a latência sem ganhar nada.

Duas datas por pagamento, e as duas importam: a **data-com** decide quem recebe — quem
compra depois dela fica de fora, mesmo tendo o ativo no dia do crédito — e a **data de
pagamento** é quando o dinheiro cai. É ela que separa "a receber" de "recebido": passar
a data-com só garante o direito.

A natureza do provento não é rótulo cosmético. Dividendo é isento, JCP tem 15% retido
na fonte, rendimento de FII é isento para pessoa física e juros de título público
entram na tabela regressiva — sem o tipo, não há como conferir o informe de
rendimentos.

O card "Por ativo" conta só o que **caiu na conta**: anunciado ainda não é renda. A
barra é proporcional ao maior, não a 100% — com 1,7% do total, o último ficaria
invisível numa régua de cem.

### Clicar num mês

Cada mês do gráfico é clicável e filtra a agenda pelo **mês de crédito** — a mesma data
que forma a barra, para que a lista some exatamente aquela altura. Um chip acima da
tabela diz qual mês está em foco e o limpa.

Isso exigiu **derivar a série mensal dos próprios pagamentos**. Antes ela era um array
de doze constantes, sem relação com a agenda: clicar em março mostraria pagamentos que
não somavam a barra de março. Há teste para a reconciliação, mês a mês.

E o filtro é pela data de pagamento, não pela data-com — por isso março lista dois
rendimentos com data-com em fevereiro: o direito nasceu em fevereiro, o dinheiro caiu em
março.

**O cabeçalho do card descreve a barra em foco** — a do mês escolhido ou, sem escolha, a
do mês corrente. Valor em 22px, e abaixo o mês por extenso com quantos créditos formam
aquela barra. Sempre presente: renderizar só quando há seleção empurraria o gráfico para
baixo a cada clique.

**O eixo X do Recharts virou uma fileira de `<button>` de verdade.** Dentro do SVG o
rótulo não recebe foco nem estado, e sem isso escolher um mês seria privilégio de quem
usa mouse. A barra também responde ao clique, para quem mira nela. Doze colunas iguais
alinham cada rótulo debaixo da própria barra, que é como o Recharts divide o plot.

Com os botões no lugar, a camada de acessibilidade do Recharts saiu deste gráfico: ela
punha `tabindex` no `<svg>` e o navegador desenhava o anel de foco **azul** dele por cima
do card. `title` e `desc` ficam, porque o nome acessível do gráfico continua útil.

> **Substituiu a página de Mercado**, por decisão do usuário. Junto dela saiu o widget
> "Altas e baixas", que não tinha outra tela — está no histórico do git se voltar a
> fazer sentido. Sentimento do mercado e Destaques continuam no painel, então dado de
> mercado não desapareceu do produto.

**Relatórios.** Proventos em barras, não em linha: cada mês é um evento fechado, e a
linha sugeriria uma continuidade que dividendo não tem. O mês corrente vem em verde
cheio, os outros recuados, para o olho achar "onde estamos" sem legenda. O rendimento
é medido **sobre o custo**, não sobre o valor de mercado: mede o que se pagou, não o
que o mercado decidiu hoje.

**Terminal.** Um ativo em profundidade e o mercado em volta. O ativo aberto vive na URL
(`?ativo=PETR4&classe=stocks`); qualquer linha de lista, screener ou busca troca o ativo.
Tudo vem de `/api/terminal/*` (`api/src/market/terminal.ts` puro e testado,
`terminal.service.ts` com cache em memória), só de fontes gratuitas e sem chave:
Yahoo Finance (cotações e gráficos da B3, EUA, índices e câmbio, com atraso), B3
(composição e pesos dos índices, setores, proventos), Binance `data-api.binance.vision`
(cripto em BRL, só dados de mercado), Banco Central SGS (Selic, CDI, IPCA 12m, PTAX) e
IBGE (calendário de divulgações). O calendário econômico junta IBGE, os calendários
iCalendar públicos do Banco Central (reuniões e atas do Copom, IBC-Br) e a página de
reuniões do FOMC no site do Fed; "anterior" vem do SGS e "projeção" é a mediana do
boletim Focus (Olinda). CPI e payroll americanos ficam de fora: o BLS recusa acesso
automatizado e o FRED exige chave. P/L, P/VP e valor de mercado ficam de fora: não há
fonte gratuita sem chave para eles. O "Ver todas" do screener abre `/terminal/ativos?aba=…`: ações = membros do IBOV, IBrA e
SMLL (o IBrA já contém os outros dois, ~150 ações); variações de 1 mês, no ano e 12 meses
e a minilinha vêm de um ano de fechamentos do spark do Yahoo, 20 ativos por chamada, em
cache de 3 minutos. Clicar num ativo abre `/terminal/ativo/PETR4?classe=stocks`.
DY, P/L, P/VP e valor de mercado não entram na lista: DY exige uma consulta à B3 por
empresa, e os outros não têm fonte gratuita. As abas **Stocks** e **REITs** (`stocks-us`, `reits-us`) usam listas fixas em `terminal.ts`
(`US_STOCK_LIST`, `US_REIT_LIST`), com o setor GICS em português: não há fonte gratuita da
composição do S&P 500. Cotações e um ano de fechamentos vêm do mesmo spark do Yahoo; os
dividendos, brutos e em dólar, do `events=div` do Yahoo, com cache de 12 horas. O
indicador de pregão dessas abas segue o horário de Nova York (9h30 às 16h).
A lista de acompanhamento é por conta
(`investor_plans.watchlist`, vai no backup); nunca editada, sugere os cinco maiores pesos
do Ibovespa.

**Educação.** Só o que é real, versionado em `src/content/`: o glossário dos termos que
o painel usa e os modelos de distribuição. Guias sem texto e análises assinadas por
pessoas que não existem saíram na fase 2, etapa 8 — conteúdo inventado não cabe num
painel que mostra o dinheiro de alguém.

A busca do glossário casa termo **e** definição, sem acento e sem pontuação: quem não
sabe o nome do conceito procura pela ideia, e digitar "data com" tem de achar
"Data-com". Os pares vão num `<dl>`, para o leitor de tela anunciar termo e definição
como um par.

Os *modelos de distribuição* por perfil — conservadora, moderada e arrojada
—, cada uma comparada com a **participação real** da sua carteira, classe por classe,
com a diferença em pontos percentuais. A comparação usa a participação real, e não a
meta que você definiu: a pergunta é "quão longe estou deste perfil", não "quão longe
estou de mim mesmo".

E é a única parte da página que **age**: "usar como minha meta" grava o perfil inteiro na
distribuição-alvo, e a carteira passa a medir a diferença contra ele. Grava de uma vez,
com a ação `replace` do store — aplicar classe por classe deixaria estados
intermediários somando 130% no caminho.

Sem projeção de retorno em nenhum dos perfis: número de rentabilidade futura em produto
financeiro é promessa, e promessa não se desenha. O que caracteriza o perfil é a
volatilidade esperada, qualitativa, e o horizonte sugerido.

Altura fechada no glossário, e não mínima: são dezesseis termos, e deixá-lo crescer
arrastaria o card vizinho para mais de mil pixels. Com a altura fechada, a lista rola
dentro do próprio card, e `self-start` mantém essa altura independente da linha.

A lista de análise vai em duas colunas a partir de `lg`: são oito recursos numa faixa de
dez colunas, e numa coluna só o texto ficaria perdido à esquerda com a seta a meia tela
de distância.

A página não tem um `data-sensitive` sequer até a comparação de carteiras, onde a
participação real da carteira aparece.

**Perfil.** As preferências **mexem de verdade** nos três stores persistidos:
privacidade, ordem do bento e distribuição-alvo. Uma tela de preferências que só
desenha interruptores é pior que não ter tela nenhuma — ensina que o produto mente. O
texto diz "deste dispositivo" porque é o que o `localStorage` garante; prometer que
vale no celular seria mentira.

Nome, e-mail e plano **não** levam `data-sensitive`: o modo privacidade existe para
esconder patrimônio de quem olha por cima do ombro, e esconder o próprio nome só faz
duvidar de qual conta está aberta.

## Receita para uma página nova

Seis passos, na ordem. Nenhum deles exige tocar em componente existente.

1. **Tipo** em `types/domain.ts`. Dinheiro é `Decimal` (string), data de operação é
   `AAAA-MM-DD`, instante é `Timestamp` em UTC.
2. **Origem**: um endpoint na API (`api/src/...`, com teste do cálculo puro) ou, se for
   conteúdo editorial, um arquivo em `src/content/`. Nada inventado: dado fictício não
   entra no produto.
3. **Função de busca** em `lib/api/resources.ts` — uma linha, `request<T>("/rota")`, ou
   `Promise.resolve(CONTEUDO)` para o que vem do repositório.
4. **Chave** em `lib/query-keys.ts` e **hook** em `hooks/queries.ts`, com o `staleTime`
   que o dado merece: cotação é minuto, catálogo é hora, dado de conta é `Infinity`.
5. **Widget** em `components/widgets/<Nome>/index.tsx`, usando `<Widget>` — ele já
   resolve título, esqueleto, erro com `refetch` e o cabeçalho. Esqueleto com a
   geometria do conteúdo final, nunca spinner.
6. **Página** em `app/<rota>/page.tsx`: `<Shell title subtitle action>` com um grid
   `lg:grid-cols-10`. Componente de servidor — se precisar de estado no header, um
   wrapper client de três linhas resolve, como `AddEntryAction`.

E os testes do cálculo na API, ao lado do módulo puro (`*.test.ts`).

## O que vale para todas

- **Grid de dez colunas** com `gap-gutter`, `sm:grid-cols-2` no meio e uma coluna
  abaixo de 640px.
- **Primeira linha em 328px** quando a página tem cards de topo, para as rotas terem o
  mesmo ritmo vertical do painel.
- **Tabela rola, não comprime**: apertar quebra "R$ 249.196,00" no meio.
- **`data-sensitive`** em todo valor monetário e percentual de patrimônio — e em nada
  que seja dado público de mercado.
- **Cor nunca sozinha**: toda direção leva seta ou palavra junto.
- **Título da rota é `<h1>`**, widget é `<h2>`, item dentro de card é `<h3>`.
