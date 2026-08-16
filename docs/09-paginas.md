# 09 — As páginas do produto

Sete rotas, uma por item da dock, mais a configuração da carteira. Todas usam a
mesma casca, o mesmo grid de dez colunas e a mesma camada de dados.

| Rota | Título | Widgets |
| --- | --- | --- |
| `/` | Olá, Pedro | Bento arrastável de 8 widgets |
| `/carteira` | Carteira | Patrimônio investido, Performance, Alocação, Meus ativos |
| `/carteira/distribuicao` | Distribuição da carteira | Metas por classe |
| `/historico` | Histórico | Aporte líquido, Atividade de negociação, Lançamentos |
| `/mercado` | Mercado | Sentimento, Performance, Altas e baixas, Destaques |
| `/relatorios` | Relatórios | Proventos, Performance, Relatórios |
| `/educacao` | Educação | Trilhas, Sentimento, Para ler |
| `/perfil` | Perfil | Sua conta, Preferências, Últimas atividades |

**Reaproveitar é a regra.** `PortfolioPerformance` aparece em três rotas,
`MarketSentiment` em três, `TradingActivity` em duas. Não são cópias: são os mesmos
componentes, com os mesmos hooks e o mesmo cache do TanStack Query — abrir Mercado
depois do painel não refaz a busca, e trocar o mock pela API real muda todas as telas
de uma vez.

## O que cada página resolve

**Histórico.** A carteira mostra o *estado*; o histórico mostra o *caminho*. A tabela
vem do mais recente para o mais antigo, com filtro de tudo / compras / vendas. O
número grande é o **aporte líquido** — compras menos vendas —, que não é o mesmo que
o custo da carteira: vender e recomprar mexe no custo e não no que se aportou. A ação
do header abre o lançamento em branco.

**Mercado.** Três dos quatro widgets já existiam. O novo é "Altas e baixas", com
controle segmentado em vez de duas colunas: em três décimos de tela, duas listas de
cinco linhas truncam o nome do ativo em quatro letras. Nada aqui leva
`data-sensitive` — preço e variação de mercado são públicos.

**Relatórios.** Proventos em barras, não em linha: cada mês é um evento fechado, e a
linha sugeriria uma continuidade que dividendo não tem. O mês corrente vem em verde
cheio, os outros recuados, para o olho achar "onde estamos" sem legenda. O rendimento
é medido **sobre o custo**, não sobre o valor de mercado: mede o que se pagou, não o
que o mercado decidiu hoje.

**Educação.** Única página sem nenhum valor monetário — e por isso sem um
`data-sensitive` sequer. Cada trilha mostra o progresso em barra **e** em texto: a
barra responde "estou perto?" de relance, o texto responde "faltam quantas aulas?".

**Perfil.** As preferências **mexem de verdade** nos três stores persistidos:
privacidade, ordem do bento e distribuição-alvo. Uma tela de preferências que só
desenha interruptores é pior que não ter tela nenhuma — ensina que o produto mente. O
texto diz "deste dispositivo" porque é o que o `localStorage` garante; prometer que
vale no celular seria mentira.

Nome, e-mail e plano **não** levam `data-sensitive`: o modo privacidade existe para
esconder patrimônio de quem olha por cima do ombro, e esconder o próprio nome só faz
duvidar de qual conta está aberta.

## Receita para uma página nova

Sete passos, na ordem. Nenhum deles exige tocar em componente existente.

1. **Tipo** em `types/domain.ts`. Dinheiro é `Decimal` (string), data de operação é
   `AAAA-MM-DD`, instante é `Timestamp` em UTC.
2. **Mock** em `lib/api/mock.ts`. Aritmética monetária em centavos inteiros; ruído só
   com PRNG semeado. Só `import type` do alias `@/` — o arquivo roda direto no runner
   do Node, onde import de valor por alias não resolve.
3. **Rota do transporte** em `lib/api/transport.ts`: leitura em `HANDLERS`, escrita em
   `MUTATIONS`.
4. **Função de busca** em `lib/api/resources.ts` — uma linha, `request<T>("/rota")`.
5. **Chave** em `lib/query-keys.ts` e **hook** em `hooks/queries.ts`, com o `staleTime`
   que o dado merece: cotação é minuto, catálogo é hora, dado de conta é `Infinity`.
6. **Widget** em `components/widgets/<Nome>/index.tsx`, usando `<Widget>` — ele já
   resolve título, esqueleto, erro com `refetch` e o cabeçalho. Esqueleto com a
   geometria do conteúdo final, nunca spinner.
7. **Página** em `app/<rota>/page.tsx`: `<Shell title subtitle action>` com um grid
   `lg:grid-cols-10`. Componente de servidor — se precisar de estado no header, um
   wrapper client de três linhas resolve, como `AddEntryAction`.

E os testes do mock em `lib/api/mock.test.ts`: soma bate com as partes, ordem é a
prometida, todo valor monetário é string com duas casas.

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
