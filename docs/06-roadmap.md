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
  ~285px. O padding atual é aproximado; calibrar na Etapa 6 com o card montado.
- Uma primeira medição da pill deu 29px porque o limiar de brilho descartava as
  colunas onde o texto preto interrompe o branco. Ao medir região pequena no
  mockup, baixe o limiar e confira se o resultado é contíguo.

## Etapa 4 — Camada de dados

`query-keys.ts`, provider do TanStack Query, mocks em `lib/api/` retornando o
envelope `{ data, meta }` com latência de 300–800ms, e os 8 hooks.

*Verificação:* hooks retornam dado tipado; skeletons aparecem de verdade no load.

## Etapa 5 — Widgets simples

Ações rápidas, Destaques do mercado, Últimas atividades. São os três de menor risco
e validam os primitivos da etapa 3 antes dos widgets caros.

## Etapa 6 — Widgets de gráfico

Sentimento do mercado (SVG: arco, halo gaussiano, marcador, animação de
`stroke-dashoffset`) e Performance da carteira (Recharts: linha 1.5px, ~120 pontos,
interpolação linear, tooltip pill + linha tracejada + destaque do rótulo de data).

Os dois mais caros do projeto. Não os agrupe com outra coisa na mesma sessão.

## Etapa 7 — Widgets compostos

Meu portfólio (sparkline, barra de alocação segmentada, legenda) e Atividade de
negociação (heatmap 7×30, escala de 7 níveis, hover, modal com tabela alternativa).

## Etapa 8 — Proteção patrimonial

Gradiente, badge com blur, cadeado 3D sangrando 12% para fora, comportamento
dispensável. Deixado por último entre os widgets porque depende do asset 3D, que é
dependência externa.

## Etapa 9 — Interação e polimento

Drag & drop com dnd-kit (sensores, teclado, `aria-live`, persistência), modo
privacidade (`⌘⇧H` + ícone + `data-sensitive` auditado widget a widget),
responsividade nos três breakpoints, passada final de acessibilidade.

*Verificação final:* navegação inteira por teclado; comparação pixel a pixel com o
mockup em 1440px; auditoria de contraste; `npm run build` limpo.

---

## Fase 2 — Back-end

Fora do escopo destas nove etapas. Só começa com a fase 1 fechada e aprovada. Ver
`04-dados.md` para as regras que já devem estar respeitadas no modelo do front.
