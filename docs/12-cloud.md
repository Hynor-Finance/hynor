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

Ainda não escolhido. A cobrança passa por uma interface (`billing/provider.ts`):

```ts
interface BillingProvider {
  checkout(user, plan): Promise<{ url: string }>;   // página de pagamento
  portal(user): Promise<{ url: string }>;           // trocar cartão, cancelar
  parseWebhook(rawBody, headers): Promise<BillingEvent | null>;
}
```

Hoje existe só o `manual`: a assinatura é ativada pela CLI
(`node dist/cli/subscription.js ativar email@x.com --plano mensal`). Stripe, Mercado Pago
ou Asaas entram como mais uma implementação, sem tocar no resto.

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
emissão de nota fiscal e escolha do provedor de pagamento.
