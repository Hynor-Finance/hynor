# Motor de conferência

Infraestrutura comum aos produtos (Finanças e Investimentos agora, Business depois). Fica em `api/src/conference/`, no schema `conferencia`. As tabelas são separadas por espaço (`workspace_id`), com RLS por participação (`docs/espacos.md`). O motor não lê tabelas de produto: os produtos chamam o motor.

| Peça | Onde | Regra |
| --- | --- | --- |
| Fontes | `sources`, `recordSource`, `withdrawSource` | Cada importação registra a conta, o período coberto e uma impressão digital. O mesmo arquivo de novo não cria outra fonte. Desfazer a importação retira a fonte, sem apagar. |
| Cobertura | `coverage.ts`, `coverage()` | "Conferido até o dia X" é o fim da corrente de períodos sem buraco desde o início do intervalo. Falta de dado é lacuna, nunca zero. |
| Pendências | `issues`, `raise`, `syncIssues`, `decide` | A chave é única por espaço. Rodar de novo não duplica. Resolvida com a mesma evidência não reabre; com evidência nova, reabre. `syncIssues` resolve o que a rotina não encontra mais. Adiar esconde até a data. |
| Vínculos | `links`, `link`, `undoLink`, `onUndo` | A Hynor vincula sozinha só o inequívoco; a escolha entre candidatos é da pessoa. Desfazer marca o vínculo como inativo e chama o produto para restaurar os registros. |
| Fechamentos | `closings`, `close` | Versionados por competência. A mesma entrada devolve a versão atual, sem versão nova nem aviso. Arquivo tardio gera a versão seguinte com os totais que mudaram (`diff.ts`, em centavos). `closed` só com todas as contas do escopo cobrindo o mês e nenhuma pendência bloqueante; senão é prévia, com a lista do que falta. |
| Versão da regra | `rules.ts` | Fechamentos, vínculos e eventos de auditoria gravam a versão da regra usada. Mudou a regra, sobe a versão. |
| Rotinas | `runs`, `runOnce` | Uma execução por rotina e entrada: a mesma entrada devolve o resultado anterior sem rodar. Execução que falhou pode ser repetida. |
| Autonomia | `autonomy.ts` | Três níveis: **automático** (recalcular, aplicar regra aprovada, fechar período completo, vincular o inequívoco), **com confirmação** (aceitar recorrência, mudar limite ou meta, escolher entre parecidos, vincular produtos, ligar canal externo) e **fora da Hynor** (mover dinheiro, enviar ordem, recomendar ativo, cancelar contrato, transmitir declaração). |
| Auditoria | `audit_events`, `audit` | Só acréscimo: a RLS permite ler e inserir, sem UPDATE nem DELETE. Sai junto com a conta, pela cascata da chave estrangeira. |

**API** (`/api/conference`, exige assinatura ativa): `GET coverage`, `GET issues`, `POST issues/:id/resolve|dismiss|defer`, `GET links`, `POST links/:id/undo`, `GET closings`, `GET audit`.

**Já ligado:** a importação do Finanças registra fonte (período explícito, como o do OFX, ou a primeira e a última linha), e desfazer a importação retira a fonte.

## Finanças (F3)

A decisão é pura, em `api/src/finance/checks.ts` (testes em `checks.test.ts` e `rev05.test.ts`). `FinanceService.conferir` aplica o resultado em uma transação, via `runOnce`. Roda depois de importar, depois de desfazer uma importação e a cada `GET /finance/conferencia`; a mesma entrada não roda de novo.

| Prefixo | O que encontra | O que faz |
| --- | --- | --- |
| `financas:extrato:` | Conta com extrato e algo previsto depois do último dia coberto (F05) | Pede o extrato. A evidência é só a cobertura: dispensado, só volta com extrato novo. Conta sem extrato nunca recebe o pedido. |
| `financas:previsao:` | Previsão vencida dentro do período coberto | Um lançamento livre com o valor exato, na mesma conta e a até 5 dias: **vincula sozinho** (`forecast-payment`, desfazer devolve a ocorrência à previsão). Vários: a pessoa escolhe. Parecido com outro valor: diferença ("veio R$ 13,00 acima"), com o vínculo como proposta. Nenhum: não chegou (entrada é bloqueante e fica fora da margem). Um par desfeito pela pessoa não é vinculado nem proposto de novo. |
| `financas:auditoria:` | Cobranças iguais no mesmo dia (A01) e reajuste acima de 10% entre os dois últimos pagamentos | Mostra, sem apagar nem juntar. As duas cobranças continuam lançadas. |
| `financas:sugestao:` | Padrão mensal, semanal ou anual (sazonalidade: um por ano, cerca de 12 meses de distância) | Propõe prever os próximos (`accept-recurrence`, com confirmação). Dispensada, a sugestão não volta enquanto a evidência for a mesma (M01). |

**Fechamento:** o mês anterior e o atual, a cada rodada, com os totais de `monthTotals`. O mês corrente é sempre prévia.

**Rotas:** `GET /finance/conferencia` (roda a rotina e devolve margem, cobertura, fila, fechamentos e vínculos descritos), `POST /finance/conferencia/link`, `POST /finance/conferencia/issues/:id/accept`, `GET /finance/margin`, `POST /finance/margin/scenario`, `GET /finance/coverage`.

**Painel:** Início abre com o cartão de margem (dia crítico, "Conferido até…", o que ficou fora da conta, interruptores de cenário) e até três pendências. `/financas/conferencia` tem a fila inteira e os vínculos com desfazer. Relatórios mostra os fechamentos por competência, com versão, corte, o que mudou e o que falta.

**Testes:** `npm test` roda a lógica pura. `TEST_DATABASE_URL=… npm run test:db` roda o motor num Postgres descartável (papel sem SUPERUSER e sem BYPASSRLS), com migrações e RLS.

## Investimentos (F4)

A decisão é pura, em `api/src/portfolio/checks.ts` e `variation.ts` (testes em `checks.test.ts`). `InvestimentosConferencia.conferir` aplica o resultado via `runOnce`. Roda depois de importar ou desfazer um extrato, depois de uma confirmação manual e a cada `GET /investments/conferencia`.

| Prefixo | O que encontra | O que faz |
| --- | --- | --- |
| `investimentos:provento:` | Provento com data de pagamento já passada (I01) | O calendário só diz o previsto. Crédito livre no extrato com o valor exato e o nome do ativo, a até 5 dias: **vincula sozinho** (`dividend-credit`, desfazer não volta a propor o mesmo par). Com o nome e outro valor: diferença ("R$ 0,20 a esclarecer"), com as duas evidências e sem atribuir causa. Valor exato sem o nome: proposta. Extrato cobre a data e nada veio: ausente. |
| `investimentos:extrato:` | Proventos vencidos sem extrato que cubra a data | Um pedido só, com a contagem. Até lá, ficam como previstos, não como recebidos. |
| `investimentos:meta:` | Classe fora da tolerância da meta gravada (I02) | Só conta meta que a pessoa gravou (`targets_confirmed_at`); modelo visto em Educação não vira meta. Desvio em p.p., tolerância da pessoa (padrão 5). Cotação com mais de 5 dias suspende o aviso e mantém o que estava aberto. A evidência é meta, tolerância e sentido, não a participação: a decisão de manter não reabre a cada cotação. |

**Extrato da corretora** (`cash_imports`, `cash_lines`): OFX, CSV ou .xlsx, com prévia. Cada linha é classificada (aporte, retirada, compra ou venda, custo, provento). A mesma linha duas vezes é uma só (`external_id`). Desfazer apaga as linhas, retira a fonte e desfaz os vínculos que dependiam delas.

**Confirmação manual** (`dividend_confirmations`): valor, data e onde a pessoa viu. Aparece como "Confirmado à mão", nunca como extrato.

**Variação do mês:** `mercado = fim − início − (compras − vendas)`. O dinheiro novo vem do extrato (aportes − retiradas) quando ele cobre o mês inteiro. Sem isso, é estimado pelas operações e a tela diz isso. O que ficou em caixa na corretora fecha a conta (`início + dinheiro novo − caixa + mercado = fim`). Proventos conferidos entram no resultado em reais, não no valor. Rentabilidade ponderada no tempo. Ativo sem cotação torna a variação parcial.

**Painel:** o card "Conferência" no Início (no lugar do resumo de proventos) e em Proventos traz a frase do mês da p. 19, a data do extrato e as pendências. A agenda marca cada provento como conferido no extrato, confirmado à mão, diferença, ausente ou aguardando extrato. Em Distribuição, o desvio em p.p. e a tolerância. Sem meta gravada, a lista de ativos mostra só a composição. Em Relatórios, "Por que a carteira mudou" e a fila completa.

## Vínculo Finanças ↔ Investimentos (F5)

Opcional e só no plano Conjunto: `@RequiresModule("financas", "investimentos")` recusa com 402 quem tem um produto só. Fica desligado até a pessoa ligar (`product_links`). A decisão é pura, em `api/src/vinculo/checks.ts` (testes em `checks.test.ts`); `VinculoService` aplica.

| Prefixo | O que encontra | O que faz |
| --- | --- | --- |
| `vinculo:aporte:` | Saída do banco para a corretora (lançamento do tipo aporte, ou despesa que cita a corretora) | Crédito de aporte no extrato da corretora, mesmo valor, até 4 dias depois, um só: **vincula sozinho** (`aporte`) e a despesa vira aporte, deixando de contar como consumo. Desfazer devolve o tipo original e não volta a propor o par. Dois candidatos: a pessoa escolhe. Só a saída visível: "aguardando confirmação". O extrato da corretora cobre os dias e o crédito não veio: pendência. |
| `vinculo:desligado` | O vínculo foi desligado | Uma nota só, dizendo quantos aportes conferidos continuam registrados e quantas pendências conjuntas fecharam. |

**Meta contra a margem** (p. 22): o que a meta de aporte do mês ainda pede, depois do confirmado e do que está em trânsito, entra como saída hoje num cenário da margem. Se o menor saldo cair abaixo do piso, aparece a frase da p. 22 com a data crítica. Dinheiro em trânsito não fecha a meta: só o crédito no extrato da corretora fecha. A simulação (`POST /vinculo/simulate`) usa a mesma margem e não grava nada.

**Desligar** (V02): os cálculos conjuntos param e as pendências `vinculo:aporte:` fecham. Os aportes já conferidos continuam registrados como aporte, e cada um pode ser desfeito em Vínculos.

**Painel:** o card do vínculo no Início do Finanças e em Proventos. Desligado, explica o que faz; ligado, mostra o aporte do mês com as duas pontas, a meta contra a margem, a simulação e o botão de desligar.

## Relatório mensal, assistente e autorizações (F6)

**Relatório do mês** (`api/src/report/report.ts`, p. 27): montado só com números já conferidos (fechamento do Finanças, contagem de vínculos e pendências do mês, proventos conferidos, aporte confirmado). Nenhum modelo escreve o relatório. Cabeçalho com "conferido até", escopo ("Duas contas, um cartão e uma carteira entraram neste resumo."), a pendência mais importante, números, trabalho realizado e próxima ação. Fica de fora o "tempo estimado poupado" da p. 27: o próprio PDF chama o método de ilustrativo. Cada mudança de conteúdo vira uma versão nova em `monthly_reports`; as anteriores ficam. Página `/relatorio`, com atalho nos Relatórios dos dois produtos.

**Assistente** (`api/src/assistant/`): explica os números do relatório, da margem e da meta contra a margem. Recebe só totais, nunca extrato nem descrição de lançamento. Toda resposta passa por `checkText` (S02): cada valor em R$ e cada percentual precisa bater com um fato conferido, e texto que recomenda comprar, vender ou rebalancear (CVM 19) também é bloqueado. Texto bloqueado nunca chega à pessoa; ela recebe a mensagem padrão com os totais corretos. Sem `ANTHROPIC_API_KEY`, a resposta é sempre a mensagem padrão. Modelo em `ASSISTANT_MODEL` (padrão `claude-opus-5-5`, esforço baixo, fallback do servidor em recusa). Limite de 30 perguntas por dia. A pergunta não é guardada, só o tamanho dela, na auditoria.

**Resumo por e-mail** (S03): a partir do dia 2, o cron diário (`/api/reports/cron`) põe o relatório do mês anterior na fila de quem autorizou, uma vez só (`report_deliveries`, único por pessoa, mês e canal). Antes de enviar, a autorização é verificada de novo. A chave de idempotência do Resend é a mesma da fila, então uma queda entre enviar e gravar não gera um segundo e-mail. Sem `RESEND_API_KEY` e `MAIL_FROM`, a fila espera e o relatório fica no app.

**Autorizações** (p. 29, `authorizations`): assistente, resumo por e-mail e vínculo são permissões separadas, em Perfil › Autorizações, cada uma com finalidade e dados usados. Revogar o resumo cancela o que estiver na fila; autorizar de novo devolve à fila o envio cancelado.

**Isolamento** (S01): relatório de outra pessoa responde 404 sem nenhum dado e registra `access.denied` na auditoria de quem tentou.

**Exclusão de conta**: a exclusão e o registro dela (`account_deletions`) acontecem na mesma transação. O registro guarda só um HMAC do id e o que ficou fora da Hynor e por quê (cobranças no Stripe).
