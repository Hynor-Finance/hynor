# 06 — Roadmap

Nove etapas. Cada uma termina com um estado verificável no navegador — nada de
"metade do widget pronto". Ao fim de cada etapa: `npm run typecheck && npm run lint`.

## Etapa 1 — Fundação ✅

Scaffold Next.js 16 + TypeScript estrito + Tailwind v4. `src/styles/theme.css` com
**todos** os tokens de `01-design-tokens.md`. Fonte Inter via `next/font` com
`tabular-nums` global. Reset e regra de `prefers-reduced-motion`.

*Verificação:* concluída. `src/app/page.tsx` é uma folha de prova temporária que
renderiza cada token e é substituída pelo bento grid na Etapa 2.

**Armadilha registrada:** o Tailwind v4 faz tree-shaking das variáveis do `@theme`,
emitindo só as que algum utilitário gerado referencia. Tokens consumidos direto por
`var()` dentro de SVG — paradas do gradiente do gauge, níveis do heatmap — sumiam do
CSS. Por isso `theme.css` usa `@theme static`. Se acrescentar token novo, confirme
que ele aparece no CSS compilado antes de confiar nele.

## Etapa 2 — Casca ✅

`Header` completo (saudação, botões) com `Logo.tsx`, `Dock` flutuante com os 7
itens e estados, `BentoGrid` estático com 8 placeholders nas proporções corretas.

*Verificação:* concluída por medição de pixel contra o mockup, não a olho. Linhas
em 328 / 268 / 219 (mockup 328 / 269 / 220), coluna direita 530 / 301 (mockup
526 / 299), dock 962 × 80 (mockup 962 × 81). Colunas dentro de 3,3%.

**Correções registradas:** o grid virou 10 colunas 3/4/3 (ver `02-layout.md`); a
coluna direita é flex independente, não `row-span`; o `Logo` virou Client
Component porque o id fixo do gradiente quebrava quando duas instâncias coexistiam
com uma em `display:none` (ver `07-marca.md`).

## Etapa 3 — Primitivos de UI ✅

`Card`, `Pill`, `Variation`, `SegmentedControl`, `Skeleton`, `EmptyState`,
`ErrorState`, `lib/format.ts`.

*Verificação:* 29 testes em `src/lib/format.test.ts`, todos passando.
`formatRelativeDateTime` cobre "Hoje", "Ontem", virada de mês, virada de ano,
meia-noite e — o caso que importa — a decisão de dia no fuso do usuário em vez de
UTC. Os primitivos foram conferidos numa página temporária, já removida.

**Registrado:**

- **A comparação de dia tem que ser feita no fuso alvo.** `2026-08-15T02:00Z` é dia
  14 em São Paulo e dia 15 em UTC — o mesmo instante rende "Hoje, 23:00" ou
  "15 Ago, 02:00" conforme o fuso. Qualquer implementação que use os campos UTC do
  `Date` erra a virada do dia. `calendarParts()` resolve via `Intl.formatToParts`.
- **Percentuais levam só a seta, não seta + sinal** — ver `05-estados-a11y.md`.
- **Alvos do `SegmentedControl` medidos no mockup:** pill ativa 35 × 23px, trilho
  ~285px (revisado para 199px na Etapa 6, com o card montado ao lado).
- Uma primeira medição da pill deu 29px porque o limiar de brilho descartava as
  colunas onde o texto preto interrompe o branco. Ao medir região pequena no
  mockup, baixe o limiar e confira se o resultado é contíguo.

## Etapa 4 — Camada de dados ✅

`query-keys.ts`, provider do TanStack Query, mocks em `lib/api/` retornando o
envelope `{ data, meta }` com latência de 300–800ms, e os 7 hooks. (Sete, não
oito: Ações rápidas é configuração estática, não tem dado a buscar.)

*Verificação:* 26 testes novos sobre os geradores de mock, e uma página temporária
que exercitou os 7 hooks — skeletons no carregamento, dado tipado depois, com os
valores do mockup até nas últimas atividades. Página já removida.

**Onde está o ponto de troca da fase 2.** Só em `lib/api/transport.ts`. Os módulos
de recurso chamam `request("/portfolio")` e recebem `T` desembrulhado; o mock monta
o envelope e o desembrulha exatamente como o `fetch` vai fazer. Nenhum outro
arquivo precisa mudar.

**Registrado:**

- **Os mocks usam PRNG semeado, nunca `Math.random` direto.** Série que muda a cada
  refetch inviabiliza comparar duas capturas de tela, e o heatmap piscaria a cada
  revalidação do TanStack Query.
- **`retry` ignora 4xx.** Repetir um pedido malformado é desperdício: vai continuar
  errado. Só 5xx e falha de rede tentam de novo.
- **O `QueryClient` nasce em `useState`, não em constante de módulo** — no servidor,
  um client compartilhado vazaria cache entre requisições de usuários diferentes.
- **`usePerformance` usa `placeholderData: (previous) => previous`**, senão cada
  troca de período pisca para o skeleton e o gráfico salta.
- Um teste da distribuição do heatmap falhou por margem apertada, não por defeito:
  a teoria de `floor(r^2.1 · 7)` dá 14,8% nos níveis 5–6 e a asserção era `< 15%`.
  Com 210 amostras o desvio padrão de cada fatia beira 2,5pp — asserção sobre
  amostra aleatória precisa de folga explícita.

## Etapa 5 — Widgets simples ✅

Ações rápidas, Destaques do mercado, Últimas atividades.

*Verificação:* recorte lado a lado com o mockup nas três regiões, mais captura do
estado de carregamento. As alturas do grid voltaram a bater exatamente com o
mockup — 328 / 268 / 219.

**Registrado:**

- **Conteúdo de widget pode deformar o grid inteiro.** `py-3` nas linhas dos
  destaques somado ao avatar de 32px empurrou o card de 219 para **318px**, e como
  a altura da linha do grid é `auto` com `min-height`, todos os cards da faixa
  cresceram junto. Ao terminar um widget, meça a altura do card, não só o conteúdo.
- **Valor e variação são alinhados à esquerda** em colunas fixas, não à direita —
  ver `03-widgets.md`.
- **Os tiles de ação rápida têm um disco atrás do ícone**, que a especificação
  original omitia.
- **`Skeleton` não define raio.** Um `rounded-full` na base vencia o
  `rounded-avatar` de quem chama, porque a disputa se resolve pela ordem no CSS
  gerado, não pela ordem no atributo `class`. O esqueleto das atividades saía
  circular enquanto o conteúdo era quadrado.
- Os avatares são emoji por enquanto: o mockup traz logos de marca que ainda não
  existem como asset. Forma e tamanho já estão certos, então trocar por `<Image>`
  não mexe no layout.

## Etapa 6 — Widgets de gráfico ✅

Sentimento do mercado (SVG puro) e Performance da carteira (Recharts).

*Verificação:* arco medido contra o mockup — verde em x 40–340, y 240–419 contra
43–331, 240–421. Tooltip, linha tracejada e foco progressivo do eixo conferidos
com hover simulado via CDP. Alturas do grid intactas.

**Três números da especificação estavam errados**, corrigidos por ajuste de círculo
aos pixels: varredura 158° e não 180°, traço 36px e não 16, marcador r=21 e não 11.
Ver `03-widgets.md`. O gráfico também **tem** preenchimento de área, que o texto
negava.

**Registrado:**

- **O `--screenshot` do Brave headless serve página em cache.** Passei tempo
  depurando um arco "invisível" que o DOM mostrava correto: capturas sucessivas
  vinham byte a byte idênticas mesmo após recompilar. Capture via CDP
  (`Page.captureScreenshot`) quando o resultado tiver que refletir código recém-
  alterado.
- **`TooltipContentProps` do Recharts v3 não fecha com o que `content` espera.**
  Passar o componente como *elemento* (`content={<X />}`) contorna a checagem e
  deixa o Recharts injetar as props.
- **Rótulos de eixo nos índices 0 e n−1 são cortados** quando a série sangra até a
  borda. Recuar 4,5% de cada ponta resolve.
- O passeio aleatório do mock tinha viés de alta e produzia uma rampa quase
  monotônica; sem viés a série vagueia, que é a textura do mockup.
- `SegmentedControl` calibrado: trilho 199 × 27px, pill ativa 36 × 23px — a
  pendência que ficou da Etapa 3.

## Etapa 7 — Widgets compostos ✅

Meu portfólio e Atividade de negociação.

*Verificação:* alturas do grid intactas (328/268/219 e 529/302 na coluna direita),
grid do heatmap medido em 30 × 13px com gap 3. Modal conferido via CDP: abre,
prende o foco, fecha com Esc, e a tabela traz 121 linhas com `<caption>`.

**A geometria do heatmap não fechava nem pela especificação nem pelo mockup** —
536px e 500px numa área de 489px. Ver `03-widgets.md`.

**Registrado:**

- **O reset do Tailwind quebra a centralização do `<dialog>` nativo.** O
  user-agent centraliza por `margin: auto`, e o preflight zera a margem de todo
  elemento — o modal encostava no canto superior esquerdo. `m-auto` resolve.
- **Sem `<YAxis>` explícito o Recharts ancora o domínio em zero.** O sparkline de
  valores na casa dos 200 mil virava uma linha reta colada no topo. Precisa de
  `domain={["dataMin", "dataMax"]}`.
- **Sparkline usa `monotone` e poucos pontos; o gráfico de performance usa
  `linear` e muitos.** São objetivos opostos: um resume a tendência, o outro
  mostra o ruído. Com 40 amostras a curva suave ainda saía serrilhada; 16 dão a
  onda do mockup.
- **A barra de alocação do mockup tem 4 segmentos e a legenda 5 classes.**
  Implementamos 5 — ver `03-widgets.md`.

## Etapa 8 — Proteção patrimonial ⏸ adiada

Gradiente, badge com blur, cadeado 3D sangrando 12% para fora, comportamento
dispensável. Deixado por último entre os widgets porque depende do asset 3D, que é
dependência externa.

**Adiada por decisão do usuário em 15/08/2026.** O slot da linha 2 da coluna
esquerda continua com o placeholder; o conteúdo definitivo dessa posição ainda vai
ser decidido. Nada foi removido — `AssetProtection` em `types/domain.ts`,
`mockAssetProtection()` e `useAssetProtection()` seguem de pé, e o token
`--gradient-protection` com o utilitário `bg-protection` também.

**Medições já feitas no mockup**, para quem retomar não repetir o trabalho — e três
delas contrariam `03-widgets.md`:

- Card de **409 × 268px**, padding horizontal 24px mas **vertical 17-18px**.
- **A badge é clara, não escura.** Branco translúcido (α ≈ 0,12), não
  `rgba(0,0,0,0.28)`. Mede 178 × 39px, começa 19px da borda esquerda — 5px à
  esquerda do padding do resto do conteúdo. O menu de reticências fica **dentro**
  da badge, não solto no card.
- **O cadeado não sangra para fora.** O mockup o corta na borda inferior do card,
  com o raio do card recortando o objeto. Ocupa x 244–400 de 409 (9px de margem à
  direita), começando em y ≈ 58.
- Título em duas linhas com pitch de 29px (confere com `--text-26`/1,15), parágrafo
  em três linhas com pitch de 19px, coluna de texto limitada a ~240px de largura.
- CTA de **149 × 30px**, ancorada a 24px da esquerda e 17px do fundo.
- O gradiente medido dá ângulo de ~128°, dentro do erro do de 135° do token — as
  cores lidas saem mais escuras que o token porque o PNG do mockup inteiro está
  rebaixado (o fundo lê `(5,5,7)` onde o token diz `#0A0A0A`). **Não recalibre cor
  pelo mockup**; só geometria.

## Etapa 9 — Interação e polimento ✅

Drag & drop com dnd-kit (sensores, teclado, `aria-live`, persistência), modo
privacidade (`⌘⇧H` + ícone + `data-sensitive` auditado widget a widget),
responsividade nos três breakpoints, passada final de acessibilidade.

*Verificação:* toda por CDP. Arraste com ponteiro e por teclado reordenam e
persistem entre recargas, Esc cancela, os anúncios saem em pt-BR. A ordem de foco
percorre a página inteira em 26 paradas, do header à dock, sem nenhum elemento
interativo sem nome acessível. As alturas do grid a 1440px continuam 328 / 268 /
219 e 530 / 301, e a captura sai **byte a byte idêntica** à de antes da etapa.

**Slot e widget viraram listas separadas.** `SLOTS` é a geometria fixa das oito
posições, a ordem persistida diz qual widget ocupa cada uma. Sem essa separação,
arrastar teria de mover as classes de coluna e altura junto com o card, e um
widget da coluna esquerda nunca poderia assumir a altura da direita.

**Registrado:**

- **O `aria-describedby` do dnd-kit quebra a hidratação.** O gerador de id dele é
  um contador em escopo de módulo; no servidor esse módulo vive entre requisições,
  então o número sai diferente a cada render enquanto o cliente começa do zero. O
  React descarta a árvore inteira por divergência de atributo. `id` fixo no
  `DndContext` resolve.
- **Nenhuma estratégia de deslocamento do dnd-kit serve a um bento.** Todas
  pressupõem itens de tamanho parecido, e aqui as posições vão de 219 a 530px de
  altura — os vizinhos saltavam para fora do grid durante o gesto. `strategy` nula
  mais contorno no alvo do drop: ninguém se desloca, e o destino fica explícito.
- **Ponteiro e teclado precisam de acionadores diferentes.** O card inteiro
  arrasta pelo ponteiro, com os 8px de folga que protegem os botões internos; o
  teclado usa uma alça dedicada, que aparece no hover e no foco. Dar
  `role="button"` e `tabIndex` ao card aninharia controle dentro de controle.
- **Com o slot sem padding, o `flex-grow` da coluna direita voltou a ser a razão
  literal.** 526:299 agora dá 530:301; os 191:100 da Etapa 2 dariam 545:286. A
  distorção que exigia aqueles números era o `box-sizing: border-box` do card, e o
  card deixou de ser o item flex.
- **Item de grid nasce com `min-width: auto`** e se recusa a encolher abaixo do
  próprio conteúdo. Sem `min-w-0` no slot, o heatmap de 477px empurrava a coluna
  inteira para fora do card em vez de rolar dentro dele.
- **O Recharts deixa o `<svg>` focável e emite um `<title>` vazio.** Sobravam duas
  paradas de foco mudas no meio da página. O gráfico de performance ganhou `title`
  e `desc`; o sparkline do portfólio, que é ilustração de um número dito logo
  acima, ganhou `accessibilityLayer={false}` e `aria-hidden`.
- **As 210 células do heatmap eram 210 paradas de Tab.** Sete meses de operações
  entre um card e o seguinte. Viraram foco rotativo: uma célula na ordem do Tab,
  setas navegando (baixo/cima = dia, direita/esquerda = semana), Home e End nas
  pontas. Continuam sendo `<button>` de verdade, com rótulo próprio.
- **O gauge não cabe fora do `lg`.** A linha do bento fica em torno de 190px e o
  arco pede 213. Abaixo de `lg` ele volta a 220px de largura, e a frase
  interpretativa sai de cima do arco para o fluxo — escondê-la resolveria o
  espaço, mas ela é o único texto que diz o que "68%" significa.
- **A legenda do portfólio continua em coluna única** entre 640 e 1023px, ao
  contrário do que `02-layout.md` previa: nesse intervalo o card mantém os mesmos
  406px de largura que tem em `lg`, então não há o que redistribuir.

---

## Fase 2 — Back-end e self-hosting

Distribuição: repositório público sob AGPL-3.0; cada pessoa roda a própria
instalação com `docker compose up -d`. Ver `10-self-hosting.md`.

### Etapa 1 — API, login e Docker ✅

NestJS 12 em `api/`, Postgres 17 via Drizzle com migrations no boot, login por
sessão em cookie, 2FA por TOTP com códigos de recuperação, Docker Compose com só o
dashboard exposto. Telas `/configurar` e `/entrar`; card Segurança em `/perfil`;
`/profile` já vem da API.

**Verificação:** `npm test --prefix api` (vetores da RFC 6238, scrypt, AES-GCM) e o
roteiro ponta a ponta de 22 checagens contra Postgres real — setup único, login,
anti-replay, códigos de recuperação de uso único, CSRF, limite de tentativas —
rodado direto na API e através do proxy do dashboard.

### Etapa 2 — Carteira real ✅

Lançamentos (compra, venda, desdobramento) como única fonte da verdade; posição,
preço médio e resultado realizado refeitos a cada leitura em ponto fixo. Qualquer
ticker; excluir lançamento; venda maior que a posição recusada com o motivo.
Importação de CSV com prévia, correção de classe e desfazer. Carteira, painel,
histórico, heatmap e últimas atividades vêm da API; o mock dessas rotas saiu.

**Verificação:** 55 testes na API (ledger, CSV, montagem das respostas), 18
checagens de ponta a ponta contra Postgres real — inclusive duas vendas
simultâneas — e o fluxo completo no navegador: lançar, ver a recusa, desdobrar,
importar um CSV em Windows-1252, desfazer, excluir.

### Etapa 3 — Cotações e benchmarks ✅

Cotações gratuitas e sem chave: Yahoo Finance (B3, EUA, Ibovespa), CoinGecko
(cripto em reais) e Banco Central (CDI, PTAX). Sincronização dentro da API, sem
Redis. Carteira avaliada pela cotação, com variação do dia; gráfico de
performance com dados reais (1D e 7D intradiários); comparação com CDI e
Ibovespa com TWR, TIR e % do CDI. `MARKET_DATA=off` deixa a instalação offline.

**Verificação:** 83 testes na API (parsers sobre respostas reais capturadas,
cliente com fetch falso, TWR, XIRR contra o exemplo do Excel, CDI acumulado);
carteira de teste com PETR4, MXRF11, AAPL, BTC e Tesouro sincronizada contra as
fontes reais; modo offline conferido; tela conferida no desktop e no celular.

### Etapa 4 — Proventos reais ✅

Proventos da B3 (dividendos, JCP, rendimentos de FII, units e BDRs) com data-com,
pagamento e anunciados; ações dos EUA pelo Yahoo. Quantidade na data-com refeita
dos lançamentos, valores líquidos do IR retido, dólar pela PTAX. O mock de
proventos e a carteira de exemplo que ele usava saíram do código.

**Verificação:** testes da API sobre respostas reais da B3 e do Yahoo (ISIN por
classe, recibos de subscrição, resposta embrulhada em string, dividendo desfeito
do desdobramento) e da conta (data-com, retenção, PTAX, janela de 12 meses);
carteira de teste com ITSA4, MXRF11, TAEE11, AAPL34 e AAPL contra as fontes reais.

### Etapa 5 — Investimentos fora da bolsa e metas ✅

O Hynor é sobre investimentos, não sobre patrimônio. Imóveis, veículos e dívidas
ficam fora: não têm cotação, viveriam de valor digitado à mão e envelheceriam, e
um imóvel ao lado da carteira esconde a alocação e a rentabilidade, que são o
centro do painel. O que entra é o que o investidor tem fora da B3 e ainda é
investimento:

- **Renda fixa bancária** — CDB, LCI, LCA e LC, rendendo pela taxa contratada
  (% do CDI, CDI + spread, prefixado, IPCA + taxa), com vencimento e IR regressivo
  na marcação. CDI e IPCA vêm do Banco Central, que a API já consulta.
- **Previdência e fundos** — cota pelos dados abertos da CVM quando houver CNPJ;
  saldo informado à mão quando não houver.
- **Caixa e reserva de emergência** — saldo em conta remunerada, para a alocação
  mostrar quanto está parado.
- **Metas do investidor** — renda passiva mensal, patrimônio investido até uma
  data, aporte mensal. Saem do que o painel já calcula (proventos, TWR, posições).
  As metas de alocação por classe de `08-carteira.md` vivem hoje no cliente e
  passam para a API nesta etapa.

Tudo isso entra na mesma carteira, na mesma alocação e no mesmo TWR — não é uma
tela à parte.

**Feito: renda fixa bancária.** Cada aplicação é um ativo próprio da classe Renda
Fixa, com o contrato em `fixed_income_terms` e uma compra de `valor / 1000`
unidades a R$ 1.000. O preço de cada dia é o PU da curva
(`api/src/portfolio/fixed-income.ts`), entregue ao `PriceBook` como se fosse
cotação — carteira, gráfico, TWR e TIR não ganharam um segundo caminho. O resgate
grava uma venda ao PU da data, com o IR regressivo como custo; a prévia que a tela
mostra sai da mesma função que grava.

- **O calendário é a própria série do CDI.** Ela tem um ponto por dia útil,
  feriados incluídos; fora dela (hoje, antes da publicação, ou sem cotações),
  valem os dias de semana. O CDI de D rende de D para o dia útil seguinte: uma
  aplicação de segunda vale a taxa de segunda na terça.
- **Depois do último CDI publicado, a última taxa se repete.** O BCB publica no dia
  seguinte; sem isso o PU de hoje ficaria um dia atrás do da corretora.
- **IPCA (`bcb:433`) é mensal e distribuído pelos dias corridos do mês**, com o
  último mês publicado no lugar da projeção. A ANBIMA usa dias úteis e IPCA
  projetado: a diferença aparece nos centavos.
- **IOF dos primeiros 30 dias não é calculado.** É raro, e a nota da corretora diz o
  valor exato.
- Sem CDI sincronizado, um título pós-fixado fica no valor aplicado em vez de
  aparecer com rentabilidade zero, e o resgate pede para ligar as cotações. O
  prefixado é sempre avaliado.

**Feito: fundos e previdência.** Classe nova, **Previdência**, ao lado de Fundos de
Investimentos. Os dois se identificam pelo CNPJ — digitado com ou sem pontuação,
vira `00.000.000/0000-00` e é o mesmo ativo — e se lançam por **valor**: a cota da
data vem do informe diário da CVM e as cotas saem da divisão, em oito casas, sem
float. O nome vem do cadastro da CVM (`registro_fundo_classe.zip`). A carteira é
avaliada pela série `cvm:<CNPJ>`, como qualquer cotação.

- **Um arquivo por mês com todos os fundos do país** (~11 MB compactado, ~55 MB de
  CSV). A sincronização baixa cada mês uma vez para todos os fundos da instalação
  e guarda só as linhas deles: 0,3 s e alguns MB de memória por mês. A CVM não
  fica sabendo quais fundos alguém tem.
- **No máximo uma vez a cada 6 horas.** A CVM publica de manhã; o ciclo normal da
  sincronização (2 minutos no pregão) baixaria o mesmo arquivo dezenas de vezes.
- **Um mês que falha interrompe a rodada antes de registrar a cobertura**, para a
  próxima pedir de novo em vez de deixar um buraco.
- **Com subclasses, vale a linha da classe**; sem ela, a primeira subclasse.
- **A cota tem 6 casas na sugestão de preço**, não 2: a regra de arredondamento das
  ações (`toPrice`) dava 3,62 para uma cota de 3,6210265.
- **Só de 2021 em diante.** Antes disso a CVM publica arquivos anuais em outro
  formato; aplicações mais antigas ficam no preço lançado até 2021.
- **IR e come-cotas não são calculados.** Variam com o tipo de fundo e, na
  previdência, com o regime (progressivo ou regressivo). No resgate, o campo "IR
  retido e custos" recebe o valor do extrato.

**Feito: caixa e reserva.** Classe nova, **Caixa e reserva**, com três tipos de
conta: remunerada (% do CDI — caixinha, conta digital, CDB de liquidez diária),
poupança e dinheiro parado. Cada conta é um ativo com depósitos e saques ao longo
do tempo, e reaproveita a máquina da renda fixa: o contrato fica em
`fixed_income_terms` (produtos `account`, `savings`, `idle`), o valor de cada dia
é o PU da curva e o saque usa a mesma prévia e o mesmo endpoint do resgate. O
total aparece em "Disponível em caixa", no resumo da carteira.

- **Depósito compra cotas ao PU da data**, como num fundo: a abertura é a R$ 1.000
  e o depósito de seis meses depois entra a, digamos, R$ 1.060. Uma conta, uma
  curva, quantos depósitos houver.
- **IR por depósito, o mais antigo primeiro.** O saque consome os depósitos em
  ordem (`openLots`) e cada um paga a alíquota da própria idade
  (`redemptionTax`). Uma aplicação de renda fixa é um depósito só, então a conta
  dela não mudou. IOF continua fora.
- **Poupança pela série 195 do Banco Central** (rendimento do ciclo que começa em
  cada dia, TR incluída), isenta. O banco credita no aniversário de cada depósito;
  aqui o rendimento do mês é distribuído pelos dias dele, porque um PU por conta
  não acompanha um aniversário por depósito. O saldo do painel fica até um mês de
  rendimento (~0,6%) à frente do extrato e se alinha no aniversário.
- **Dinheiro parado vale R$ 1.000 fixos por cota**: entra na alocação e rende 0%.
  É o que a alocação precisava mostrar.
- **Caixa não se lança por compra e venda genérica nem por CSV**: a API recusa a
  classe nessas rotas, porque uma conta sem contrato ficaria no último preço.

**Feito: metas.** A rota `/carteira/distribuicao` virou "Distribuição e metas": a
distribuição-alvo por classe e, abaixo, as três metas do investidor. Tudo fica em
`investor_plans`, uma linha por usuário.

- **A distribuição-alvo saiu do `localStorage` para a API** (`GET /plan`,
  `PUT /plan/targets`). O store continua sendo o que os componentes leem e
  escrevem; `PlanSync`, no layout das rotas logadas, faz a ponte. Ao entrar, a
  meta gravada substitui a do dispositivo. Sem nada gravado e com meta antiga no
  navegador, é ela que sobe, para quem já usava não perder o que configurou. Cada
  mudança grava com 600 ms de espera, então dez cliques no "+" viram uma gravação.
- **Metas opcionais, sem projeção** (`api/src/portfolio/goals.ts`, puro):
  - **renda passiva mensal** contra a média de proventos dos últimos 12 meses,
    a mesma da página de proventos. Sem cotações ligadas, a tela diz que não há
    como comparar, em vez de mostrar 0%;
  - **patrimônio investido até uma data**: quanto falta e o aporte mensal que
    fecha a diferença **sem contar rendimento**. É um piso que não promete nada,
    em vez de uma projeção com taxa suposta;
  - **aporte mensal**: compras e depósitos do mês menos vendas e resgates, a
    média de 12 meses e em quantos meses a meta foi batida. Trocar um CDB por
    ações não conta como aporte; um depósito no caixa conta.
- **O progresso mora sob a chave `wallet`** do TanStack Query: um lançamento novo
  invalida a carteira e, com ela, as metas.

A etapa 5 está completa.

### Etapa 6 — Tesouro Direto real ✅

- [x] **Preço diário** do Tesouro Transparente: um CSV (~15 MB) com o PU de todos os
  títulos desde 2002, gratuito e sem chave. A sincronização baixa o arquivo uma vez
  para todos os títulos da instalação, no máximo a cada 6 h, e guarda só as linhas
  deles. O formulário usa o mesmo arquivo, em cache por uma hora.
- [x] **Código canônico** `TD-<TIPO>-<ANO>` (`TD-IPCA-2035`, `TD-IPCA-JS-2045`,
  `TD-SELIC-2029`). O nome digitado ("Tesouro IPCA+ 2035", "NTN-B Principal 2035",
  "LFT 2029") vira o código no lançamento e na importação. A migration 0006 religa
  os títulos já lançados.
- [x] **Busca de títulos** no formulário quando o tipo é Tesouro: só os títulos à
  venda ou ainda não vencidos, por ordem de vencimento.
- [x] **Cupons semestrais como proventos** (tipo `juros`), calculados e não
  baixados. Prefixado com Juros: R$ 48,808848 por título em 1/1 e 1/7. IPCA+ com
  Juros: 2,956301% do VNA (R$ 1.000 em 15/07/2000 corrigido pelo IPCA) no dia e mês
  do vencimento e seis meses depois. Conferidos contra a queda do PU no dia do
  cupom. O IR é regressivo, compra a compra, pela idade de cada uma.
- [x] **IR estimado na venda**: o campo de custos mostra o IR que o Tesouro reteria,
  por lote (mais antigo primeiro), com um botão "usar".
- IGPM+ com Juros (fora de venda desde 2006), Renda+ e Educa+ não têm pagamentos
  modelados: valem pelo preço, sem fluxo antes do vencimento.
- Correção junto: o Banco Central repete o mês onde as janelas de 10 anos se
  encontram, e a gravação recusava a série inteira. Agora fica uma linha por data.

### Etapa 7 — Imposto de renda ✅

Card "Imposto de renda" em `/relatorios`, com seletor de ano, alimentado por
`GET /api/tax?year=`. Cálculo puro em `api/src/portfolio/income-tax.ts`, a partir
dos lançamentos, com as regras da IN RFB 1.585/2015 e da Lei 14.754/2023:

- [x] **Apuração mensal** por custo médio com taxas. Ações isentas em mês de vendas
  até R$ 20 mil (o prejuízo do mês isento continua compensável); ETF, BDR e units a
  15% sem isenção; FII a 20%; day trade (compra e venda do mesmo ativo no mesmo dia,
  contra as compras do dia) a 20%. Três estoques de prejuízo separados, que atravessam
  os anos.
- [x] **IRRF** de 0,005% das vendas (só quando passa de R$ 1) e 1% do ganho do dia
  em day trade, descontado do imposto; a sobra vale até dezembro.
- [x] **DARF** 6015 (bolsa) e 4600 (cripto), vencendo no último dia útil do mês
  seguinte (sem feriados); abaixo de R$ 10 soma no mês seguinte.
- [x] **Cripto** isento em mês de vendas até R$ 35 mil, 15% acima, sem compensar
  prejuízo. Corretora no exterior (apuração anual) não é distinguida.
- [x] **Exterior** (ações, REITs e ETFs fora da B3): 15% anual sobre ganhos e
  dividendos, com crédito do imposto retido lá fora e prejuízo de anos anteriores.
- [x] **Bens e direitos** em 31/12 dos dois anos, pelo custo, com grupo-código quando
  ele é certo (03-01, 04-01, 04-02, 04-03, 06-01, 07-03, 08-01/02/03) e "conferir"
  quando depende do produto. Discriminação pronta para colar.
- [x] **Rendimentos**: isentos (dividendos, FII, ganho de ações até R$ 20 mil, cripto
  até R$ 35 mil) e de tributação exclusiva (JCP e cupons do Tesouro), dos proventos
  creditados no ano.
- [x] CSV da apuração mensal e de bens e direitos.
- Fora: opções, termo, futuros, aluguel de ações, bonificação e subscrição; o CNPJ
  da fonte (vem do informe da corretora); renda fixa, fundos e previdência, que
  têm imposto retido na fonte e informe próprio.

### Etapa 8 — Conteúdo real ou nenhum ✅

- [x] **Sem mock.** `lib/api/transport.ts` só fala com a API; `lib/api/mock.ts` e seus
  testes saíram, junto com a latência artificial.
- [x] **Análises removidas** (`/analises`, `/analises/[slug]`, `AnalysisPosts`): eram
  textos assinados por analistas que não existem, com números de mercado inventados.
  A ação rápida e o atalho da paleta de comandos apontam agora para Proventos.
- [x] **Guias removidos** (`LearningGuides`): cards sem texto por trás, com selo de
  "exclusivo".
- [x] **Proteção patrimonial removida**: card que prometia uma criptografia a ativar.
  Ninguém o montava; a segurança real fica no Perfil.
- [x] **Glossário** em `src/content/glossary.ts`, ampliado para 30 termos com os
  conceitos que o painel usa (preço médio, TWR, TIR, VNA, IR regressivo, DARF, day
  trade, isenção de R$ 20 mil, come-cotas, PTAX, FGC…).
- [x] **Modelos de distribuição** em `src/content/model-portfolios.ts`, no lugar de
  "Carteiras recomendadas": mesma comparação e o mesmo "usar como minha meta", com o
  aviso de que são ponto de partida e não recomendação.

### Etapa 9 — Pronto para distribuir ✅

- [x] **Layout do Início na conta.** Coluna `layout` (JSONB) em `investor_plans`,
  migration 0007, `PUT /api/plan/layout`. `LayoutSync` faz a ponte com o
  `layout-store`, como a `PlanSync` faz com as metas: ao entrar, o da API vence;
  sem nada gravado, o do aparelho sobe; cada mudança grava depois de 800 ms.
- [x] **Backup e restauração pelo painel** (card no Perfil). `GET
  /api/wallet/backup` devolve um JSON (`hynor-backup`, versão 1) com ativos,
  contratos de renda fixa, lançamentos em colunas, metas e layout — cotações não,
  voltam sozinhas. `POST /api/wallet/backup/restore` pede a senha de novo, valida o
  arquivo inteiro (ativo repetido, lançamento incompleto, venda maior que a
  posição) e troca a carteira numa transação só. Exportar, restaurar e exportar de
  novo dá o mesmo arquivo.
- [x] **Primeiros passos** (`/comecar`), para onde o Configurar leva: proteger a
  conta, trazer a carteira, definir metas. Cada passo lê o estado real da conta.
  Também na paleta de comandos.
- [x] **Proventos no Início** no lugar do enfeite "Proteja seu patrimônio", a
  última posição do bento que ainda era placeholder.
- [x] **Instalação e atualização do zero**: clone do GitHub, `docker compose up`,
  conta e lançamentos na versão anterior, atualização com `git pull` e
  `docker compose up -d --build`, dados intactos e migration aplicada.
- Correção junto: o Configurar mandava para `/entrar` logo depois de criar a conta
  (o status virava "configurado" antes do redirecionamento); agora só quem chega
  com a instalação já configurada é mandado embora.

### Próximas

Etapas 6 a 9 concluídas em 05/12/2026, na ordem decidida pelo usuário.

Fora do escopo, por decisão do usuário em 05/12/2026: bens fora do mercado
financeiro (imóveis, veículos) e dívidas.
