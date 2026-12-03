# 07 — Marca (Hynor)

## Arquivos

**Originais** — `LOGOS`, cópias de referência em
`docs/reference/brand/hynor-*.png` (1080²). A marca anterior (Madsen Capital) ficou
em `docs/reference/brand/legacy-madsen/`.

**Produção** — `public/brand/`, vetorizados com potrace e conferidos por diff de
pixel (divergência só no anti-aliasing de 2px da borda):

| Arquivo | viewBox | Uso |
| --- | --- | --- |
| `hynor-symbol.svg` | `0 0 303 272` | Símbolo em `currentColor` |
| `hynor-symbol-gradient.svg` | `0 0 303 272` | Símbolo em degradê |
| `hynor-lockup.svg` | `0 0 924 272` | Lockup em `currentColor` |
| `hynor-lockup-gradient.svg` | `0 0 924 272` | Símbolo em degradê + palavra em papel |

Favicon: `src/app/icon.svg`, `favicon.ico`, `apple-icon.png` — símbolo em degradê
sobre petróleo.

**Componente** — `src/components/layout/Logo.tsx` (cópia em `docs/reference/brand/`).
Client Component por causa do `useId` (id fixo de degradê quebra quando o header
esconde uma das duas instâncias).

## Cores (tokens em `src/styles/theme.css`)

| Token | Valor | Origem |
| --- | --- | --- |
| `--color-brand-lime` | `#B6F23C` | topo do degradê |
| `--color-brand-green` | `#4FD76A` | meio do degradê; também `--color-up` |
| `--color-brand-teal` | `#07BD90` | base do degradê |
| `--color-brand-petrol` | `#002E36` | fundo das peças oficiais |
| `--color-brand-graphite` | `#282F33` | fundo alternativo |
| `--color-brand-paper` | `#FCFAF8` | palavra "Hynor"; também `--color-text` |

O degradê é **por paralelogramo**, diagonal: lima no canto superior esquerdo,
verde-água no inferior direito. Não é um degradê único atravessando a marca.

## Regras

1. Nunca redesenhe a palavra com fonte do sistema — use o vetor.
2. Não distorça: símbolo 303:272, lockup 924:272. Altura definida + `w-auto`.
3. Degradê só sobre fundo escuro; em fundo claro, `tone="current"`.
4. Header: lockup a 32px de altura (desktop), símbolo a 36px (mobile).
