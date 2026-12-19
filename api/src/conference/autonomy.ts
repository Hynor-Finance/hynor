/**
 * Three levels of autonomy (`docs/conferencia.md`):
 *
 * - `automatic`: Hynor does it and it can be undone — recalculate, apply an
 *   approved rule, close a complete period, link an unambiguous match.
 * - `confirm`: Hynor proposes, shows the effect, and the person decides —
 *   accept a new recurrence, change a limit or goal, pick between similar
 *   entries, link products, turn on an external channel.
 * - `forbidden`: never, whoever asks — move money, send orders, recommend a
 *   specific asset, cancel a contract, file a tax return.
 */

import { ForbiddenException } from "@nestjs/common";

export const AUTONOMY = {
  recalculate: "automatic",
  "apply-approved-rule": "automatic",
  "close-complete-period": "automatic",
  "link-unambiguous": "automatic",
  "accept-recurrence": "confirm",
  "change-limit-or-goal": "confirm",
  "choose-between-similar": "confirm",
  "link-products": "confirm",
  "enable-external-channel": "confirm",
  "move-money": "forbidden",
  "send-order": "forbidden",
  "recommend-asset": "forbidden",
  "cancel-contract": "forbidden",
  "file-tax-return": "forbidden",
} as const;

export type Action = keyof typeof AUTONOMY;
export type Autonomy = (typeof AUTONOMY)[Action];

/**
 * May Hynor do `action` now? `automatic` always; `confirm` only with the
 * person's confirmation; `forbidden` never. Pure, for the tests.
 */
export function permits(action: Action, confirmed: boolean): boolean {
  const level = AUTONOMY[action];
  if (level === "automatic") return true;
  if (level === "confirm") return confirmed;
  return false;
}

export function assertPermitted(action: Action, confirmed = false): void {
  if (permits(action, confirmed)) return;
  throw new ForbiddenException(
    AUTONOMY[action] === "forbidden"
      ? "Esta ação está fora do que a Hynor faz: ela fica com você."
      : "Esta ação precisa da sua confirmação.",
  );
}
