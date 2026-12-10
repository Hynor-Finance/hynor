# 12 — Hynor Cloud

O Hynor tem duas edições, **do mesmo código**:

| | Self-hosted | Cloud |
| --- | --- | --- |
| Preço | Grátis | R$ 12,99/mês ou R$ 129,90/ano |
| Quem hospeda | Você (Docker) | Hynor-Finance |
| Contas | Um dono por instalação (`/configurar`) | Cadastro aberto (`/criar-conta`), cada pessoa com a sua carteira |
| Cotações | A cada 2 min no pregão | A cada 1 min no pregão; cripto pela Binance a cada 1 min, 24 h |
| Backup, atualização, HTTPS | Por conta de quem hospeda | Por nossa conta |
| Código | AGPL-3.0, este repositório | O mesmo; nada de recurso fechado |

A edição sai de uma variável: `HYNOR_EDITION=self-hosted` (padrão) ou `cloud`. **Não há
fork nem pasta "cloud" com outra versão do produto.** O que o Cloud vende é operação —
hospedagem, backup, atualização, cotação mais frequente — e não funcionalidade
escondida. Quem quiser pode rodar o Cloud em casa: a licença permite, e é justamente isso
que torna a promessa de privacidade verificável.

## Promessas honestas

- **Tempo real.** Cotações da B3 vêm de fontes gratuitas, com cerca de 15 minutos de
  atraso. O Cloud atualiza a cada minuto, mas o dado da B3 continua atrasado — e a página
  de preços diz isso. Cripto (Binance) é tempo real de verdade. Tempo real da B3 exige
  provedor licenciado; entra só quando a base de assinantes pagar a licença.
- **Privacidade.** No self-hosted ninguém vê a carteira. No Cloud os dados ficam no nosso
  servidor: o site não pode dizer "nem a gente" sobre o Cloud. Ver "Isolamento".

## Isolamento entre clientes

Uma instalação, um banco, várias pessoas. É o desenho que cabe em R$ 12,99: as cotações
são buscadas uma vez para todos (`market_*` já é compartilhado), e o custo por cliente é
algumas linhas no banco.

Duas camadas, para que um erro numa não vaze dados:

1. **Na aplicação** — toda consulta a dado de carteira filtra por `user_id`, como já é hoje.
2. **No banco** — Row-Level Security (migração `0009`). Cada tabela com dono tem a
   política `tenant`: a linha só aparece se `user_id` for o do usuário da requisição. Uma
   consulta que esqueça o `where user_id = …` volta vazia em vez de devolver a carteira
   de outra pessoa.

Como o banco sabe quem pede: `db/tenant.ts` guarda o id do usuário autenticado num
`AsyncLocalStorage` durante a requisição; a cada conexão tirada do pool, a API grava
`app.user_id` na sessão do Postgres antes de qualquer consulta — sempre, inclusive vazio,
para que nada passe de uma requisição para outra.

Sem usuário (login, sincronização de cotações, CLI) a política libera: são caminhos que
não servem carteira a ninguém, ou que precisam achar a sessão antes de saber o dono.

Superusuário do Postgres ignora RLS. Por isso, com `HYNOR_EDITION=cloud` a API **se recusa
a subir** se o `DATABASE_URL` for de um papel `superuser` ou `bypassrls`. No self-hosted
o papel padrão do container é superusuário e a política não pesa — lá só existe um dono.

## Assinatura

Tabela `subscriptions` (uma por usuário):

| Campo | |
| --- | --- |
| `plan` | `cloud-monthly` · `cloud-yearly` |
| `status` | `pending` (criou a conta, não pagou) · `active` · `past_due` · `canceled` |
| `current_period_end` | Até quando está pago |
| `provider`, `provider_customer_id`, `provider_subscription_id` | Quem cobra e os ids de lá |

Regra de acesso, no `SubscriptionGuard` (só no Cloud): com status `active`, ou
`past_due`/`canceled` ainda dentro do período pago, tudo funciona. Fora disso, a API
responde **402** em tudo que não for conta, perfil e assinatura, e o painel leva para
`/assinatura`. **Os dados nunca são apagados por falta de pagamento** — a pessoa sempre
consegue entrar e baixar o backup.

### Provedor de pagamento

A cobrança passa por uma interface (`api/src/billing/provider.ts`), com duas
implementações, escolhidas por `BILLING_PROVIDER`:

- `manual` (padrão): a assinatura é ativada pela CLI
  (`node dist/cli/subscription.js ativar email@x.com --plano mensal`).
- `stripe`: Checkout para pagar, Customer Portal para trocar cartão, mudar de plano ou
  cancelar, e webhook para tudo o que acontece depois (`api/src/billing/stripe.ts`).

### Stripe

**Fluxo.** Em `/assinatura`, "Assinar" cria (uma vez) o cliente na Stripe, guarda o
`provider_customer_id` na linha de `subscriptions` e abre o Checkout. A Stripe devolve
para `/assinatura?pagamento=confirmando`, que consulta a API a cada 2 s até o webhook
ativar a assinatura. Quem já paga e clica em assinar vai para o portal, nunca para um
segundo Checkout.

**Webhook** em `POST /api/billing/webhook`. Pública, mas a assinatura `Stripe-Signature`
é conferida sobre o corpo cru (`rawBody: true` no `main.ts`) antes de qualquer coisa. Cada
evento aponta para uma assinatura; a API a **relê da Stripe** e copia o estado inteiro.
Evento atrasado ou fora de ordem não faz mal, e o mesmo evento duas vezes dá o mesmo
resultado. A conta é achada pelo `provider_customer_id`, nunca por metadata.

| Status na Stripe | `status` aqui | `current_period_end` |
| --- | --- | --- |
| `active`, `trialing` | `active` | fim do período |
| `past_due`, `unpaid`, `paused` | `past_due` | início do período + 7 dias de carência |
| `canceled` | `canceled` | `ended_at` (fim do período, ou agora) |
| `incomplete`, `incomplete_expired` | `pending` | — |

Na renovação que falha, a Stripe já avançou o período; o que estava pago terminou no
início dele. Os 7 dias cobrem as novas tentativas no cartão. Disputa, reembolso e alerta
de fraude só geram aviso no log: alguém olha no painel da Stripe.

**Excluir conta** apaga o cliente na Stripe: cancela a cobrança na hora e remove cartão e
contato (LGPD). Só acontece depois de a senha conferir.

**Preços** ficam na Stripe, achados por *lookup key* (`hynor_cloud_monthly`,
`hynor_cloud_yearly`), em BRL, os mesmos de `api/src/billing/plans.ts`. Para mudar o preço,
mude `plans.ts` e rode a CLI de novo: ela cria o preço novo, transfere a lookup key e
desativa o antigo. Quem já assina continua no preço antigo até migrar.

#### Configurar uma conta Stripe

1. **Conta.** Crie em dashboard.stripe.com. Pode ser como pessoa física (CPF). A conta
   pede dados pessoais, conta bancária no seu nome, endereço do site e descrição do
   negócio. Para ativar pagamentos reais a Stripe também exige site no ar com preço,
   termos de uso, política de privacidade e forma de contato.
2. **Meios de pagamento.** Em *Settings → Payment methods*. O código não fixa nenhum: o
   Checkout mostra o que estiver ligado e for compatível com assinatura (cartão sempre).
3. **Produto, preços, portal e webhook**, de uma vez, com uma chave de configuração (a
   `sk_` ou uma restrita com escrita em Products, Prices, Customer portal e Webhook
   endpoints). A chave vai só no comando, não fica em arquivo:

   ```bash
   docker compose exec -e STRIPE_API_KEY=sk_test_… api \
     node dist/cli/stripe-setup.js --webhook https://SEU-DOMINIO/api/billing/webhook
   ```

   Ela imprime o `STRIPE_WEBHOOK_SECRET`. Rodar de novo só confere e corrige.
4. **Chave da API, restrita** (*Developers → API keys → Create restricted key*), com só:

   | Recurso | Permissão |
   | --- | --- |
   | Customers | Write |
   | Checkout Sessions | Write |
   | Customer portal | Write |
   | Subscriptions | Write |
   | Prices | Read |

5. **`.env` do Cloud**:

   ```bash
   HYNOR_EDITION=cloud
   BILLING_PROVIDER=stripe
   STRIPE_API_KEY=rk_live_…
   STRIPE_WEBHOOK_SECRET=whsec_…
   ```

   A API não sobe com `BILLING_PROVIDER=stripe` sem as duas chaves.
6. **Cobrança que falha** (*Settings → Billing → Subscriptions and emails*): ligar as novas
   tentativas automáticas, os e-mails de cartão recusado e, no fim, "cancelar a assinatura".

Faça tudo primeiro numa *sandbox* (chaves `_test_`), com o cartão de teste
`4242 4242 4242 4242`. Em desenvolvimento, sem domínio público:
`stripe listen --forward-to localhost:3000/api/billing/webhook` (Stripe CLI), que imprime um
`whsec_` só daquela sessão.

**Impostos.** A Stripe não emite nota fiscal brasileira, e o Stripe Tax não está ligado
(`automatic_tax` desligado de propósito). A nota fiscal fica fora do código; ver
"Operação do Cloud".

## Conta

- **Cadastro**: `POST /api/auth/signup` (só no Cloud), com o mesmo limite de tentativas do
  login. Cria usuário `member` e assinatura `pending`.
- **`/configurar` não existe no Cloud** — não há "dono da instalação".
- **Excluir conta** (LGPD): no Perfil, com a senha. Apaga usuário, carteira, sessões e
  assinatura; avisa o provedor para cancelar a cobrança.
- **Portabilidade**: o backup em JSON do Perfil vale nas duas edições. Sair do Cloud para o
  self-hosted é baixar o arquivo e restaurar na sua instalação.

## Operação do Cloud

Fora deste repositório, num repositório privado de infraestrutura (`Hynor-Finance/cloud-infra`):
servidor, domínio, HTTPS, `pg_dump` diário cifrado fora do servidor, monitoramento e os
segredos (`APP_SECRET`, chaves do provedor de pagamento). Aqui fica só o que o produto
precisa para rodar nos dois modos.

Pendências antes de cobrar de alguém: termos de uso, política de privacidade (LGPD),
emissão de nota fiscal e a conta Stripe ativada para produção.
