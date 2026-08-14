# 07 — Marca

## Arquivos

**Originais recebidos** — `docs/reference/brand/`. Referência de conferência, não
são consumidos pela aplicação (têm fundo chapado, sem transparência):

| Arquivo | Conteúdo |
| --- | --- |
| `madsen-symbol-silver.png` | Símbolo prateado sobre preto, 1080² |
| `madsen-lockup-black.png` | Lockup preto sobre branco, 1080² |
| `madsen-lockup-silver.png` | Lockup prateado sobre preto, 1080² |

**Assets de produção** — `public/brand/`, vetorizados a partir dos originais:

| Arquivo | viewBox | Uso |
| --- | --- | --- |
| `madsen-symbol.svg` | `0 0 354 325` | Símbolo em `currentColor` |
| `madsen-symbol-silver.svg` | `0 0 354 325` | Símbolo com gradiente metálico |
| `madsen-lockup.svg` | `0 0 725 272` | Lockup em `currentColor` |
| `madsen-lockup-silver.svg` | `0 0 725 272` | Lockup com gradiente metálico |

**Componente** — `src/components/layout/Logo.tsx` (cópia idêntica em
`docs/reference/brand/`). É a forma preferida de usar a marca: SVG inline, sem
requisição de rede.

É um **Client Component**, por causa do `useId`. Tentei mantê-lo no servidor com um
id fixo de gradiente, e isso falhou em silêncio: o header renderiza duas instâncias
(lockup no desktop, símbolo no mobile) e esconde uma com `display:none`. Toda
referência `url(#id)` resolve para a primeira definição do documento — que estava
dentro do SVG escondido — e o preenchimento simplesmente não pintava. O logo sumia
no mobile. Não volte a usar id fixo.

```tsx
<Logo className="h-11 w-auto" />                    // header
<Logo variant="symbol" tone="current" title={null} />// espaços apertados
```

## Geometria

O símbolo é um "M" de hastes verticais retas com um entalhe em V no topo, e o vão
inferior direito é ocupado por um gráfico de barras ascendentes.

| Medida | Valor (unidades do viewBox de 354×325) |
| --- | --- |
| Largura das hastes verticais | 63 |
| Vértice do entalhe superior | `(177, 148)` |
| Vértice inferior do chevron | `(177, 221)` |
| Encontro dos braços com as hastes | `y = 127` |
| Barras (esq. → dir.) | `x 109–156`, `168–214`, `227–274` |
| Vãos entre barras | 12–13 |

**As três barras têm o topo inclinado e são colineares** — o topo de todas repousa
sobre uma única reta que sobe da esquerda para a direita, `y = 199 + (274 − x) ×
0,686`. É um único ramp diagonal fatiado por vãos verticais, não três barras de
topo plano. Preservar isso é o que faz a leitura de "gráfico ascendente" funcionar.

Verificação: a vetorização foi conferida contra o original por diff de pixel — a
divergência é uma borda de 1px em todo o contorno, ou seja, anti-aliasing, sem
qualquer desvio estrutural.

## Gradiente metálico

Não é um gradiente único atravessando a marca: **cada haste vertical escurece na
aresta externa**, e o miolo é branco puro. Um gradiente linear horizontal com platô
central reproduz o efeito, porque as hastes ocupam exatamente as extremidades:

| Offset | Cor | Posição na marca |
| --- | --- | --- |
| 0 | `#A9A9A9` | aresta externa esquerda |
| 0.155 | `#F3F3F3` | aresta interna da haste esquerda (x ≈ 63) |
| 0.19 – 0.81 | `#FFFFFF` | chevron e barras |
| 0.845 | `#F3F3F3` | aresta interna da haste direita (x ≈ 291) |
| 1 | `#A9A9A9` | aresta externa direita |

O wordmark do lockup prateado usa `#E8E8E8` chapado — não gradiente.

## Uso no header

Conforme o mockup: símbolo prateado à esquerda, "Madsen Capital" quebrado em duas
linhas ao lado. Isso é exatamente o lockup, então use `<Logo />` inteiro — não
componha símbolo + texto em Inter. O wordmark tem tipografia própria, geométrica,
distinta da fonte do produto; recompô-lo com Inter descaracteriza a marca.

Altura no header: **44px**, alinhada à altura dos botões circulares.

## Regras

1. **Nunca redesenhe o wordmark com fonte do sistema.** Use o vetor.
2. **Nunca aplique o gradiente metálico sobre fundo claro** — foi calibrado para
   `#0A0A0A`. Em fundo claro, use `tone="current"`.
3. **Não distorça:** a proporção do símbolo é 354:325 e a do lockup 725:272.
   Sempre `w-auto` com altura definida, ou vice-versa.
4. **Área de respiro mínima:** metade da largura de uma haste (≈ 31 unidades do
   viewBox do símbolo) em todos os lados.
5. **Os dois lockups originais divergem em 9px de espaçamento** entre símbolo e
   wordmark (725 vs 716 de largura). Adotamos o do `madsen-lockup-black.png` como
   canônico. Se receber uma versão oficial em vetor, substitua e refaça o diff.
