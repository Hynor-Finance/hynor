/**
 * Closed vocabularies shared by the schema, the validators and the pure
 * calculations. The dashboard mirrors them in `src/types/domain.ts`.
 */

/** Checking, payment (Nubank-style), savings, digital wallet, cash. */
export const ACCOUNT_KINDS = ["checking", "payment", "savings", "wallet", "cash"] as const;
export type AccountKind = (typeof ACCOUNT_KINDS)[number];

export const CATEGORY_KINDS = ["income", "expense"] as const;
export type CategoryKind = (typeof CATEGORY_KINDS)[number];

/**
 * - `income` / `expense`: budget flows.
 * - `transfer`: between two own accounts, never income nor expense.
 * - `investment`: money leaving to investments (aporte). Cash outflow, not consumption.
 * - `redemption`: money back from investments (resgate). Cash inflow, not income.
 * - `invoice_payment`: pays a card invoice. Cash outflow, the purchases were already expenses.
 * - `debt_payment`: a loan installment. Cash outflow; only the interest part is an expense.
 * - `adjustment`: reconciliation with the bank's balance, signed, with a reason.
 */
export const TRANSACTION_KINDS = [
  "income",
  "expense",
  "transfer",
  "investment",
  "redemption",
  "invoice_payment",
  "debt_payment",
  "adjustment",
] as const;
export type TransactionKind = (typeof TRANSACTION_KINDS)[number];

export const TRANSACTION_STATUSES = ["paid", "pending"] as const;
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];

export const PAYMENT_METHODS = ["pix", "boleto", "debit", "credit", "cash", "auto_debit", "transfer"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const SOURCES = ["manual", "csv", "ofx", "xlsx", "recurrence"] as const;
export const IMPORT_FORMATS = ["csv", "ofx", "xlsx"] as const;
export type Source = (typeof SOURCES)[number];

export const RECURRENCE_KINDS = ["income", "expense", "investment"] as const;
export type RecurrenceKind = (typeof RECURRENCE_KINDS)[number];

export const FREQUENCIES = ["weekly", "monthly", "yearly"] as const;
export type Frequency = (typeof FREQUENCIES)[number];

export const GOAL_KINDS = ["goal", "emergency"] as const;
export type GoalKind = (typeof GOAL_KINDS)[number];

export const DEBT_KINDS = ["personal", "payroll", "vehicle", "mortgage", "student", "card", "other"] as const;
export type DebtKind = (typeof DEBT_KINDS)[number];
