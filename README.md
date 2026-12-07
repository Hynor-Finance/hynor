<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/readme/hynor-lockup-dark.svg" />
    <img src="docs/readme/hynor-lockup-light.svg" width="260" alt="Hynor" />
  </picture>
</p>

<h3 align="center">Seu patrimônio, no seu servidor.</h3>

<p align="center">
  Painel de investimentos <b>self-hosted</b> e de <b>código aberto</b>, feito para quem investe no Brasil.<br />
  Carteira, proventos, imposto de renda e um terminal de mercado num lugar só, com dados públicos e sem mensalidade.
</p>

<p align="center">
  <a href="./LICENSE"><img src="https://img.shields.io/badge/licen%C3%A7a-AGPL--3.0-07BD90" alt="Licença AGPL-3.0" /></a>
  <img src="https://img.shields.io/badge/self--hosted-Docker-002E36?logo=docker&logoColor=white" alt="Self-hosted com Docker" />
  <img src="https://img.shields.io/badge/Next.js-16-002E36?logo=nextdotjs&logoColor=white" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/NestJS-12-002E36?logo=nestjs&logoColor=white" alt="NestJS 12" />
  <img src="https://img.shields.io/badge/PostgreSQL-17-002E36?logo=postgresql&logoColor=white" alt="PostgreSQL 17" />
  <img src="https://img.shields.io/badge/idioma-pt--BR-4FD76A" alt="Interface em português" />
</p>

<p align="center">
  <a href="#instalação">Instalação</a> ·
  <a href="#recursos">Recursos</a> ·
  <a href="#privacidade-e-segurança">Privacidade</a> ·
  <a href="./docs/10-self-hosting.md">Guia de self-hosting</a> ·
  <a href="./docs">Documentação</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/readme/inicio-dark.webp" />
    <img src="docs/readme/inicio-light.webp" width="900" alt="Início do Hynor: performance da carteira, proventos, destaques do mercado e últimas atividades" />
  </picture>
  <br />
  <sub>Carteira de demonstração. Nenhum dado real.</sub>
</p>

## Por que Hynor

Apps de finanças querem seus dados. Este não.

Não existe servidor do Hynor: existe o seu. Você roda o painel no seu computador ou
servidor, e lançamentos, valores e quantidades nunca saem de lá. Para buscar cotações,
a instalação envia só o código do ativo e datas, nunca nome, e-mail, quantidade ou valor.

## Instalação

Precisa só do [Docker](https://docs.docker.com/get-docker/).

```bash
git clone https://github.com/Hynor-Finance/hynor.git
cd hynor
cp .env.example .env     # preencha POSTGRES_PASSWORD e APP_SECRET (openssl rand -hex 32)
docker compose up -d
```

Abra **http://localhost:3000** e crie a conta principal. Pronto.

Para atualizar: `git pull && docker compose up -d --build`. Backup, acesso de outro
aparelho e o modelo de segurança estão no [guia de self-hosting](./docs/10-self-hosting.md).

### Ou peça para a sua IA

Um assistente com acesso ao terminal, como o [Claude Code](https://claude.com/claude-code),
faz os passos acima por você:

> Instale o Hynor no meu computador: https://github.com/Hynor-Finance/hynor

## Recursos

<table>
  <tr>
    <td width="50%" valign="top">
      <b>Carteira</b><br />
      Ações, FIIs, ETFs, BDRs, ações e REITs dos EUA, cripto, Tesouro Direto, CDB, LCI, LCA, fundos, previdência e caixa. Resultado realizado e não realizado, alocação por classe, rentabilidade contra CDI e Ibovespa (TWR e TIR).
    </td>
    <td width="50%" valign="top">
      <b>Proventos</b><br />
      Dividendos, JCP e rendimentos buscados na B3, com data-com, agenda do que vai cair, líquido de IR e histórico por ativo.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <b>Imposto de renda</b><br />
      Apuração mensal de ações, FIIs e cripto, isenção dos R$ 20 mil, prejuízo a compensar, DARF e bens e direitos para a declaração anual.
    </td>
    <td valign="top">
      <b>Terminal de mercado</b><br />
      Screener e lista completa (IBOV, IBrA, SMLL, FIIs, ETFs, BDRs, cripto, índices), página de cada ativo, lista de acompanhamento e calendário econômico com Copom, IPCA, PIB e FOMC.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <b>Metas</b><br />
      Distribuição-alvo por classe, renda passiva desejada e patrimônio por data, com o quanto falta.
    </td>
    <td valign="top">
      <b>Do seu jeito</b><br />
      Widgets arrastáveis, tema claro e escuro, modo privacidade que esconde os valores, importação por CSV e backup em um arquivo.
    </td>
  </tr>
</table>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/readme/carteira-dark.webp" />
    <img src="docs/readme/carteira-light.webp" width="49%" alt="Carteira" />
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/readme/proventos-dark.webp" />
    <img src="docs/readme/proventos-light.webp" width="49%" alt="Proventos" />
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/readme/terminal-dark.webp" />
    <img src="docs/readme/terminal-light.webp" width="49%" alt="Terminal de mercado" />
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/readme/relatorios-dark.webp" />
    <img src="docs/readme/relatorios-light.webp" width="49%" alt="Imposto de renda" />
  </picture>
</p>

## Dados de mercado

Só fontes públicas e gratuitas, sem chave nem conta: **B3, Banco Central, Tesouro
Transparente, CVM, IBGE, Yahoo Finance, Binance, CoinGecko e Federal Reserve**.

Quer zero tráfego externo? `MARKET_DATA=off` no `.env`: cada ativo passa a valer o
último preço lançado e nenhum byte sai da instalação.

## Privacidade e segurança

| | |
| --- | --- |
| **2FA** | TOTP com qualquer app autenticador e 10 códigos de recuperação |
| **Senhas** | scrypt (N=2¹⁷); sessões e códigos guardados só como SHA-256 |
| **Chave do 2FA** | Cifrada com AES-256-GCM |
| **Força bruta** | 10 tentativas por minuto por conta e por IP |
| **Rede** | Só o painel publica porta, e só em `127.0.0.1`; API e banco na rede interna |
| **Terceiros** | Só tickers e datas saem; logos passam pela API, nunca direto do navegador |

Detalhes no [modelo de segurança](./docs/10-self-hosting.md#modelo-de-segurança).

## Desenvolvimento

```bash
npm install && npm install --prefix api
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d postgres
npm run dev --prefix api   # API em :4000 (lê o .env da raiz)
npm run dev                # painel em http://localhost:3000
```

No `.env`, descomente `DATABASE_URL` e `API_INTERNAL_URL` da seção de desenvolvimento.
Antes de dar qualquer tarefa por concluída: `npm run check` (typecheck, lint, testes e build).

| Camada | Escolha |
| --- | --- |
| Front | Next.js 16 (App Router), TypeScript estrito, Tailwind CSS v4 |
| Dados no front | TanStack Query v5, Zustand |
| Gráficos | Recharts e SVG |
| API | NestJS 12 + Drizzle ORM, em `api/` |
| Banco | PostgreSQL 17 |
| Distribuição | Docker Compose |

<details>
<summary><b>Documentação do projeto</b></summary>

A especificação vive em [`docs/`](./docs) e é a fonte de verdade. Comece por
[`00-instructions.md`](./docs/00-instructions.md). As regras de código estão em
[`CLAUDE.md`](./CLAUDE.md).

| Arquivo | Conteúdo |
| --- | --- |
| [`00-instructions.md`](./docs/00-instructions.md) | Stack, estrutura de pastas, convenções |
| [`01-design-tokens.md`](./docs/01-design-tokens.md) | Cores, tipografia, raios, sombras |
| [`02-layout.md`](./docs/02-layout.md) | Header, dock flutuante, bento grid, responsividade |
| [`03-widgets.md`](./docs/03-widgets.md) | Especificação dos widgets |
| [`04-dados.md`](./docs/04-dados.md) | Camada de dados e regras do back-end |
| [`05-estados-a11y.md`](./docs/05-estados-a11y.md) | Loading/empty/error, privacidade, acessibilidade |
| [`06-roadmap.md`](./docs/06-roadmap.md) | Etapas de implementação |
| [`07-marca.md`](./docs/07-marca.md) | Logo, degradê e regras de uso |
| [`08-carteira.md`](./docs/08-carteira.md) | Carteira e metas |
| [`09-paginas.md`](./docs/09-paginas.md) | As rotas do produto |
| [`10-self-hosting.md`](./docs/10-self-hosting.md) | Instalação, backup, atualização, segurança |
| [`11-temas.md`](./docs/11-temas.md) | Tema escuro e claro |
| [`12-cloud.md`](./docs/12-cloud.md) | Hynor Cloud: edições, isolamento por conta, assinatura |

</details>

## Licença

[GNU Affero General Public License v3.0](./LICENSE). Pode usar, estudar, modificar e
redistribuir. Quem oferecer uma versão modificada como serviço pela rede precisa
disponibilizar o código-fonte dela aos usuários, sob a mesma licença.

<p align="center"><sub>O Hynor não é recomendação de investimento. Cotações podem ter atraso.</sub></p>
