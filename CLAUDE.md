# Hynor — Plataforma

Plataforma da Hynor (linha Personal: Finanças em `/financas`, Investimentos em `/investimentos`), de código aberto (AGPL-3.0): grátis no servidor de quem quiser (`BILLING_PROVIDER=none`, `docs/edicao-local.md`) e hospedada como Hynor Cloud, o plano pago. As regras visuais abaixo vêm do painel de investimentos e valem para a plataforma toda. Tema claro azul-acinzentado por padrão, escuro petróleo opcional (`docs/investimentos/11-temas.md`), bento grid de widgets arrastáveis,
fidelidade pixel-a-pixel ao mockup de referência em `docs/investimentos/reference/mockup.png`.

## Documentos

| Arquivo | Conteúdo |
| --- | --- |
| `docs/plano.md` | Plano de execução (fases F0–F9). Interno: não vai para o repositório público |
| `docs/edicao-local.md` | Instalação, atualização, backup e migração da edição local |
| `docs/publicar.md` | Como uma versão vai para o repositório público. Interno |
| `docs/espacos.md` | Espaços pessoais e de empresa, e a regra de RLS |
| `docs/conferencia.md` | Motor de conferência: fontes, cobertura, pendências, vínculos, fechamentos, autonomia, auditoria |
| `docs/licencas.md` | Licenças de dependências e fontes de dados. Interno |
| `docs/investimentos/00-instructions.md` | Ponto de partida: stack, estrutura de pastas, convenções |
| `docs/investimentos/01-design-tokens.md` | Cores, tipografia, raios, sombras, espaçamento — valores exatos |
| `docs/investimentos/02-layout.md` | Header, dock flutuante, bento grid, drag & drop, responsividade |
| `docs/investimentos/03-widgets.md` | Especificação medida de cada um dos 8 widgets |
| `docs/investimentos/04-dados.md` | Camada de dados: hooks, API NestJS + Postgres, conteúdo em `src/content/` |
| `docs/investimentos/05-estados-a11y.md` | Loading / empty / error, modo privacidade, acessibilidade |
| `docs/investimentos/06-roadmap.md` | Ordem de implementação em etapas verificáveis |
| `docs/investimentos/07-marca.md` | Logo: assets, geometria, degradê lima → verde-água, regras de uso |
| `docs/investimentos/08-carteira.md` | Rotas `/carteira` e `/carteira/distribuicao`: casca, tabela de ativos, metas |
| `docs/investimentos/09-paginas.md` | As sete rotas do produto e a receita para acrescentar outra |
| `docs/investimentos/11-temas.md` | Tema escuro e claro: mecanismo, mapa das interfaces, tokens dos dois |

## Regras invioláveis

Estas valem em **todo** commit. Não há exceção sem o usuário pedir explicitamente.

1. **Nenhum valor hardcoded de cor, raio ou fonte no JSX.** Tudo vem dos tokens em
   `src/styles/theme.css`. Um `#141414` solto em componente é bug — e `bg-white`,
   `text-black` ou `bg-black/70` quebram o tema claro (`docs/investimentos/11-temas.md`).
2. **100% dos números usam `tabular-nums`.** Sem isso valores monetários em lista
   dançam horizontalmente a cada atualização de cotação. É a regra mais importante
   do sistema visual.
3. **Cards não têm sombra.** Hierarquia é feita por variação tonal e borda de 1px.
   Sombra só onde há flutuação real: dock, tooltips, botão central da navegação,
   cadeado 3D. Nesses casos, opacidade acima de 50%.
   Exceção pedida pelo usuário: no tema claro o card é vidro (`glass-card`), com
   sombra leve e quina acesa; tudo vem de `--glass-*`.
4. **`#5E5E5E` nunca carrega informação essencial.** Contraste abaixo do mínimo.
   Só eixos de gráfico, abreviações de mês no heatmap e timestamps relativos —
   sempre redundantes com outro elemento visível.
5. **Cor nunca carrega informação sozinha.** Toda variação percentual leva seta
   direcional **e** sinal aritmético junto.
6. **Nenhum componente busca dado nem importa conteúdo diretamente.** Tudo consome hooks do TanStack
   Query. A origem do dado (API ou `src/content/`) muda só nas funções de busca.
7. **Toda animação respeita `prefers-reduced-motion`.**
8. **Toda escrita de interface é pt-BR.** Código, nomes de arquivo, variáveis,
   commits e comentários em inglês.
9. **Dinheiro nunca é float.** No front, `Intl.NumberFormat('pt-BR')` sobre string
   ou inteiro em centavos. No back, `numeric`. Nunca `number` para valor monetário
   em cálculo.

`AGENTS.md` na raiz é gerado pelo Next e avisa que esta versão (16) diverge do que
você "sabe" sobre Next.js. Leia `node_modules/next/dist/docs/` antes de escrever
código de framework.

## Comandos

```bash
npm run dev        # desenvolvimento em :3000
npm run build      # build de produção
npm run lint       # eslint
npm run typecheck  # tsc --noEmit
npm test           # runner nativo do Node, sem dependência extra
npm run check      # typecheck + lint + test + build
```

A API mora em `api/`, pacote próprio (NestJS 12, ESM, Drizzle):

```bash
npm run dev --prefix api        # :4000, lê o .env da raiz
npm run test --prefix api       # cripto, TOTP, ledger, CSV, cotações, TWR/TIR — runner nativo do Node
npm run typecheck --prefix api
npm run db:generate --prefix api  # nova migration a partir de api/src/db/schema.ts
```

Antes de dar qualquer tarefa por concluída: `npm run check`.
