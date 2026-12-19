# Edição local

A Hynor no seu servidor: grátis, sob AGPL-3.0, com Finanças, Investimentos, conferência, vínculo e relatório do mês. Não existe
servidor central da Hynor nessa forma: nem login, nem telemetria.

## Peças

```
docker-compose.yml   (projeto hynor-local)
├── web       painel (Next.js standalone)   → única porta publicada, 127.0.0.1:3000
├── api       NestJS, em api/               → só na rede interna
└── postgres  PostgreSQL 17, volume pgdata  → só na rede interna
```

O navegador fala só com o `web`; `src/proxy.ts` encaminha `/api/*` para a API, na mesma origem. A API conecta como o papel `app`,
sem superusuário, para que o isolamento por conta (RLS) valha também dentro do banco. O papel é criado na primeira subida por
`scripts/docker/init-db.sh`.

## Instalar

```bash
git clone https://github.com/Hynor-Finance/hynor.git
cd hynor
cp .env.example .env
# POSTGRES_PASSWORD e APP_DB_PASSWORD: openssl rand -hex 24 (só letras e números)
# APP_SECRET: openssl rand -hex 32
docker compose up -d
```

Abra <http://localhost:3000> e crie a conta. Cada pessoa da casa pode ter a própria conta na mesma instalação; uma não enxerga a
outra.

Guarde o `.env` junto com os backups: trocar o `APP_SECRET` depois desativa a verificação em duas etapas de todas as contas.

## Opcionais

| Variável | Para quê |
| --- | --- |
| `ANTHROPIC_API_KEY` | Assistente: explica em texto os números já conferidos. Cada pessoa ainda autoriza em Perfil. Sem chave, aparecem os mesmos números, sem o texto. |
| `RESEND_API_KEY`, `MAIL_FROM` | Resumo mensal por e-mail ([Resend](https://resend.com), com domínio verificado). |
| `MARKET_DATA=off` | Nada sai da instalação: cada ativo vale o último preço lançado e não há comparação com CDI e Ibovespa. |
| `APP_TIMEZONE` | Fuso que define o que é “hoje”. Padrão: `America/Sao_Paulo`. |
| `BIND_ADDRESS`, `WEB_PORT` | Endereço e porta do painel. Padrão: só esta máquina, porta 3000. |

Depois de mudar o `.env`: `docker compose up -d`.

## Atualizar

```bash
git pull
docker compose up -d --build
```

As migrações do banco rodam sozinhas quando a API sobe. Faça um backup antes.

## Backup

- Pelo painel, em **Perfil**: o arquivo da carteira (restaura em qualquer instalação) e o CSV dos lançamentos de Finanças.
- O banco inteiro:

```bash
docker compose exec postgres pg_dump -U postgres hynor > hynor-$(date +%F).sql
```

## Abrir no celular ou na rede

Use `BIND_ADDRESS=0.0.0.0` e ajuste `APP_URL` para o endereço que você digita no navegador, de preferência atrás de HTTPS
(Tailscale, Caddy ou Cloudflare Tunnel). Com `https://` no `APP_URL`, os cookies passam a exigir conexão segura.

## Esqueci a senha

```bash
docker compose exec api node dist/cli/reset-password.js voce@exemplo.com
```

A nova senha é digitada num prompt oculto. Com `--sem-2fa`, desliga também a verificação em duas etapas da conta.

## Vindo da versão anterior

Até a v0.4.1 a Hynor era um painel só de investimentos (projeto `hynor` no Docker). Aquelas versões seguem publicadas nas tags, com
a mesma licença, e continuam funcionando.

A versão nova usa outro projeto (`hynor-local`) e outro volume, então as duas podem coexistir e a nova nunca abre o banco da
antiga. Para levar a carteira:

1. Na versão antiga, em **Perfil → Backup**, baixe o arquivo da carteira.
2. Se as duas forem ficar na mesma máquina, suba a nova numa porta livre (`WEB_PORT=3001` no `.env`).
3. Na nova, crie a conta e restaure o arquivo em **Perfil**.
4. Confira a carteira e só então desligue a antiga: `docker compose -p hynor down`, **sem** `-v`, que apagaria o banco antigo.

Mantenha uma cópia dos seus dados antes de qualquer mudança. A mudança de modelo não transfere nada para o Hynor Cloud.

## Suporte

- Bugs e dúvidas: [issues no GitHub](https://github.com/Hynor-Finance/hynor/issues).
- Falhas de segurança: usehynor@gmail.com com o assunto “Segurança”, sem issue pública.
