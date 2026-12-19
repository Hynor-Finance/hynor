# 00 — Instruções de partida

## Premissa

O escuro petróleo é a identidade do produto e o tema padrão. Desde 05/12/2026 há
um tema claro opcional, a pedido do usuário, feito só por troca de variáveis
(`docs/11-temas.md`). Toda a hierarquia visual nasce de
variação tonal mínima entre `#0A0A0A` (fundo), `#141414` (card) e `#1F1F1F` (borda),
e o único calor cromático da tela é o card de proteção patrimonial.

Qualquer decisão de implementação que conflite com o mockup perde para o mockup.
Quando o mockup e este documento discordarem, pare e pergunte.

## Stack

Decisões tomadas. Se você discordar de alguma, diga antes da etapa 1 do roadmap —
depois disso o custo de troca cresce rápido.

| Camada | Escolha | Por quê |
| --- | --- | --- |
| Framework | **Next.js 16** (App Router, RSC) | Rotas para mercado/relatórios/perfil, otimização das imagens (cadeado 3D, logos de ativos), `next/font` para Inter |
| Linguagem | **TypeScript** estrito | `strict: true`, sem `any` |
| Estilo | **Tailwind CSS v4** | Tokens declarados em `@theme` no CSS, não em `tailwind.config.js` |
| Estado global | **Zustand** + `persist` | Ordem dos widgets e modo privacidade |
| Dados | **TanStack Query v5** | API real e `src/content/` — os widgets só veem hooks |
| Drag & drop | Próprio (`src/lib/bento-grid.ts`) | Colunas livres que nunca deixam buraco; nenhuma biblioteca dava teclado acessível e troca de lugar juntos |
| Animação | **Motion** (`motion/react`) | Entrada dos cards, hover dos tiles, modal |
| Gráfico de linha | **Recharts** | Performance da carteira e sparkline do portfólio |
| Gauge / heatmap | **SVG puro** | Recharts não entrega o arco com halo gaussiano nem o grid de 210 células |
| Ícones | **lucide-react** | Cobre todos os glifos do mockup |
| Testes | **`node --test`** | Node 24 roda `.ts` direto por type-stripping; nenhuma dependência, nenhum arquivo de config |

Sobre os testes: o runner nativo exige a extensão `.ts` explícita no import, o que
obriga `allowImportingTsExtensions` no `tsconfig.json` — seguro, porque nada aqui é
emitido. Se algum dia for preciso testar componente React, aí sim entra Vitest; para
funções puras, adicionar 30 pacotes não se justifica.

Versões instaladas: Next 16.3.1, React 19.2.8, Tailwind 4, TypeScript 5. **O Next 16
tem breaking changes em relação ao 15** — antes de escrever código de framework,
consulte `node_modules/next/dist/docs/`, que traz a documentação da versão exata
instalada. É isso que o `AGENTS.md` na raiz avisa.

Alternativa considerada e descartada: Vite + React Router. Como o back-end é NestJS
separado, o Next serviria só de shell — mas as rotas, o `next/image` e o `next/font`
compensam. Registrado aqui para não ser rediscutido.

## Estrutura de pastas

```
src/
├── app/
│   ├── layout.tsx              # html[data-privacy], fonte, providers
│   ├── page.tsx                # dashboard (rota /)
│   └── globals.css             # importa theme.css, reset, utilitários
├── styles/
│   └── theme.css               # @theme — TODOS os tokens vivem aqui
├── components/
│   ├── layout/
│   │   ├── Header.tsx
│   │   ├── Logo.tsx            # marca em SVG inline — copiar de docs/reference/brand/
│   │   ├── Dock.tsx
│   │   └── BentoGrid.tsx       # DndContext + SortableContext
│   ├── widgets/
│   │   ├── MarketSentiment/
│   │   ├── PortfolioPerformance/
│   │   ├── AssetProtection/
│   │   ├── TradingActivity/
│   │   ├── QuickActions/
│   │   ├── MarketHighlights/
│   │   ├── PortfolioCard/
│   │   └── RecentActivity/
│   └── ui/
│       ├── Card.tsx            # superfície base: bg, borda, raio, padding
│       ├── Pill.tsx            # forma arredondada, sem cor própria
│       ├── Variation.tsx       # seta + valor + cor + rótulo acessível
│       ├── SegmentedControl.tsx# trilho afundado 1D/7D/1M/1Y/Tudo
│       ├── Skeleton.tsx
│       └── StatusState.tsx     # EmptyState e ErrorState, mesma estrutura
├── hooks/
│   └── queries.ts              # os 7 hooks, num arquivo só
├── lib/
│   ├── query-keys.ts           # chaves centralizadas do TanStack Query
│   ├── format.ts               # moeda, percentual, data relativa pt-BR
│   └── api/
│       ├── envelope.ts         # { data, meta } e erros RFC 7807
│       ├── transport.ts        # O ÚNICO arquivo que a fase 2 substitui
│       ├── resources.ts        # uma função de busca por recurso
│       └── transport.ts        # leitura e escrita na API
├── stores/
│   ├── layout-store.ts         # ordem dos widgets
│   └── privacy-store.ts        # modo privacidade
└── types/
```

Cada pasta de widget contém `index.tsx`, `<Nome>.skeleton.tsx` e, quando houver
subpartes com lógica própria (o arco do gauge, o grid do heatmap), arquivos irmãos.

## Convenções

**Nomenclatura.** Componentes em `PascalCase`, hooks em `useCamelCase`, tokens CSS
em `--kebab-case`. Domínio em inglês (`portfolio`, `holding`, `transaction`),
interface em pt-BR.

**Números.** Toda formatação passa por `lib/format.ts`. Nunca chamar
`toLocaleString` direto no componente — a fase 2 precisa de um só ponto de mudança.

**Dados sensíveis.** Todo nó que exibe valor monetário ou percentual de patrimônio
recebe `data-sensitive`. O modo privacidade depende disso e não há como retrofitar
depois sem varrer a árvore inteira.

**Acessibilidade não é etapa final.** `aria-label` no gauge, alternativa tabular no
heatmap e anúncios `aria-live` no drag entram junto com o componente, não depois.

## Fidelidade ao mockup

Ao terminar cada widget, compare lado a lado com `reference/mockup.png` em zoom 100%.
Os pontos onde implementações costumam divergir do mockup:

- padding interno dos cards (24px, não 20 nem 32);
- o ícone `+` do "Adicionar widget" vem **depois** do texto;
- a pill de rentabilidade do portfólio alinha ao **topo** do valor, não ao centro;
- os segmentos da barra de alocação são separados por gap, não contínuos;
- a frase interpretativa do gauge ancora no canto **inferior direito**, sobrepondo
  a área interna do arco;
- o rótulo das ações rápidas fica **fora** do tile.
