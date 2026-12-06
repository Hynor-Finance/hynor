# Hynor — Dashboard

Dashboard de gestão patrimonial. Escuro petróleo por padrão, com tema claro opcional, bento grid de widgets
arrastáveis, construída com fidelidade de pixel a um mockup de referência.

O escuro petróleo é a identidade do produto e o padrão; o tema claro, em papel da
marca, é escolha em Perfil (`docs/11-temas.md`). Toda a hierarquia visual nasce de variação tonal mínima entre `#0A0A0A`
(fundo), `#141414` (card) e `#1F1F1F` (borda), e o único ponto de calor cromático
da tela é o card de proteção patrimonial.

É **self-hosted**: cada pessoa roda a própria instalação, e os dados nunca saem
do servidor dela. Código aberto sob [AGPL-3.0](./LICENSE).

## Instalação

Precisa só do [Docker](https://docs.docker.com/get-docker/).

```bash
git clone https://github.com/pedromadsenb/hynor.git
cd hynor
cp .env.example .env     # preencha POSTGRES_PASSWORD e APP_SECRET (openssl rand -hex 32)
docker compose up -d
# abra http://localhost:3000 e crie a conta principal
```

Backup, atualização, acesso pela rede e o modelo de segurança em
[`docs/10-self-hosting.md`](./docs/10-self-hosting.md).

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
| API | NestJS 12 + Drizzle ORM, em `api/` |
| Banco | PostgreSQL 17 |
| Distribuição | Docker Compose |

## Desenvolvimento

```bash
npm install && npm install --prefix api
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d postgres
npm run dev --prefix api   # API em :4000 (lê o .env da raiz)
npm run dev                # dashboard em http://localhost:3000
```

No `.env`, descomente `DATABASE_URL` e `API_INTERNAL_URL` da seção de
desenvolvimento. A API tem seus próprios `npm run build`, `typecheck` e `test`.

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
| [`10-self-hosting.md`](./docs/10-self-hosting.md) | Instalação, backup, atualização, segurança |
| [`11-temas.md`](./docs/11-temas.md) | Tema escuro e claro, mapa das interfaces |

O mockup de referência está em `docs/reference/mockup.png`. **Quando o mockup e a
documentação discordarem, o mockup vence** — e as divergências já encontradas estão
registradas nos documentos.

## Estado atual

Fase 1 (interface) concluída; fase 2 (API real, self-hosting) em andamento. Progresso em
[`docs/06-roadmap.md`](./docs/06-roadmap.md).

- [x] **Etapa 1** — Fundação: tokens, fonte, reset, privacidade
- [x] **Etapa 2** — Casca: header, dock, bento grid
- [x] **Etapa 3** — Primitivos de UI e formatadores
- [x] **Etapa 4** — Camada de dados (TanStack Query + mocks)
- [x] **Etapa 5** — Widgets simples
- [x] **Etapa 6** — Widgets de gráfico
- [x] **Etapa 7** — Widgets compostos
- [x] **Etapa 8** — Proteção patrimonial (removida na fase 2: era um card sem função)
- [x] **Etapa 9** — Drag & drop, privacidade, responsividade

Fase 2 — back-end e self-hosting:

- [x] **Etapa 1** — API, banco, login com 2FA e Docker Compose
- [x] **Etapa 2** — Carteira real: lançamentos, posições, importação de CSV
- [x] **Etapa 3** — Cotações gratuitas e benchmarks (CDI, Ibovespa), TWR e TIR
- [x] **Etapa 4** — Proventos reais
- [x] **Etapa 5** — Investimentos fora da bolsa (renda fixa bancária, previdência, caixa) e metas
- [x] **Etapa 6** — Tesouro Direto real: preço diário, cupons e IR na venda
- [x] **Etapa 7** — Imposto de renda: apuração mensal, DARF e declaração anual
- [x] **Etapa 8** — Conteúdo real ou nenhum: sem mock, glossário e modelos versionados
- [x] **Etapa 9** — Pronto para distribuir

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


## Licença

[GNU Affero General Public License v3.0](./LICENSE). Pode usar, estudar, modificar e
redistribuir. Quem oferecer uma versão modificada como serviço pela rede precisa
disponibilizar o código-fonte dela aos usuários, sob a mesma licença.
