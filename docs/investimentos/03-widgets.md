# 03 — Widgets

Oito widgets. Cada seção lista as medidas exatas; onde não houver medida, siga o
mockup em `reference/mockup.png`.

---

## 1. Sentimento do mercado

O elemento mais autoral do produto. SVG puro — nenhuma biblioteca de gráfico
entrega o halo gaussiano nem o marcador de ponta.

> **Correção da especificação original.** Três números estavam errados, todos
> corrigidos por ajuste de círculo aos pixels do mockup:
>
> | | Texto original | Medido |
> | --- | --- | --- |
> | Varredura do arco | 180° | **158°**, de 191° a 349° |
> | Espessura do traço | 16px | **36px** |
> | Raio do marcador | 11px | **21px** |
>
> A varredura é o que mais importa: com 180° a ponta arredondada cai em
> (39, 456) e atravessa a base do card. Com 191°/158° ela cai em (43, 421) —
> exatamente o x mínimo e o y máximo dos pixels verdes do mockup.

**Geometria.** Centro em (238, 438) nas coordenadas do mockup, raio **181**,
traço de **36px**, `stroke-linecap: round`. O arco cobre **158°**, simétricos em
torno da vertical.

**O número não é central.** Fica no canto superior esquerdo, logo abaixo do
título — não dentro do arco.

**Trilha de fundo.** `--color-border`, tracejada com `stroke-dasharray: 2 7` — 2px
de traço, 7px de espaço. Cria uma textura pontilhada sutil, não um traço contínuo
esmaecido.

**Arco ativo.** Medido, o traço é praticamente monocromático — (79, 206, 94) do
começo ao fim. O gradiente lima → verde da especificação original não existe no
mockup; sobrou só um clareado sutil na largada (`#4ADE80` → `#22C55E`), o
suficiente para o arco não parecer chapado.

O halo vem de `<feGaussianBlur stdDeviation="9">` numa camada duplicada por trás
do traço nítido. A camada nítida vai por cima, sem filtro.

**Marcador de ponta.** Círculo de raio **21px**, preenchido em verde escuríssimo
(`#0B2E17`), contornado em **4px** de `--color-up`. Como o raio supera a metade da
espessura do traço (18px), ele transborda de leve o arco — é assim no mockup.

**Animação.** `stroke-dashoffset` do valor total até o valor final, duração
**1100ms**, easing `cubic-bezier(0.16, 1, 0.3, 1)`. Sob `prefers-reduced-motion`,
renderiza direto no estado final.

**Número.** 48px peso **300** — deliberadamente leve, para contrastar com a
robustez do arco. Ancorado no canto superior esquerdo, abaixo do título. O símbolo
`%` aparece ao lado em 22px, **alinhado ao topo** do número
(`align-items: flex-start`), não ao baseline.

**Frase interpretativa.** Curta, ancorada no canto **inferior direito** da área do
card, 13px `--color-text-muted`, `max-width: 170px`, duas linhas. Ex.: "Mercado
caminhando para alta no curto prazo."

**Acessibilidade.** `role="img"` com `aria-label` completo:
`"Sentimento do mercado: 68 por cento. Mercado caminhando para alta no curto prazo."`

---

## 2. Performance da carteira

Linha branca de **1,5px** com preenchimento de área sutil, sem grid e sem eixo Y —
o traço, a área e as datas no eixo X.

**Densidade.** Intencionalmente alta: ~**120 amostras** para o recorte de 1M. O
ruído natural da série deve aparecer como textura visual, não como curva suavizada.
Por isso `type="linear"` no Recharts — **nunca** `monotone`.

> **Correção.** O texto dizia "sem preenchimento de área". Há sim: medindo acima e
> abaixo do traço no mockup, o fundo passa de 13 para ~30 logo abaixo da linha e
> decai até 14 em ~150px. É um gradiente vertical de branco a ~8% desaparecendo.

**Rótulos do eixo.** Recuados 4,5% de cada ponta. A série sangra até a borda do
card, mas rótulos nos índices 0 e n−1 ficam centrados na borda do plot e são
cortados pela metade.

**Seletor de período.** Pills `1D · 7D · 1M · 1Y · Tudo` num trilho afundado
`--color-surface-sunken`, posicionado no topo do card à direita do título. O item
ativo **inverte completamente**: fundo branco, texto preto.

**Tooltip (hover).**

- Pill branca com texto preto, bico apontando para baixo e `--shadow-tooltip`,
  ancorada no **topo** do gráfico — só o eixo horizontal acompanha o cursor;
- linha vertical **tracejada** em `--color-focus` cobrindo toda a altura do plot,
  o que liga a tooltip ao ponto;
- ponto circular branco sobre a linha na posição do cursor;
- o rótulo de data correspondente muda de `--color-text-faint` para
  `--color-text` — foco progressivo ao longo da varredura horizontal.

**Eixo X.** 7 rótulos em `--color-text-faint`, formato `dd MMM` abreviado pt-BR
("12 Abr", "19 Abr"…).

---

## 3. Proteja seu patrimônio

> Removido na fase 2, etapa 8: o card prometia uma proteção que não existia. A segurança
> real (2FA, sessões) fica em `/perfil`. Na etapa 9 a posição passou a ser do resumo de
> Proventos (`DividendsSummary`, id `dividends`). A especificação abaixo é histórica.

Rompe o padrão cromático. Fundo `--gradient-protection`, sem borda.

**Badge.** Pill translúcida em `rgba(0,0,0,0.28)` com `backdrop-filter: blur(8px)`,
exibindo o status precedido por ícone de escudo: "Proteção: Ativa".

**Título.** 26px peso 600, branco puro, quebrado **manualmente** em duas linhas
("Proteja seu" / "patrimônio") para preservar a silhueta do mockup — não confie na
quebra automática.

**Parágrafo.** Branco a 82% de opacidade, 14px: "Ative a proteção da sua conta com
criptografia de nível institucional."

**CTA.** Pill de fundo branco puro com texto quase preto (`#0A0A0A`) e ícone de
seta à direita: "Ativar proteção".

**Objeto.** Render tridimensional de cadeado metálico, iluminado por fonte superior,
**sangrando 12% para fora** dos limites do card à direita, com `--shadow-object`
que o ancora visualmente. Requer `overflow: visible` no card e `z-index` controlado
para não cobrir o card vizinho.

**Dispensável.** Botão de fechar (`X`) no canto superior direito e menu de
reticências para opções secundárias. Ao fechar, o widget sai do layout e o id é
gravado como dispensado no `layout-store`.

---

## 4. Atividade de negociação

Heatmap de **7 linhas × 30 colunas** = 210 células, materializando sete meses de
operações.

**Célula.** **13×13px**, `--radius-cell` (3px), gap de **3px**. Cada uma é um
`<button>` real — não `<div>` — com rótulo acessível:
`"12 de março de 2026, 4 operações"`.

> **Correção da especificação original — e do mockup.** Nenhum dos dois fechava.
>
> | Geometria | Largura | Cabe em 489px? | Janela |
> | --- | --- | --- | --- |
> | Texto original: 30 × 14px, gap 4 | 536px | **não** | 7 meses |
> | Mockup: 21 × 20px, gap 4 | 500px | **não** | 4,8 meses |
> | **Adotado: 30 × 13px, gap 3** | **477px** | sim | 7 meses |
>
> Num heatmap de contribuição as sete linhas são os dias da semana, então cada
> coluna é uma semana e sete meses exigem 30 colunas. O mockup desenhou 21
> colunas — 21 semanas, menos de cinco meses — mas rotulou sete meses embaixo.
> Preservamos a janela que o texto e os próprios rótulos do mockup afirmam; o
> que cedeu foi o tamanho da célula.

Com 13px o grid ocupa 109px de altura numa área de ~160px. O bloco é
**centralizado verticalmente** — esticar as células perderia o formato quadrado.

**Rótulos de mês.** Numa grade com o mesmo `grid-template-columns` do heatmap,
cada rótulo começando na coluna em que o mês começa. Distribuí-los com
`justify-between` os faria apontar para o mês errado.

**Cor.** Escala de 7 níveis de `01-design-tokens.md`.

**Distribuição.** Enviesada para baixo por `Math.pow(Math.random(), 2.1)`, o que
reproduz o comportamento real de um investidor: muitos dias vazios, poucos dias
intensos. Uma distribuição uniforme produz um retângulo visualmente morto.

**Hover.** `scale(1.25)` e anel branco translúcido (`box-shadow: 0 0 0 2px
rgba(255,255,255,0.25)`), 160ms.

**Meses.** Abaixo do grid, abreviações distribuídas em 11px `--color-text-faint`:
Nov, Dez, Jan, Fev, Mar, Abr, Mai.

**Expandir.** Ícone no cabeçalho abre modal com detalhamento diário e **alternativa
em tabela** para leitores de tela — a tabela não é opcional, é o caminho de acesso
ao dado para quem não enxerga o grid.

---

## 5. Ações rápidas

Linha de **4 tiles** de proporção quadrada, `--radius-tile` (20px).

**Tile.** ~80 × 80px, fundo na cor da própria categoria a **10%** de opacidade,
borda 1px na mesma cor a **20%**.

**Disco.** Entre o tile e o ícone há um **círculo de 44px** na cor da categoria,
com opacidade maior que a do tile. A especificação original omitia esse disco; ele
está claramente presente nos quatro tiles do mockup e é o que dá peso ao ícone.

**Ícone.** 26px na cor plena da categoria, com halo — no mockup o traço tem bloom
que satura para quase branco no núcleo. Reproduzido com `drop-shadow` na mesma cor.

**Rótulo.** 13px branco, **fora** do tile, centralizado abaixo, com 10px de gap.

**Hover.** Todo o conjunto (tile + rótulo) escala **1.04**.

| Ação | Cor | Ícone |
| --- | --- | --- |
| Investir | `--color-asset-stocks` | `CirclePlus` |
| Transferir | `--color-asset-etf` | `ArrowLeftRight` |
| Relatórios | `--color-asset-fixed` | `FileText` |
| Proventos | `--color-asset-reit` | `HandCoins` |

---

## 6. Destaques do mercado

Lista de **4 linhas** separadas por divisores de 1px `--color-border` — **sem borda
na primeira linha**.

Uma grade de quatro colunas — `32px / 1fr / 150px / 84px` — compartilhada pela
lista e pelo esqueleto:

1. avatar circular de **32px** (bandeira ou logo do ativo);
2. símbolo em 14px peso 500;
3. valor em 14px;
4. variação com seta, em 14px.

> **Correção da especificação original.** O texto pedia o valor "alinhado à
> direita". No mockup, valor e variação são **alinhados à esquerda** dentro de
> colunas fixas — é por isso que "126.102 pts" e "R$ 5,12" começam no mesmo x e as
> quatro setas se empilham, apesar das larguras muito diferentes. Alinhar à direita
> desalinharia as setas.

As linhas usam `flex-1` sem padding vertical próprio. Padding fixo (`py-3`) somado
à altura do avatar empurrava o card de 219px para 318px e deformava o grid inteiro.

**O valor de índice não leva `data-sensitive`**: é cotação pública, não patrimônio
do usuário. Borrá-lo no modo privacidade seria errado.

Link "Ver todos" no cabeçalho conduz a `/mercado`.

Dados de referência: IBOV `126.102 pts +1,25%`, DÓLAR `R$ 5,12 −0,35%`,
IFIX `3.267 pts +0,78%`, S&P 500 `5.221 pts +0,91%`.

---

## 7. Meu portfólio

Protagonista da coluna direita e o único widget que ocupa **duas fileiras**.

Ordem vertical dos elementos:

1. **Cabeçalho** — título "Meu portfólio" e botão pill "+ Aportar" à direita, que abre o lançamento.
2. **Valor total** — 34px peso 600, com a pill de rentabilidade (`↑ 17,85%`)
   alinhada ao **topo** à direita, não ao centro.
3. **Rótulo de contexto** — 12px `--color-text-muted`: "Rentabilidade no mês".
4. **Sparkline** — linha branca, altura **70px**, sem eixos, com um ponto circular
   marcando a posição atual.
5. **Barra de alocação** — altura **8px**, segmentos proporcionais **totalmente
   arredondados** e separados por gap de **3px**. A barra segmentada lê muito mais
   limpo que uma contínua; não a substitua por um stack sem gap.

   > **O mockup desenha 4 segmentos, mas a legenda ao lado lista 5 classes** — o
   > azul dos ETFs não aparece na barra, e as larguras batem com 30/25/25/5
   > normalizados. É erro do comp: implementamos os 5 segmentos proporcionais,
   > cada um na cor da bolinha correspondente da legenda. Segmento e bolinha
   > precisam ter a mesma cor, senão a legenda deixa de explicar a barra.
6. **Legenda vertical** — uma linha por classe:
   - bolinha de **8px** na cor da classe;
   - nome em 14px peso 500;
   - percentual em 12px `--color-text-muted` logo **abaixo** do nome;
   - valor monetário alinhado à direita.
7. **Botão de largura total** em `--color-surface-sunken`: "Ver todos os ativos"
   com chevron à direita.

Dados de referência: total `R$ 249.196,00`; Ações Brasil 30% `R$ 74.758,80`;
ETFs Internacionais 15% `R$ 37.389,60`; FIIs 25% `R$ 62.299,00`; Renda Fixa 25%
`R$ 62.299,00`; Cripto 5% `R$ 12.449,60`.

---

## 8. Últimas atividades

Lista de operações recentes.

**Avatar.** Quadrado de **38px**, `--radius-avatar` (12px), contendo o logo real do
ativo — não inicial em círculo colorido.

**Direita.** Valor com **sinal explícito** em `--color-up` ou `--color-down`, e
abaixo dele o timestamp relativo em pt-BR.

**Timestamps.** `"Hoje, 10:35"`, `"Ontem, 14:22"`, `"23 mai, 16:45"` — sempre
convertidos de UTC para o fuso do usuário **na camada de apresentação**, nunca no
armazenamento. Implementar em `lib/format.ts` como `formatRelativeDateTime`.

Link "Ver todas" no cabeçalho.

Dados de referência: MXRF11 `+R$ 1.250,00`; ITUB4 `−R$ 980,00`;
Compra BTC `−R$ 500,00`; XPML11 `+R$ 320,00`.
