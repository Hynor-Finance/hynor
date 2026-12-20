<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/readme/hynor-lockup-dark.svg" />
    <img src="docs/readme/hynor-lockup-light.svg" width="260" alt="Hynor" />
  </picture>
</p>

<h3 align="center">Suas contas e seus investimentos, com o mês explicado.</h3>

<p align="center">
  Finanças pessoais e investimentos num painel só, com cada número <b>conferido</b> no extrato.<br />
  <b>Código aberto</b> e grátis no seu servidor, ou no <a href="https://usehynor.com/precos/">Hynor Cloud</a>, sem instalar nada.
</p>

<p align="center">
  <a href="./LICENSE"><img src="https://img.shields.io/badge/licen%C3%A7a-AGPL--3.0-07BD90" alt="Licença AGPL-3.0" /></a>
  <img src="https://img.shields.io/badge/self--hosted-Docker-002E36?logo=docker&logoColor=white" alt="Self-hosted com Docker" />
  <img src="https://img.shields.io/badge/Next.js-16-002E36?logo=nextdotjs&logoColor=white" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/NestJS-12-002E36?logo=nestjs&logoColor=white" alt="NestJS 12" />
  <img src="https://img.shields.io/badge/PostgreSQL-17-002E36?logo=postgresql&logoColor=white" alt="PostgreSQL 17" />
  <img src="https://img.shields.io/badge/idioma-pt--BR-4FD76A" alt="Interface em português" />
  <a href="https://buymeacoffee.com/usehynor"><img src="https://img.shields.io/badge/apoie-Buy%20Me%20a%20Coffee-FFDD00?logo=buymeacoffee&logoColor=black" alt="Apoie no Buy Me a Coffee" /></a>
</p>

<p align="center">
  <a href="#instalação">Instalação</a> ·
  <a href="#o-que-ela-faz">O que ela faz</a> ·
  <a href="./docs/edicao-local.md">Guia da edição local</a> ·
  <a href="#já-usa-a-versão-anterior">Versão anterior</a> ·
  <a href="https://usehynor.com">usehynor.com</a>
</p>

<p align="center">
  <img src="docs/readme/financas-light.webp" width="900" alt="Início do Hynor Finanças: margem até o fim do mês seguinte, dia crítico, pendências e o aporte do mês" />
  <br />
  <sub>Conta de demonstração. Nenhum dado real.</sub>
</p>

## O que ela faz

**Finanças.** Quanto você pode gastar sem comprometer as contas: a margem até o fim do mês seguinte, o dia em que o saldo fica
mais apertado e quais contas pesam nesse cálculo. Importe o extrato (OFX, CSV ou planilha) e a Hynor liga cada conta prevista ao
que apareceu no banco, com a data até onde foi conferido.

**Investimentos.** Carteira, rentabilidade, metas por classe, imposto de renda e um terminal de mercado com dados públicos. Os
proventos previstos são comparados com o que entrou de fato no extrato da corretora.

**Os dois juntos.** Com o vínculo ligado, a transferência do banco para a corretora é conferida nas duas pontas e conta uma vez
só, como aporte, comparada com a sua meta e com a margem do mês.

**Conferência.** O que não bate vira pendência, com uma ação sugerida. Nada muda sem você, tudo pode ser desfeito, e cada decisão
fica registrada. No fim do mês, o relatório sai com data de corte e versão.

<p align="center">
  <img src="docs/readme/proventos-light.webp" width="900" alt="Proventos e aporte do mês: R$ 350,00 confirmados na corretora de uma meta de R$ 500,00" />
</p>

## Instalação

Precisa só do [Docker](https://docs.docker.com/get-docker/).

```bash
git clone https://github.com/Hynor-Finance/hynor.git
cd hynor
cp .env.example .env
# preencha POSTGRES_PASSWORD, APP_DB_PASSWORD (openssl rand -hex 24) e APP_SECRET (openssl rand -hex 32)
docker compose up -d
```

Abra <http://localhost:3000> e crie a sua conta. Finanças e Investimentos vêm liberados, sem assinatura.

Ou peça para a sua IA: um assistente com acesso ao terminal, como o [Claude Code](https://claude.com/claude-code), faz os
passos acima por você.

> Instale a Hynor no meu computador: https://github.com/Hynor-Finance/hynor

Opcionais, no `.env`:

- `ANTHROPIC_API_KEY`: liga o assistente, que explica em texto os números já conferidos. Sem chave, a Hynor mostra os mesmos
  números, sem o texto.
- `RESEND_API_KEY` e `MAIL_FROM`: liga o resumo mensal por e-mail.
- `MARKET_DATA=off`: nada sai da instalação, nem para buscar cotações.

Atualizar, fazer backup, abrir na rede local, redefinir senha: [guia da edição local](./docs/edicao-local.md).

## Grátis ou Cloud

|                                   | No seu servidor                      | [Hynor Cloud](https://usehynor.com/precos/) |
| --------------------------------- | ------------------------------------ | ------------------------------------------- |
| Finanças e Investimentos          | Completos                            | Por produto ou os dois juntos               |
| Conferência, vínculo e relatório  | Incluídos                            | Incluídos                                   |
| Assistente e resumo por e-mail    | Opcionais, com as suas chaves        | Incluídos                                   |
| Hospedagem, backup e atualizações | Por sua conta                        | Por nossa conta, em São Paulo               |
| Preço                             | R$ 0, sob AGPL-3.0                   | A partir de R$ 14,90/mês (Conjunto: R$ 24,90) |

## Privacidade

Na sua instalação, lançamentos, extratos e valores nunca saem do seu servidor. Para buscar cotações, sai só o código do ativo e
datas. O assistente, se você ligar, recebe só totais já calculados, nunca extratos ou descrições. Sem telemetria, sem anúncios.

## Já usa a versão anterior?

Até a v0.4.1 a Hynor era um painel só de investimentos. Aquelas versões continuam publicadas nas
[tags do repositório](https://github.com/Hynor-Finance/hynor/tags), com a mesma licença, e seguem funcionando.

A versão nova é uma instalação separada (projeto `hynor-local` no Docker), então não mexe no banco da anterior. Para levar a
carteira: na versão antiga, baixe o backup em **Perfil → Backup**; na nova, restaure o arquivo em **Perfil**. Mantenha uma cópia
dos seus dados antes de qualquer mudança. Detalhes no [guia](./docs/edicao-local.md#vindo-da-versão-anterior).

## Desenvolvimento

```bash
npm install && (cd api && npm install)
cp .env.dev.example .env                          # e preencha APP_SECRET
docker compose -f docker-compose.dev.yml up -d    # Postgres local em 127.0.0.1:5434
(cd api && npm run dev)                           # API em :4000
npm run dev                                       # painel em :3000
npm run check && (cd api && npm run typecheck && npm test)
```

Web (Next.js) na raiz, API (NestJS, Drizzle, Postgres com RLS por conta) em `api/`. A conferência está descrita em
[`docs/conferencia.md`](./docs/conferencia.md).

## Apoie

Usa a edição grátis e quer ajudar? Assine o [Hynor Cloud](https://usehynor.com/precos/), conte para quem pode gostar, abra
issues, ou pague um café:

<a href="https://buymeacoffee.com/usehynor"><img src="https://img.shields.io/badge/Buy%20Me%20a%20Coffee-usehynor-FFDD00?logo=buymeacoffee&logoColor=black&style=for-the-badge" alt="Apoie a Hynor no Buy Me a Coffee" /></a>

Os cafés ajudam a pagar hospedagem, dados de mercado e as horas de desenvolvimento.

## Segurança e suporte

Encontrou uma falha de segurança? Escreva para usehynor@gmail.com com o assunto “Segurança”, sem abrir issue pública. Dúvidas e
bugs da edição local: [issues](https://github.com/Hynor-Finance/hynor/issues). Suporte do Cloud: por e-mail.

## Licença

[AGPL-3.0](./LICENSE). Você pode usar, estudar, modificar e redistribuir; quem oferecer uma versão modificada como serviço precisa
publicar o código dessa versão.
