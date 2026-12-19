/**
 * The version of each calculation rule. Every closing, link and audit event
 * records the version it was computed with, so a number can always be traced
 * to the rule that produced it. Change the rule → bump its version here.
 */
export const RULE_VERSIONS = {
  /** Lowest projected balance minus the protected floor (F3). */
  margin: "margem/1",
  /** Contiguous source periods per subject. */
  coverage: "cobertura/1",
  /** What makes a month "conferido" and what goes into its totals. */
  closing: "fechamento/1",
  /** When two records may be linked without asking. */
  matching: "conciliacao/1",
  /** When a broker credit proves a proventos event (F4). */
  dividends: "proventos/1",
  /** Weight against a confirmed target, with the person's tolerance (F4). */
  targets: "metas/1",
  /** How the wallet's change splits into new money, proventos and market (F4). */
  variation: "variacao/1",
  aporte: "aporte/1",
} as const;

export type Rule = keyof typeof RULE_VERSIONS;
