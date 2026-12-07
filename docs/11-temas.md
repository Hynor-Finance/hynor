# 11 — Temas: escuro e claro

Desde 2026-12-07 o **claro é o padrão** da Hynor; o escuro petróleo continua
disponível como escolha. O tema claro
leva o papel da marca para o fundo e o petróleo para o texto. A escolha é por
aparelho, em **Perfil → Preferências → Tema**: Claro, Escuro ou Sistema. A paleta
de comandos (⌘K, "tema") também alterna.

## Como funciona

| Peça | Arquivo | Papel |
| --- | --- | --- |
| Tokens do escuro | `src/styles/theme.css` (`@theme static`) | Valores padrão em `:root` |
| Tokens do claro | `src/app/globals.css`, `html[data-theme="light"]` | Redefinem as **mesmas** variáveis |
| Preferência | `src/stores/theme-store.ts` | `dark` / `light` / `system`, chave `hynor:theme:v1` |
| Aplicação | `src/components/layout/ThemeSync.tsx` | Escreve `data-theme` no `<html>`; no modo sistema acompanha o SO |
| Sem piscar | `THEME_BOOT_SCRIPT` no `<head>` de `src/app/layout.tsx` | Aplica o tema antes da primeira pintura |

Nenhum componente sabe qual tema está ativo. `bg-surface`, `text-up` e
`border-border` apontam para variáveis, e é a variável que muda. **Não existe
variante `light:` nem `dark:` no JSX**, e não deve passar a existir.

## Mapa das interfaces

Levantamento de todas as telas e peças, e do que cada uma precisou para funcionar
nos dois temas. "Tokens" quer dizer que a peça já usava só tokens e trocou sozinha.

### Casca

| Peça | Arquivo | Tema claro |
| --- | --- | --- |
| Header (saudação, notificações, busca, privacidade) | `layout/Header.tsx` | Tokens |
| Logo (lockup e símbolo) | `layout/Logo.tsx` | Degradê e palavra passaram para `--logo-*` |
| Dock flutuante | `layout/Dock.tsx` | Tokens; sombra própria do claro |
| Paleta de comandos (⌘K) | `layout/CommandPalette.tsx` | Véu `bg-black/60` virou `bg-overlay`; comando "tema" |
| Notificações | `layout/Notifications.tsx` | Tokens |
| Bento do Início (arrastar, redimensionar, adicionar widget) | `layout/BentoGrid.tsx`, `SortableSlot`, `ResizeHandle`, `WidgetPicker` | Tokens |

### Telas de acesso

| Tela | Arquivo | Tema claro |
| --- | --- | --- |
| Entrar, Configurar | `app/(acesso)`, `auth/LoginForm.tsx`, `auth/SetupForm.tsx` | Tokens |
| Painel da marca | `auth/BrandPanel.tsx` | **Escuro nos dois temas**: é peça da marca. Texto em `brand-paper` e degradê original forçado por estilo |

### Rotas do painel

| Rota | Widgets | Tema claro |
| --- | --- | --- |
| `/` | PortfolioCard, RecentActivity, MarketSentiment, PortfolioPerformance, DividendsSummary, TradingActivity, QuickActions, MarketHighlights | Pill do gráfico invertida (`bg-text text-bg`); contorno do heatmap via `--color-text`; ícones do mercado com `--logo-*`; véu do modal do sentimento em `bg-overlay` |
| `/carteira` | WalletSummary, PortfolioPerformance, AllocationBreakdown, BenchmarkComparison, PositionsTable | Tooltip do comparativo invertido; véu do modal de lançamento em `bg-overlay` |
| `/carteira/distribuicao` | TargetAllocation, InvestorGoals | Tokens |
| `/historico` | HistorySummary, TradingActivity, TransactionsTable, ImportTrades | Véus de importação e do heatmap em `bg-overlay` |
| `/proventos` | DividendsBoard (resumo, evolução, agenda, por ativo) | Tokens |
| `/relatorios` | DividendsChart, PortfolioPerformance, IncomeTax, ReportsList | Tokens |
| `/educacao` | Glossary, RecommendedPortfolios | Tokens |
| `/perfil` | ProfileCard, SecurityCard, BackupCard, PreferencesCard, RecentActivity | Linha "Tema" nas preferências |
| `/comecar` | FirstSteps | Tokens |

### Peças compartilhadas

| Peça | Tema claro |
| --- | --- |
| `ui/Variation` | Fundo neutro `bg-white/5` virou `bg-text/5` |
| `ui/Skeleton` | `--skeleton-from/to` próprios do claro |
| `ui/SegmentedControl`, `ui/Pill`, `ui/Card` | Tokens |
| `ui/AssetLogo` | Fundo `brand-paper` atrás de logos transparentes, igual nos dois |
| Gauge do sentimento | `--gauge-*` próprios do claro (lima some no papel) |

## Tokens

| Token | Escuro | Claro | Claro sobre `surface` |
| --- | --- | --- | --- |
| `--color-bg` | `#061214` | `#e8e4dc` | — |
| `--color-surface` | `#0c1a1d` | `#fcfaf8` (papel da marca) | — |
| `--color-surface-sunken` | `#091618` | `#efece6` | — |
| `--color-surface-dock` | `#13252a` | `#ffffff` | — |
| `--color-border` | `#172a2e` | `#d9d3c7` | — |
| `--color-focus` | `#2c474d` | `#93b5ae` | — |
| `--color-overlay` | preto a 70% | petróleo a 32% | — |
| `--color-text` | `#fcfaf8` | `#072a30` | 14,6:1 |
| `--color-text-muted` | `#8b9c9f` | `#52666a` | 5,8:1 |
| `--color-text-faint` | `#5a6c70` | `#8d9b9d` | 2,8:1 (só o que é redundante, como no escuro) |
| `--color-up` | `#4fd76a` | `#0f7a4c` | 5,2:1 (4,6 no `sunken`) |
| `--color-down` | `#f04438` | `#c4241a` | 5,6:1 (4,9 no `sunken`) |
| `--logo-from/mid/to` | lima → verde → verde-água | verde → verde-água → `#00806f` | — |
| `--logo-word` | papel | petróleo | — |
| Heatmap 0–6 | petróleo → lima | areia → `#0a7356` | — |
| Sombras | 55–70% de preto | 18–20% de petróleo, com anel de 1px para separar painel branco de card | — |

As cores de classe de ativo (`--color-asset-*`) são iguais nos dois temas. Elas
pintam fatias, barras e pontos, e nunca são cor de texto.

## Regras para um componente novo

1. Só tokens. `bg-white`, `text-black`, `bg-black/70` e `rgb(255 …)` quebram o claro.
   Use `bg-text text-bg` para algo invertido e `bg-overlay` para véu.
2. O degradê da marca vem de `--logo-*` ou `--gradient-brand`, nunca das cores
   `brand-*` direto. As `brand-*` são fixas e ficam para peças da marca, como o
   `BrandPanel`.
3. Confira as duas telas: Perfil → Tema, ou ⌘K → "tema".
