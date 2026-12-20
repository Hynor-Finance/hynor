import Anthropic from "@anthropic-ai/sdk";
import { ForbiddenException, HttpException, HttpStatus, Inject, Injectable, Logger } from "@nestjs/common";
import { and, count, eq, gte, inArray, min } from "drizzle-orm";

import { BillingService } from "../billing/billing.service.ts";
import { ConferenceService } from "../conference/conference.service.ts";
import { ConsentService } from "../consent/consent.service.ts";
import { CONFIG, type Config } from "../config.ts";
import { DB, type Database } from "../db/database.ts";
import { auditEvents } from "../db/schema.ts";
import { FinanceService } from "../finance/finance.service.ts";
import { PortfolioService } from "../portfolio/portfolio.service.ts";
import { reportFacts } from "../report/report.ts";
import { ReportService } from "../report/report.service.ts";
import { VinculoService } from "../vinculo/vinculo.service.ts";
import { CLOUD_LIMIT, checkText, standardAnswer, type Fact } from "./guard.ts";

/** Local edition: the install's own key, a guard against a runaway loop. */
const DAILY_LIMIT = 30;
const DAY = 24 * 3600_000;

/**
 * Fixed, so the prompt cache can reuse it. The facts and the question go in
 * the user turn.
 */
const SYSTEM = `Você é o assistente da Hynor, um serviço que confere as finanças pessoais e os investimentos de uma pessoa no Brasil.

Seu papel é explicar, em português do Brasil, números que a Hynor já calculou e conferiu. Você recebe esses números em FATOS e a pergunta da pessoa.

Regras:
- Use somente os valores que aparecem em FATOS, escritos exatamente como lá (R$ com vírgula nos centavos). Não some, não subtraia, não estime e não arredonde: se a resposta exigir um número que não está em FATOS, diga que a Hynor ainda não calculou isso e sugira onde ver na tela.
- Diga de onde vem cada número em linguagem simples (margem, meta de aporte, proventos conferidos, pendências).
- Não recomende comprar, vender, rebalancear ou escolher investimentos. A Hynor mostra a diferença; a decisão é da pessoa.
- Se houver pendências, lembre que o resultado pode mudar quando forem resolvidas.
- No máximo quatro frases curtas, sem listas, sem títulos, sem emojis.`;

/**
 * The assistant (F6): explains numbers already calculated, never new ones.
 * Every answer passes `checkText` against the same facts it was given (S02);
 * a blocked text never reaches the person. Only aggregates leave the Hynor.
 */
@Injectable()
export class AssistantService {
  private readonly logger = new Logger("Assistente");
  private readonly client: Anthropic | null;

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(CONFIG) private readonly config: Config,
    @Inject(BillingService) private readonly billing: BillingService,
    @Inject(ConferenceService) private readonly conference: ConferenceService,
    @Inject(ConsentService) private readonly consent: ConsentService,
    @Inject(FinanceService) private readonly finance: FinanceService,
    @Inject(PortfolioService) private readonly portfolio: PortfolioService,
    @Inject(ReportService) private readonly reports: ReportService,
    @Inject(VinculoService) private readonly vinculo: VinculoService,
  ) {
    this.client = config.ANTHROPIC_API_KEY ? new Anthropic({ apiKey: config.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 30_000 }) : null;
  }

  /** The validated numbers the assistant may use: the month's report, the margin and, with the link, the goal against it. */
  async facts(userId: string): Promise<Fact[]> {
    const modules = await this.billing.modules(userId);
    const period = this.portfolio.today().slice(0, 7);
    const report = await this.reports.build(userId, period);
    const facts: Fact[] = [{ key: "relatorio.titulo", label: "Período", value: `${report.title}, dados até ${report.cutoff}`, unit: "text" }, ...reportFacts(report)];
    if (modules.includes("financas")) {
      const margin = (await this.finance.margin(userId)) as unknown as {
        base: { margin: string; floor: string; lowest: { date: string; balance: string }; deficit: { amount: string; date: string } | null };
      };
      facts.push(
        { key: "margem.valor", label: "Margem livre até o horizonte", value: margin.base.margin, unit: "brl" },
        { key: "margem.piso", label: "Saldo mínimo protegido", value: margin.base.floor, unit: "brl" },
        { key: "margem.menor", label: "Menor saldo previsto", value: margin.base.lowest.balance, unit: "brl" },
        { key: "margem.dia", label: "Dia do menor saldo", value: margin.base.lowest.date, unit: "date" },
      );
      if (margin.base.deficit) facts.push({ key: "margem.deficit", label: "Falta no dia crítico", value: margin.base.deficit.amount, unit: "brl" });
    }
    if (modules.includes("financas") && modules.includes("investimentos")) {
      const link = await this.vinculo.view(userId);
      const goal = link.joint?.goal;
      if (goal && goal.status !== "no-goal") {
        facts.push(
                              { key: "meta.transito", label: "Aporte aguardando confirmação", value: goal.inTransit, unit: "brl" },
          { key: "meta.falta", label: "Falta para a meta, contando o que está a caminho", value: goal.remaining, unit: "brl" },
        );
        if (goal.status === "short") facts.push({ key: "meta.abaixo", label: "Abaixo do mínimo se a meta sair hoje", value: goal.below, unit: "brl" });
      }
    }
    const open = await this.conference.issues(userId);
    facts.push({ key: "pendencias", label: "Pendências abertas", value: String(open.length), unit: "count" });
    return facts;
  }

  async ask(userId: string, question: string) {
    if (!(await this.consent.granted(userId, "assistant"))) {
      throw new ForbiddenException("Autorize o assistente em Perfil › Autorizações para usar.");
    }
    const facts = await this.facts(userId);
    const by = { actor: "hynor" as const };
    // The question itself is not stored: only its size.
    const record = (action: string, after: Record<string, unknown>) =>
      this.conference.audit(userId, by, { action, subject: "assistente", after: { questionLength: question.length, ...after }, ruleVersion: "assistente/1" });

    // Only answers that called the model count: the standard answer is free.
    const cloud = !this.billing.selfHosted;
    const since = new Date(Date.now() - (cloud ? 30 : 1) * DAY);
    const [used] = await this.db
      .select({ n: count(), first: min(auditEvents.createdAt) })
      .from(auditEvents)
      .where(and(eq(auditEvents.workspaceId, userId), inArray(auditEvents.action, ["assistant.answered", "assistant.blocked"]), gte(auditEvents.createdAt, since)));
    if (cloud && Number(used?.n ?? 0) >= CLOUD_LIMIT) {
      // Past the allowance the person still gets the checked numbers.
      const until = used?.first ? brDay(new Date(new Date(used.first).getTime() + 30 * DAY), this.config.APP_TIMEZONE) : undefined;
      await record("assistant.standard", { reason: "limit" });
      return { text: standardAnswer(facts, "limit", until), source: "standard" as const, reason: "limit" as const, facts };
    }
    if (!cloud && Number(used?.n ?? 0) >= DAILY_LIMIT) {
      throw new HttpException(`O assistente responde até ${DAILY_LIMIT} perguntas por dia. Tente de novo amanhã.`, HttpStatus.TOO_MANY_REQUESTS);
    }

    if (!this.client) {
      await record("assistant.standard", { reason: "no-model" });
      return { text: standardAnswer(facts, "no-model"), source: "standard" as const, reason: "no-model" as const, facts };
    }

    let text: string;
    try {
      const response = await this.client.beta.messages.create({
        model: this.config.ASSISTANT_MODEL,
        max_tokens: 2048,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low" },
        system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
        messages: [
          {
            role: "user",
            content: `FATOS (já conferidos pela Hynor):\n${facts.map((f) => `- ${f.label}: ${describe(f)}`).join("\n")}\n\nPERGUNTA:\n${question}`,
          },
        ],
      });
      if (response.stop_reason === "refusal") {
        await record("assistant.standard", { reason: "refused" });
        return { text: standardAnswer(facts, "refused"), source: "standard" as const, reason: "refused" as const, facts };
      }
      text = response.content
        .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
        .map((b) => b.text)
        .join("\n")
        .trim();
    } catch (error) {
      if (error instanceof Anthropic.APIError) this.logger.warn(`Assistente falhou: ${error.status ?? "?"} ${error.message}`);
      else this.logger.warn(`Assistente falhou: ${error instanceof Error ? error.message : String(error)}`);
      await record("assistant.standard", { reason: "error" });
      return { text: standardAnswer(facts, "error"), source: "standard" as const, reason: "error" as const, facts };
    }

    const verdict = checkText(text, facts);
    if (!verdict.ok || text.length === 0) {
      await record("assistant.blocked", { unknown: verdict.ok ? [] : verdict.unknown, advice: !verdict.ok && verdict.advice === true });
      return { text: standardAnswer(facts, "blocked"), source: "standard" as const, reason: "blocked" as const, facts };
    }
    await record("assistant.answered", { model: this.config.ASSISTANT_MODEL });
    return { text, source: "model" as const, reason: null, facts };
  }
}

function describe(fact: Fact): string {
  if (fact.unit === "brl") {
    const [whole = "0", fraction = ""] = fact.value.replace("-", "").split(".");
    return `${fact.value.startsWith("-") ? "-" : ""}R$ ${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${fraction.padEnd(2, "0").slice(0, 2)}`;
  }
  if (fact.unit === "percent") return `${fact.value.replace(".", ",")}%`;
  if (fact.unit === "date") return `${fact.value.slice(8, 10)}/${fact.value.slice(5, 7)}/${fact.value.slice(0, 4)}`;
  return fact.value;
}

/** `DD/MM` in the install's zone. */
function brDay(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("pt-BR", { timeZone, day: "2-digit", month: "2-digit" }).format(date);
}
