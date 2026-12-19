# 05 — Estados, privacidade e acessibilidade

## Modo privacidade

Global, controlado por Zustand com persistência, alternável pelo atalho
`⌘ Shift H` ou pelo ícone de olho no cabeçalho.

Quando ativo, um atributo no elemento raiz aplica o efeito:

```css
html[data-privacy="on"] [data-sensitive] {
  filter: blur(7px);
  user-select: none;
  pointer-events: none;
}
```

**Por que blur e não máscara de pontos.** O blur preserva integralmente o layout,
evitando reflow visível na alternância. Substituir valores por `••••` muda a largura
do texto e faz a tela inteira saltar — inaceitável num produto financeiro.

Todo nó que exibe valor monetário ou percentual de patrimônio precisa de
`data-sensitive` **no momento em que é escrito**. Retrofitar isso depois exige
varrer a árvore inteira.

## Estados de carregamento

**Nunca use spinner genérico.** Cada widget declara seu próprio skeleton, com a
mesma geometria do conteúdo final — o arco do gauge vira um arco cinza, a lista de
destaques vira quatro linhas com bloco circular e duas barras.

Shimmer percorre de `--skeleton-from` (`#1A1A1A`) para `--skeleton-to` (`#242424`).
Jamais tons claros: sobre preto produzem um flash agressivo.

## Estados vazios

Estrutura fixa, em `components/ui/EmptyState.tsx`:

- ícone circular sobre fundo `--color-surface-sunken`;
- título em 14px `--color-text`;
- descrição em 13px `--color-text-muted`;
- ação sugerida (botão pill).

## Estados de erro

Mesma estrutura do vazio, com ícone de alerta em `--color-down` e botão de nova
tentativa que chama `refetch()` do TanStack Query.

## Acessibilidade

**Cor nunca carrega informação sozinha.** Um daltônico protanope não distingue
`#22C55E` de `#F04438`, então a direção precisa de um segundo canal.

> **Correção da especificação original.** O texto inicial pedia seta **e** sinal
> aritmético (`↑ +1,25%`). O mockup mostra só a seta (`↑ 1,25%`) nos percentuais,
> e a seta sozinha já satisfaz o requisito — o sinal é redundante. Seguimos o
> mockup. Valores **monetários** mantêm o sinal explícito (`+R$ 1.250,00`,
> `−R$ 980,00`), também como no mockup.
>
> A seta resolve para quem enxerga, mas leitor de tela não anuncia glifo de seta de
> forma confiável — pode ler "seta para cima" ou simplesmente pular. Por isso o
> componente `Variation` insere a direção por extenso num `sr-only`: o resultado
> lido é "alta de 1,25%".

O sinal de menos é **U+2212**, não o hífen-menos do ASCII. Em Inter ele tem a
largura dos dígitos tabulares; o hífen é mais estreito e desalinha a coluna de
valores — exatamente o defeito que `tabular-nums` existe para evitar.

**Gauge.** `role="img"` com rótulo descritivo completo, incluindo o número e a frase
interpretativa.

**Heatmap.** Cada célula é `<button>` com `aria-label` contendo data e número de
operações. O modal de expansão oferece **alternativa tabular** — `<table>` real com
`<caption>` e cabeçalhos, não uma reimplementação visual do grid.

O grid usa **foco rotativo**: só uma célula fica na ordem do Tab, e as setas movem
entre elas — baixo e cima andam um dia, direita e esquerda uma semana, Home e End
vão às pontas. Sem isso o heatmap sozinho responde por 210 paradas de Tab, e
alcançar o card seguinte pelo teclado exige atravessar sete meses de operações uma
tecla por dia.

**Gráficos do Recharts.** Ele deixa o `<svg>` focável para oferecer navegação por
setas entre os pontos, e emite um `<title>` vazio junto — o resultado é uma parada
de foco sem nome.

E não é só o `<svg>`: ele põe `tabindex` em grupos internos, e o user-agent desenha o
anel de foco **azul** deles no clique — cinco pixels de cor de outro produto por cima do
card. Daí a regra global `svg :focus:not(:focus-visible) { outline: none }`: o foco de
verdade vive nos controles HTML, que mantêm o contorno de 2px em `--color-focus`.

Gráfico que carrega informação recebe `title` e `desc`. Gráfico decorativo, como o
sparkline do portfólio, recebe `accessibilityLayer={false}` e `aria-hidden` — nunca
`aria-hidden` sozinho: nó focável dentro de subárvore oculta é pior que o defeito
original. E gráfico que tem controles HTML próprios, como as barras clicáveis de
proventos, dispensa a camada: ela só somaria um `tabindex` sem estado ao lado de botões
que já o têm.

**O que não é sensível.** `data-sensitive` cobre valor monetário e percentual de
patrimônio. Índice de mercado e sentimento do mercado não entram — são dados
públicos. E marcar só o número do gauge seria pior que não marcar nada, porque o
arco logo abaixo desenha o mesmo valor e não borra junto.

**Foco visível.** Contorno de 2px em `--color-focus` com deslocamento:

```css
:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}
```

Branco puro seria agressivo sobre preto. `--color-focus` (`#3A3A3A`) é suficiente
contra as superfícies do produto.

**Drag & drop.** Reordenação por teclado obrigatória, com anúncios em `aria-live`
(ver `02-layout.md`).

**Movimento.** Todas as animações de desenho de arco e entrada de card ficam
condicionadas à ausência de `prefers-reduced-motion: reduce`.

**Contraste.** Alvo AA em todo texto que carrega informação. `--color-text-faint`
é a única exceção deliberada, restrita aos três usos listados em
`01-design-tokens.md`.
