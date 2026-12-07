# 10 — Self-hosting

O produto é distribuído como repositório: cada pessoa roda a própria instalação, e
os dados de patrimônio nunca saem do servidor dela. Não existe servidor central da
Hynor — nem para login, nem para telemetria.

## Peças

```
docker-compose.yml
├── web       dashboard (Next.js standalone)    → única porta publicada, 127.0.0.1:3000
├── api       NestJS, em api/                   → só na rede interna
└── postgres  PostgreSQL 17, volume pgdata      → só na rede interna
```

O navegador fala só com o `web`. O `src/proxy.ts` encaminha `/api/*` para o
container `api`, de modo que dashboard e API ficam **na mesma origem**: o cookie de
sessão nunca cruza domínios, e não há CORS para configurar nem errar.

## Instalar

```bash
git clone https://github.com/Hynor-Finance/hynor.git
cd hynor
cp .env.example .env
# preencha:
#   POSTGRES_PASSWORD=$(openssl rand -hex 24)
#   APP_SECRET=$(openssl rand -hex 32)
docker compose up -d
```

Abra `http://localhost:3000`. A primeira tela é **Configurar**: cria a conta
principal. Ela só existe enquanto não há conta nenhuma — a API recusa um segundo
setup, mesmo com duas abas disputando (trava consultiva no Postgres).

**Uma segunda instalação na mesma máquina** (para testar uma versão, por exemplo) vai
em outra pasta, com outro nome de projeto e outra porta: `WEB_PORT=3200` no `.env`
dela e `docker compose -p hynor-teste up -d`. O nome do projeto separa containers e
volume; nunca aponte duas instalações para o mesmo volume.

> **Crie a conta antes de expor a porta.** Até o setup, quem chegar primeiro vira
> dono. Por isso o Compose publica só em `127.0.0.1`.

## Ícone na área de trabalho

Duas formas, que se completam:

- **Instalar como app.** **Perfil → Preferências → App na área de trabalho → Instalar** abre o
  diálogo do próprio navegador (Chrome e Edge; `src/hooks/install-app.ts`), e o ícone de
  instalar na barra de endereço faz o mesmo. Ele ganha ícone e janela própria (`src/app/manifest.ts`).
  Como os containers sobem com o Docker (`restart: unless-stopped`), basta o Docker
  Desktop abrir junto com o computador.
- **Atalho que liga a instalação.** Abre o Docker se estiver fechado, roda
  `docker compose up -d`, espera o painel responder e abre o navegador em `APP_URL`:

  ```bash
  ./scripts/criar-atalho.sh                                   # macOS e Linux
  powershell -ExecutionPolicy Bypass -File scripts\criar-atalho.ps1   # Windows
  ```

  No macOS cria `Hynor.app` na Área de Trabalho (um applet assinado localmente, montado
  fora da pasta para não esbarrar nos atributos do iCloud); no Linux, uma entrada no menu
  de aplicativos; no Windows, `Hynor.lnk`. O atalho guarda o caminho da instalação e o
  nome do projeto Compose (para quem usou `-p`): mudou a pasta, rode de novo. Quando algo
  falha, aparece um aviso, e o registro fica em `~/Library/Logs/Hynor.log` (macOS) ou
  `~/.cache/hynor.log` (Linux).

## Atualizar

```bash
git pull
docker compose up -d --build
```

As migrations do banco (`api/drizzle/`) rodam sozinhas a cada boot da API, de forma
idempotente. Não há passo manual. Antes de atualizar, baixe um backup pelo Perfil
(ou o `pg_dump` abaixo): uma migration não tem volta.

## Esqueci a senha

Não há "esqueci minha senha" por e-mail: a instalação não manda e-mail, e quem
tem acesso ao servidor já é o dono dos dados. A troca é feita por lá:

```bash
docker compose exec api node dist/cli/reset-password.js
```

Pede a senha nova duas vezes, sem mostrá-la, e encerra todas as sessões da conta.
Com mais de uma conta, passe o e-mail. Perdeu também o celular e os códigos de
recuperação? Acrescente `--sem-2fa` e ative o 2FA de novo no Perfil.

## Backup

### Pelo painel

**Perfil → Backup dos dados → Baixar backup** gera `hynor-backup-AAAA-MM-DD.json`
com os ativos, os lançamentos, os contratos de renda fixa, as metas e o layout do
Início. É o caminho para levar a carteira para outra instalação ou outra conta.

**Restaurar de um arquivo** mostra o que há no arquivo, pede a senha de novo e
**substitui** a carteira da conta. A conta em si (senha, 2FA, sessões), o histórico
de importações e as cotações não vão no arquivo.

### O banco inteiro

Os dados estão no volume `pgdata`. Backup:

```bash
docker compose exec -T postgres pg_dump -U hynor -Fc hynor > backup-$(date +%F).dump
```

Restaurar numa instalação nova (com o mesmo `.env`):

```bash
docker compose up -d postgres
docker compose exec -T postgres pg_restore -U hynor -d hynor --clean --if-exists < backup.dump
docker compose up -d
```

**Guarde o `.env` junto do backup.** O `APP_SECRET` cifra a chave do 2FA de cada
conta: restaurar o banco com outro segredo deixa o 2FA ilegível, e a conta só entra
desativando-o direto no banco.

## Acessar de outro aparelho

Por padrão só a própria máquina abre o dashboard. Para o celular ou outro
computador, em ordem de preferência:

1. **Tailscale** ou **Cloudflare Tunnel** — HTTPS sem abrir porta no roteador.
2. **Caddy** na frente, com domínio próprio — HTTPS automático.
3. **Rede local sem HTTPS** — `BIND_ADDRESS=0.0.0.0` e `APP_URL=http://<ip>:3000`.
   Só numa rede de confiança: a senha trafega sem cifra.

Em todos os casos, `APP_URL` precisa ser exatamente o endereço digitado no
navegador. A API recusa escrita vinda de outra origem (proteção contra CSRF), e com
`https://` em `APP_URL` os cookies passam a exigir conexão segura.

## Modelo de segurança

Self-hosted não é sinônimo de seguro: muda **quem** opera a segurança. O que o
código garante sozinho:

| Ameaça | Defesa |
| --- | --- |
| Senha vazada de outro site | 2FA por TOTP (qualquer app autenticador) e 10 códigos de recuperação |
| Força bruta | 10 tentativas por minuto **por conta** e por IP nas rotas de senha e código; 5 erros no 2FA derrubam a tentativa |
| IP forjado para fugir do limite | O limite por conta não depende do IP. (O Next repassa um `X-Forwarded-For` enviado pelo navegador sem acrescentar o IP real, então o IP só é confiável com um proxy na frente — Caddy, Tailscale) |
| Código 2FA lido por cima do ombro | Anti-replay: cada passo de 30s só entra uma vez |
| Descobrir quais e-mails têm conta | Mesma resposta e mesmo tempo para e-mail inexistente e senha errada |
| Roubo do banco | Senhas em scrypt (N=2¹⁷); sessões e códigos guardados só como SHA-256; chave do 2FA cifrada com AES-256-GCM |
| Roubo de sessão por script | Cookie `HttpOnly`, `SameSite=Strict` |
| Formulário de outro site (CSRF) | `SameSite=Strict` e checagem de `Origin` em toda escrita |
| Senha antiga conhecida | Trocar a senha ou ativar o 2FA derruba os outros aparelhos |
| Rede | Só o dashboard publica porta, e só em 127.0.0.1 |

### O que sai da instalação

Só dados de mercado. A API chama Yahoo Finance, CoinGecko, o Banco Central, a B3
(proventos), a CVM (cotas de fundos e previdência) e o Tesouro Transparente (preços
do Tesouro Direto), e as fontes de logos — `icons.brapi.dev` (B3), Financial Modeling Prep
(EUA) e CoinCap (cripto) — levando
**apenas tickers, ids de moeda, número de série e datas** — nunca nome, e-mail,
quantidades ou valores — com um `User-Agent` genérico. Quem quiser zero tráfego
externo põe `MARKET_DATA=off` no `.env`: cada ativo passa a valer o último preço
lançado, a comparação com CDI/Ibovespa some, não há proventos automáticos e os
ativos voltam ao ícone da classe.

O navegador não fala com ninguém além da instalação: nem CDN de fonte, nem analytics.
A fonte Satoshi é baixada da Fontshare **uma vez, no build** (`scripts/fetch-fonts.mjs`),
porque a licença dela não permite guardá-la neste repositório; daí em diante o painel a
serve sozinho. Sem internet no build, a interface usa a Inter, que vem junto.

A CVM não recebe nem o CNPJ: a API baixa o informe diário **inteiro** de cada mês
(todos os fundos do país, ~11 MB compactado) e filtra aqui dentro. Na primeira
sincronização de um fundo antigo isso são dezenas de arquivos; depois, um por dia
no máximo. O Tesouro segue a mesma regra: um arquivo com todos os títulos, baixado
inteiro, sem dizer quais você tem.

Os logos passam **pela API**, nunca direto do navegador para a fonte: senão cada
visita entregaria a terceiros a lista de tickers da carteira, a partir do IP de
quem usa. A API busca cada logo uma vez e guarda em cache por 30 dias (ausências,
7) num diretório temporário do container — `LOGO_CACHE_DIR` muda o lugar.

O que fica com quem hospeda: HTTPS, backup, atualizar de tempos em tempos
(`git pull` e `docker compose up -d --build`) e não versionar o `.env`.

## Licença

AGPL-3.0 (`LICENSE`). Quem oferecer uma versão modificada como serviço pela rede
precisa publicar o código dela. Impede que alguém feche o projeto e o revenda como
SaaS.

### O custo do limite por conta

Quem souber o e-mail da conta pode gastar as 10 tentativas por minuto de
propósito e atrasar um login novo enquanto insistir. É a troca consciente: o
contrário deixaria a senha exposta a chutes ilimitados. Sessões já abertas não
são afetadas — duram 30 dias (`SESSION_DAYS`).
