# Madsen Capital — Dashboard

Dashboard de gestão patrimonial. Interface dark-only, bento grid de widgets
arrastáveis, construída com fidelidade de pixel a um mockup de referência.

O preto não é um tema alternativo do produto: é a identidade dele. Não existe modo
claro. Toda a hierarquia visual nasce de variação tonal mínima entre `#0A0A0A`
(fundo), `#141414` (card) e `#1F1F1F` (borda), e o único ponto de calor cromático
da tela é o card de proteção patrimonial.

## Stack

| Camada | Escolha |
| --- | --- |
| Framework | Next.js 16 (App Router, RSC) |
| Linguagem | TypeScript estrito |
| Estilo | Tailwind CSS v4 (tokens em `@theme`) |
| Estado global | Zustand + `persist` |
| Dados | TanStack Query v5 |
| Drag & drop | dnd-kit |
| Gráficos | Recharts (linhas) + SVG puro (gauge, heatmap) |
| Ícones | lucide-react |

## Como rodar

```bash
npm install
npm run dev        # desenvolvimento em http://localhost:3000
```

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Build de produção |
| `npm run start` | Serve o build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Testes no runner nativo do Node |
| `npm run check` | typecheck + lint + test + build |

Antes de dar qualquer tarefa por concluída: `npm run check`.

## Documentação

A especificação completa vive em [`docs/`](./docs) e é a fonte de verdade do
projeto. Comece por [`docs/00-instructions.md`](./docs/00-instructions.md).

| Arquivo | Conteúdo |
| --- | --- |
| [`00-instructions.md`](./docs/00-instructions.md) | Stack, estrutura de pastas, convenções |
| [`01-design-tokens.md`](./docs/01-design-tokens.md) | Cores, tipografia, raios, sombras — valores exatos |
| [`02-layout.md`](./docs/02-layout.md) | Header, dock flutuante, bento grid, responsividade |
| [`03-widgets.md`](./docs/03-widgets.md) | Especificação medida dos 8 widgets |
| [`04-dados.md`](./docs/04-dados.md) | Camada de dados e regras do back-end |
| [`05-estados-a11y.md`](./docs/05-estados-a11y.md) | Loading/empty/error, privacidade, acessibilidade |
| [`06-roadmap.md`](./docs/06-roadmap.md) | Ordem de implementação em etapas verificáveis |
| [`07-marca.md`](./docs/07-marca.md) | Logo: assets, geometria, gradiente, regras de uso |

O mockup de referência está em `docs/reference/mockup.png`. **Quando o mockup e a
documentação discordarem, o mockup vence** — e as divergências já encontradas estão
registradas nos documentos.

## Estado atual

Fase 1 (interface, dados mockados). Progresso em
[`docs/06-roadmap.md`](./docs/06-roadmap.md).

- [x] **Etapa 1** — Fundação: tokens, fonte, reset, privacidade
- [x] **Etapa 2** — Casca: header, dock, bento grid
- [x] **Etapa 3** — Primitivos de UI e formatadores
- [x] **Etapa 4** — Camada de dados (TanStack Query + mocks)
- [ ] **Etapa 5** — Widgets simples
- [ ] **Etapa 6** — Widgets de gráfico
- [ ] **Etapa 7** — Widgets compostos
- [ ] **Etapa 8** — Proteção patrimonial
- [ ] **Etapa 9** — Drag & drop, privacidade, responsividade

Fase 2 (back-end NestJS + PostgreSQL) só começa com a fase 1 fechada.

## Regras invioláveis

Detalhadas em [`CLAUDE.md`](./CLAUDE.md). As três que mais quebram na prática:

1. **Nenhum valor hardcoded de cor, raio ou fonte no JSX** — tudo vem de
   `src/styles/theme.css`.
2. **100% dos números usam `tabular-nums`** — sem isso, valores monetários em
   lista vertical dançam horizontalmente a cada atualização de cotação.
3. **Cor nunca carrega informação sozinha** — toda variação percentual leva seta
   direcional *e* sinal aritmético.

## Segurança

Não há segredos versionados neste repositório. Variáveis de ambiente, chaves,
certificados e dados de carteira reais estão cobertos pelo
[`.gitignore`](./.gitignore) e devem permanecer fora do controle de versão.
