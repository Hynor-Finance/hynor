# 01 — Design tokens

Todos os valores abaixo vivem em `src/styles/theme.css` dentro do bloco `@theme`.
Nenhum deles deve aparecer literalmente em componente.

## Marca

Cores da Hynor (lima `#B6F23C`, verde `#4FD76A`, verde-água `#07BD90`, petróleo `#002E36`,
grafite `#282F33`, papel `#FCFAF8`) e o degradê `--gradient-brand` — ver `07-marca.md`.

## Superfícies

| Token | Valor | Uso |
| --- | --- | --- |
| `--color-bg` | `#061214` | Fundo global. Preto puxado para o petróleo da Hynor |
| `--color-surface` | `#0C1A1D` | Card. Emerge do fundo por elevação tonal |
| `--color-surface-sunken` | `#091618` | Trilho do seletor de período, botão "Ver todos os ativos", ícone de estado vazio |
| `--color-surface-dock` | `#13252A` | Dock flutuante, aplicada com 95% de opacidade |
| `--color-border` | `#172A2E` | Borda de 1px dos cards, divisores de lista, trilha tracejada do gauge |
| `--color-focus` | `#2C474D` | Anel de foco e linha vertical tracejada do tooltip |

Branco puro como anel de foco seria agressivo sobre preto — por isso `#2C474D` com
offset, não `#FFFFFF`.

## Texto — três degraus, sem quarto

| Token | Valor | Uso exclusivo |
| --- | --- | --- |
| `--color-text` | `#FCFAF8` | Números monetários, títulos, valores em foco |
| `--color-text-muted` | `#8B9C9F` | Rótulos, descrições, legendas. Contraste 6,2:1 sobre `--color-surface` |
| `--color-text-faint` | `#5A6C70` | **Só** eixos de gráfico, abreviações de mês no heatmap, timestamps relativos |

`--color-text-faint` fica abaixo do contraste mínimo. Só é aceitável porque a
informação que carrega é redundante com outro elemento visível na mesma tela.
Nunca use para dado essencial.

## Direção de mercado

| Token | Valor | Uso |
| --- | --- | --- |
| `--color-up` | `#4FD76A` | Alta |
| `--color-down` | `#F04438` | Baixa |

Ambos foram deliberadamente clareados em relação aos tons padrão do Tailwind para
atingir AA contra o cinza carvão dos cards. Não substitua por `green-500`/`red-500`.

## Classes de ativo

Consistentes em todo o produto — barra de alocação, legenda do portfólio, ações
rápidas, gráficos futuros.

| Token | Valor | Classe |
| --- | --- | --- |
| `--color-asset-stocks` | `#4FD76A` | Ações Brasil |
| `--color-asset-etf` | `#3B82F6` | ETFs Internacionais |
| `--color-asset-reit` | `#EAB308` | Fundos Imobiliários |
| `--color-asset-fixed` | `#8B5CF6` | Renda Fixa |
| `--color-asset-crypto` | `#F43F5E` | Cripto |

As seis abaixo existem para a **distribuição-alvo**: dá para definir meta de uma
classe antes de ter qualquer posição nela, e cada linha da configuração precisa de
cor própria. Nunca carregam texto — valem as regras de contraste de superfície, não
as de tipografia.

| Token | Valor | Classe |
| --- | --- | --- |
| `--color-asset-bdr` | `#06B6D4` | BDRs |
| `--color-asset-stocks-us` | `#14B8A6` | Stocks |
| `--color-asset-reits-us` | `#F59E0B` | REITs |
| `--color-asset-funds` | `#6366F1` | Fundos de Investimentos |
| `--color-asset-pension` | `#EC4899` | Previdência |
| `--color-asset-cash` | `#84CC16` | Caixa e reserva |
| `--color-asset-treasury` | `#F97316` | Tesouro Direto |
| `--color-asset-other` | `#94A3B8` | Outros |

## Proteção patrimonial

| Token | Valor |
| --- | --- |
| `--gradient-protection` | `linear-gradient(135deg, #E8492B 0%, #B33018 100%)` |

Único ponto de calor cromático da tela. Existe para puxar o olho ao CTA mais
importante — por isso nenhum outro card pode ganhar gradiente.

## Heatmap — escala de 7 níveis

| Nível | Valor |
| --- | --- |
| 0 | `#0F1F21` |
| 1 | `#113A35` |
| 2 | `#0F5A47` |
| 3 | `#137D56` |
| 4 | `#3FA356` |
| 5 | `#7FCB4A` |
| 6 | `#B6F23C` |

Do oliva escuríssimo ao amarelo luminoso. A distribuição dos níveis é enviesada
para baixo (ver `03-widgets.md`): muitos dias vazios, poucos dias intensos.

## Skeleton

| Token | Valor |
| --- | --- |
| `--skeleton-from` | `#13232A` |
| `--skeleton-to` | `#1B2F35` |

Jamais tons claros. Sobre preto, um shimmer claro produz flash agressivo.

## Tipografia

Família: **Inter** (fallback: Geist, General Sans, system-ui). Sans moderna de baixa
personalidade — o produto não pede tipografia expressiva.

Três pesos, só três:

| Peso | Uso |
| --- | --- |
| 400 | Corpo, descrições |
| 500 | Rótulos, ênfase leve, símbolos de ativo |
| 600 | Números protagonistas, títulos, saudação |

**Tracking.** Todo texto **de 20px para cima** recebe `letter-spacing` entre `-0.02em`
e `-0.03em`. Abaixo de 20px, tracking normal.

**Tabular-nums.** Aplicado globalmente em `body`:

```css
font-variant-numeric: tabular-nums;
```

Sem isso, valores em listas verticais dançam horizontalmente a cada atualização de
cotação e a percepção de precisão financeira se desfaz.

Não duplique em `font-feature-settings: "tnum" 1`. Essa forma tem precedência
maior e não pode ser revertida por nenhum descendente — o efeito colateral é que
nem uma demonstração do defeito consegue desligá-la.

### Escala aplicada

| Elemento | Tamanho | Peso | Cor |
| --- | --- | --- | --- |
| Número do gauge | 48px | 300 | `--color-text` |
| Símbolo `%` do gauge | 22px | 300 | `--color-text`, alinhado ao topo |
| Valor total do portfólio | 34px | 600 | `--color-text` |
| Título da rota / saudação | 18px | 600 | `--color-text` |
| Título do card de proteção | 26px | 600 | branco puro |
| Título de card | 16px | 500 | `--color-text` |
| Símbolo de ativo | 14px | 500 | `--color-text` |
| Nome de classe na legenda | 14px | 500 | `--color-text` |
| Contexto do header | 13px | 400 | `--color-text-muted` |
| Rótulo de ação rápida | 13px | 400 | `--color-text` |
| Frase do gauge | 13px | 400 | `--color-text-muted` |
| Percentual na legenda | 12px | 400 | `--color-text-muted` |
| Rótulo de contexto do portfólio | 12px | 400 | `--color-text-muted` |
| Abreviação de mês | 11px | 400 | `--color-text-faint` |

## Raios

| Token | Valor | Uso |
| --- | --- | --- |
| `--radius-card` | `24px` | Todos os cards do bento |
| `--radius-tile` | `20px` | Tiles de ação rápida |
| `--radius-avatar` | `12px` | Avatar quadrado das últimas atividades |
| `--radius-cell` | `3px` | Célula do heatmap |
| `--radius-pill` | `9999px` | Pills, botões circulares, dock |

## Sombras

Só existem onde há flutuação real.

| Token | Valor | Uso |
| --- | --- | --- |
| `--shadow-dock` | `0 8px 32px rgba(0,0,0,0.6)` | Dock flutuante |
| `--shadow-dock-fab` | `0 6px 20px rgba(0,0,0,0.55)` | Botão central da dock |
| `--shadow-tooltip` | `0 8px 24px rgba(0,0,0,0.65)` | Tooltip pill branca do gráfico |
| `--shadow-object` | `0 20px 40px rgba(0,0,0,0.7)` | Cadeado 3D |

Cards **não** recebem sombra. Sobre o fundo escuro ela simplesmente desaparece e só
adiciona peso ao DOM.

## Espaçamento

- Gap do bento grid: **16px**, uniforme, sem exceção.
- Padding interno de card: **24px**.
- Largura máxima do container: **1440px**.
- Distância da dock ao rodapé: **24px**.

## Movimento

| Situação | Duração | Easing |
| --- | --- | --- |
| Desenho do arco do gauge | 1100ms | `cubic-bezier(0.16, 1, 0.3, 1)` |
| Entrada de card | 400ms | `cubic-bezier(0.16, 1, 0.3, 1)` |
| Hover de tile / célula | 160ms | `ease-out` |
| Troca de período do gráfico | 250ms | `ease-out` |
| Abrir e fechar grupo de ativos | 260ms | `cubic-bezier(0.16, 1, 0.3, 1)` |
| Círculo da dock entre dois itens | 320ms | `cubic-bezier(0.16, 1, 0.3, 1)` |

Tudo dentro de:

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
```

O gauge, nesse caso, renderiza direto no valor final — sem `stroke-dashoffset`.
