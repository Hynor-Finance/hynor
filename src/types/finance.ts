/**
 * Tipos de dominio.
 *
 * Todo valor monetario e `string`, nao `number`: e o formato que o driver do
 * Postgres devolve para colunas `numeric` e o unico que preserva a precisao
 * exata ate a camada de apresentacao. Ver regra 9 em CLAUDE.md.
 */

/** Valor monetario exato, como vem de uma coluna `numeric`. Ex.: `"249196.00"`. */
export type Decimal = string;

/** Instante em UTC, ISO 8601. A conversao de fuso acontece na apresentacao. */
export type Timestamp = string;

// ------------------------------------------------------------------------- perfil

export type Profile = {
  name: string;
  email: string;
  planLabel: string;
  /** Desde quando é cliente, ISO. */
  memberSince: Timestamp;
  /** Iniciais usadas enquanto não há foto. */
  initials: string;
  twoFactorEnabled: boolean;
};

// ------------------------------------------------------------------ finanças

export type Day = string;

export type AccountKind = "checking" | "payment" | "savings" | "wallet" | "cash";
export type TransactionKind =
  | "income"
  | "expense"
  | "transfer"
  | "investment"
  | "redemption"
  | "invoice_payment"
  | "debt_payment"
  | "adjustment";
export type TransactionStatus = "paid" | "pending";
export type PaymentMethod = "pix" | "boleto" | "debit" | "credit" | "cash" | "auto_debit" | "transfer";
export type Frequency = "weekly" | "monthly" | "yearly";
export type RecurrenceKind = "income" | "expense" | "investment";
export type DebtKind = "personal" | "payroll" | "vehicle" | "mortgage" | "student" | "card" | "other";
export type Horizon = "7d" | "30d" | "3m" | "6m" | "12m";

/** Conta bancária, carteira digital ou dinheiro. (`Account` é a conta de login.) */
export type BankAccount = {
  id: string;
  name: string;
  kind: AccountKind;
  institution: string | null;
  holder: string | null;
  openingBalance: Decimal;
  openingDate: Day;
  source: string;
  blocked: Decimal;
  overdraftLimit: Decimal;
  inBudget: boolean;
  inProjection: boolean;
  inNetWorth: boolean;
  archivedAt: Timestamp | null;
  balance: Decimal;
  available: Decimal;
  lastActivity: Day | null;
  lastUpdate: Timestamp;
};

export type NewBankAccount = {
  name: string;
  kind: AccountKind;
  institution?: string | null;
  holder?: string | null;
  openingBalance: Decimal;
  openingDate: Day;
  blocked?: Decimal;
  overdraftLimit?: Decimal;
  inBudget?: boolean;
  inProjection?: boolean;
  inNetWorth?: boolean;
};

export type InvoiceStatus = "open" | "closed" | "paid" | "partial" | "overdue";

export type Invoice = {
  cardId: string;
  month: Day;
  closingDate: Day;
  dueDate: Day;
  total: Decimal;
  paid: Decimal;
  remaining: Decimal;
  status: InvoiceStatus;
  items: number;
};

export type CreditCard = {
  id: string;
  name: string;
  institution: string | null;
  limitAmount: Decimal;
  closingDay: number;
  dueDay: number;
  payAccountId: string | null;
  payAccountName: string | null;
  parentId: string | null;
  parentName: string | null;
  archivedAt: Timestamp | null;
  used: Decimal;
  available: Decimal;
  limit: Decimal;
  currentMonth: Day;
  invoices: Invoice[];
};

export type NewCreditCard = {
  name: string;
  institution?: string | null;
  limitAmount: Decimal;
  closingDay: number;
  dueDay: number;
  payAccountId?: string | null;
  parentId?: string | null;
};

export type Category = {
  id: string;
  name: string;
  kind: "income" | "expense";
  parentId: string | null;
  essential: boolean;
  fixed: boolean;
  passive: boolean;
  color: number;
  archivedAt: Timestamp | null;
};

export type NewCategory = {
  name: string;
  kind: "income" | "expense";
  parentId?: string | null;
  essential?: boolean;
  fixed?: boolean;
  passive?: boolean;
  color?: number;
};

export type Transaction = {
  id: string;
  kind: TransactionKind;
  description: string;
  amount: Decimal;
  negative: boolean;
  accountId: string | null;
  toAccountId: string | null;
  cardId: string | null;
  invoiceMonth: Day | null;
  categoryId: string | null;
  payee: string | null;
  method: PaymentMethod | null;
  date: Day;
  dueDate: Day | null;
  status: TransactionStatus;
  settledOn: Day | null;
  notes: string | null;
  tags: string[];
  source: "manual" | "csv" | "ofx" | "xlsx" | "recurrence";
  externalId: string | null;
  importId: string | null;
  purchaseId: string | null;
  installment: number | null;
  installments: number | null;
  recurrenceId: string | null;
  occurrence: Day | null;
  debtId: string | null;
  principal: Decimal | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  categoryName: string;
  color: number;
  accountName: string | null;
  toAccountName: string | null;
  cardName: string | null;
};

export type NewTransaction = {
  kind: TransactionKind;
  description: string;
  amount: Decimal;
  negative?: boolean;
  accountId?: string | null;
  toAccountId?: string | null;
  cardId?: string | null;
  categoryId?: string | null;
  payee?: string | null;
  method?: PaymentMethod | null;
  date: Day;
  dueDate?: Day | null;
  status: TransactionStatus;
  settledOn?: Day | null;
  notes?: string | null;
  tags?: string[];
  installments?: number;
  principal?: Decimal | null;
  debtId?: string | null;
  invoiceMonth?: Day | null;
};

export type TransactionFilter = {
  from?: Day;
  to?: Day;
  accountId?: string;
  cardId?: string;
  categoryId?: string;
  kind?: TransactionKind;
  status?: TransactionStatus;
  source?: string;
  invoiceMonth?: Day;
  q?: string;
};

export type CapacityBreakdown = {
  horizon: Day;
  includeIncome: boolean;
  availableToday: Decimal;
  pendingExpenses: Decimal;
  invoices: Decimal;
  scheduledInvestments: Decimal;
  expectedIncome: Decimal;
  protectedMinimum: Decimal;
  capacity: Decimal;
  deficit: { amount: Decimal; date: Day } | null;
};

export type ProjectionPoint = { date: Day; balance: Decimal };

export type CashEvent = {
  date: Day;
  originalDate: Day;
  accountId: string | null;
  accountName: string | null;
  cents: Decimal;
  label: string;
  kind: "pending" | "invoice" | "recurrence" | "debt";
  flow: "income" | "expense" | "investment" | "transfer";
  confirmed: boolean;
  refId: string;
  overdue: boolean;
};

export type Alert = { id: string; level: "danger" | "warning" | "info"; title: string; detail: string; href: string };

export type CategoryTotal = {
  categoryId: string | null;
  categoryName: string;
  color: number;
  spent: Decimal;
  pending: Decimal;
  total: Decimal;
  previous?: Decimal;
};

export type BudgetItem = {
  budgetId: string;
  categoryId: string | null;
  categoryName: string;
  color: number;
  planned: Decimal;
  carried: Decimal;
  spent: Decimal;
  pending: Decimal;
  remaining: Decimal;
  usedPercent: number | null;
  forecast: Decimal;
  atRisk: boolean;
  previousSameDay: Decimal;
  average3: Decimal;
  essential?: boolean;
  fixed?: boolean;
  rollover?: boolean;
  dailyAllowance?: Decimal | null;
};

export type Overview = {
  today: Day;
  month: Day;
  available: Decimal;
  income: Decimal;
  expense: Decimal;
  result: Decimal;
  previous: { income: Decimal; expense: Decimal };
  capacity: { withIncome: CapacityBreakdown; withoutIncome: CapacityBreakdown };
  spending: { free: Decimal; budgetRemaining: Decimal | null; dailyAllowance: Decimal | null; daysLeft: number };
  projection: { points: ProjectionPoint[]; lowest: ProjectionPoint; shortfall: Day | null; end: Decimal };
  upcoming: CashEvent[];
  categories: CategoryTotal[];
  budgets: BudgetItem[];
  recent: Transaction[];
  alerts: Alert[];
  empty: boolean;
};

export type Cashflow = {
  today: Day;
  horizon: Day;
  includeIncome: boolean;
  projection: {
    start: Decimal;
    points: ProjectionPoint[];
    end: Decimal;
    lowest: ProjectionPoint;
    shortfall: Day | null;
    accountShortfalls: { accountId: string; date: Day; balance: Decimal }[];
  };
  baseline: ProjectionPoint[] | null;
  capacity: CapacityBreakdown;
  events: CashEvent[];
  accounts: { accountId: string; date: Day; balance: Decimal; name: string }[];
};

export type SimulationAdjustment = {
  date: Day;
  amount: Decimal;
  negative: boolean;
  label?: string;
  accountId?: string | null;
  delayIncomeDays?: number;
};

export type AgendaItem = {
  id: string;
  date: Day;
  label: string;
  amount: Decimal;
  direction: "in" | "out";
  kind: "transaction" | "recurrence" | "invoice" | "debt";
  status: "paid" | "pending" | "overdue" | "auto";
  refId: string;
  occurrence?: Day;
  estimated?: boolean;
  accountName?: string | null;
};

export type Agenda = {
  today: Day;
  items: AgendaItem[];
  totals: { in: Decimal; out: Decimal; overdue: Decimal };
  subscriptions: {
    monthly: Decimal;
    yearly: Decimal;
    count: number;
    renewals: { id: string; description: string; next: Day | null; amount: Decimal }[];
  };
};

export type Recurrence = {
  id: string;
  kind: RecurrenceKind;
  description: string;
  amount: Decimal;
  estimated: boolean;
  categoryId: string | null;
  categoryName: string;
  color: number;
  accountId: string | null;
  accountName: string | null;
  cardId: string | null;
  cardName: string | null;
  method: PaymentMethod | null;
  frequency: Frequency;
  startDate: Day;
  endDate: Day | null;
  subscription: boolean;
  autoDebit: boolean;
  remindDays: number | null;
  canceledAt: Timestamp | null;
  next: Day | null;
  monthly: Decimal;
  yearly: Decimal;
  lastAmount: Decimal | null;
  increased: boolean;
};

export type NewRecurrence = {
  kind: RecurrenceKind;
  description: string;
  amount: Decimal;
  estimated?: boolean;
  categoryId?: string | null;
  accountId?: string | null;
  cardId?: string | null;
  method?: PaymentMethod | null;
  frequency: Frequency;
  startDate: Day;
  endDate?: Day | null;
  subscription?: boolean;
  autoDebit?: boolean;
};

export type RecurrenceSuggestion = {
  key: string;
  kind: "income" | "expense";
  description: string;
  amount: Decimal;
  day: number;
  frequency: Frequency;
  /** Primeira ocorrência: depois da última já lançada, para não contar o mês duas vezes. */
  startDate: Day;
  categoryId: string | null;
  accountId: string | null;
  cardId: string | null;
  months: number;
};

export type Budgets = {
  month: Day;
  daysLeft: number | null;
  items: BudgetItem[];
  unbudgeted: CategoryTotal[];
};

export type GoalProgress = {
  saved: Decimal;
  target: Decimal | null;
  remaining: Decimal | null;
  percent: number | null;
  requiredMonthly: Decimal | null;
  estimatedDate: Day | null;
  pace: Decimal;
};

export type Goal = {
  id: string;
  kind: "goal" | "emergency";
  name: string;
  target: Decimal | null;
  targetDate: Day | null;
  months: number | null;
  priority: number;
  monthlyContribution: Decimal | null;
  pausedAt: Timestamp | null;
  completedAt: Timestamp | null;
  progress: GoalProgress;
  coveredMonths: number | null;
  contributions: { id: string; date: Day; amount: Decimal; note: string | null }[];
};

export type Goals = {
  essentialAverage: Decimal;
  essentialMonths: Day[];
  allocated: Decimal;
  unallocated: Decimal;
  items: Goal[];
};

export type NewGoal = {
  kind: "goal" | "emergency";
  name: string;
  target?: Decimal | null;
  targetDate?: Day | null;
  months?: number | null;
  priority?: number;
  monthlyContribution?: Decimal | null;
};

export type Amortization = { months: number; totalPaid: Decimal; totalInterest: Decimal; payable: boolean };

export type Debt = {
  id: string;
  creditor: string;
  kind: DebtKind;
  balance: Decimal;
  balanceDate: Day;
  monthlyRate: string | null;
  cet: string | null;
  installment: Decimal;
  installmentsTotal: number;
  installmentsPaid: number;
  dueDay: number;
  accountId: string | null;
  accountName: string | null;
  closedAt: Timestamp | null;
  remaining: number;
  plan: Amortization;
  overdue: number;
  payments: { id: string; date: Day; amount: Decimal; principal: Decimal | null; status: TransactionStatus }[];
};

export type Debts = { total: Decimal; monthly: Decimal; incomeShare: number | null; items: Debt[] };

export type NewDebt = {
  creditor: string;
  kind: DebtKind;
  balance: Decimal;
  balanceDate: Day;
  monthlyRate?: string | null;
  cet?: string | null;
  installment: Decimal;
  installmentsTotal: number;
  installmentsPaid?: number;
  dueDay: number;
  accountId?: string | null;
};

export type Prepayment = {
  current: Amortization;
  reduceTerm: Amortization;
  reduceInstallment: { installment: Decimal; result: Amortization };
  estimated: boolean;
};

export type Indicator = { key: string; value: Decimal | null; percent: number | null; note: string | null };

export type MonthTotals = {
  month: Day;
  income: Decimal;
  activeIncome: Decimal;
  passiveIncome: Decimal;
  expense: Decimal;
  essential: Decimal;
  fixed: Decimal;
  variable: Decimal;
  investedOut: Decimal;
  redeemed: Decimal;
  debtService: Decimal;
  pendingExpense: Decimal;
};

export type Reports = {
  month: Day;
  complete: boolean;
  totals: MonthTotals;
  previous: MonthTotals;
  averageExpense: Decimal;
  indicators: Indicator[];
  netWorth: { cash: Decimal; cardDebt: Decimal; loans: Decimal; net: Decimal };
  series: { month: Day; income: Decimal; expense: Decimal; result: Decimal; invested: Decimal }[];
  categories: CategoryTotal[];
  increases: CategoryTotal[];
  closing: {
    nextMonth: Day;
    commitments: Decimal;
    commitmentsCount: number;
    unreconciled: number;
    uncategorized: number;
    goals: { name: string; percent: number | null }[];
  };
};

export type FinanceSettings = { protectedMinimum: Decimal; costWindow: number };

export type Rule = { id: string; pattern: string; categoryId: string; categoryName: string; color: number };

export type ImportFormat = "csv" | "ofx" | "xlsx";

export type ImportPreviewRow = {
  /** Aba da planilha (nula no OFX). */
  sheet: string | null;
  date: Day;
  description: string;
  amount: string;
  externalId: string;
  kind: "income" | "expense";
  value: Decimal;
  status: "paid" | "pending";
  notes: string | null;
  duplicate: boolean;
  matches: { id: string; description: string; date: Day }[];
  categoryId: string | null;
  /** De onde veio a categoria sugerida: da planilha, de uma regra ou do histórico. */
  categorySource: "sheet" | "rule" | "history" | null;
  /** Categoria escrita na planilha que ainda não existe ("Pai > Filho"). */
  newCategory: string | null;
};

export type ImportSheet = { name: string; rows: number; income: Decimal; expense: Decimal };

export type ImportPreview = {
  format: ImportFormat;
  errors: string[];
  sheets: ImportSheet[];
  rows: ImportPreviewRow[];
  newCategories: { name: string; kind: "income" | "expense" }[];
};

export type ImportCommit = {
  accountId: string;
  fileName: string;
  format: ImportFormat;
  rows: {
    date: Day;
    description: string;
    amount: string;
    externalId: string;
    categoryId: string | null;
    newCategory?: string | null;
    status: "paid" | "pending";
    notes?: string | null;
    matchId?: string | null;
  }[];
  rules?: { pattern: string; categoryId: string }[];
};

export type ImportResult = { importId: string; created: number; linked: number; skipped: number; categoriesCreated: number; rulesCreated: number };

export type ImportBatch = { id: string; accountId: string | null; fileName: string; format: ImportFormat; rows: number; createdAt: Timestamp };


// ------------------------------------------------------------- conferência

export type IssueSeverity = "blocking" | "warning" | "info";

/** Uma pendência da fila de conferência (`api/src/conference`). */
export type ConferenceIssue = {
  id: string;
  key: string;
  kind: string;
  severity: IssueSeverity;
  title: string;
  detail: string;
  subject: string | null;
  evidence: {
    forecast?: { name: string; date: Day; amount: string; refId: string; kind: string };
    candidates?: { id: string; date: Day; description: string; amount: string }[];
    charges?: { id: string; description: string; amount: Decimal; date: Day }[];
    coveredUntil?: Day;
    [key: string]: unknown;
  };
  proposal: { action: string; effect: Record<string, unknown> } | null;
  status: "open" | "deferred" | "resolved" | "dismissed";
  deferredUntil: Day | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export type CoverageItem = {
  subject: string;
  label: string;
  sources: number;
  coveredUntil: Day | null;
  gaps: { start: Day; end: Day }[];
  complete: boolean;
};

export type ExcludedEvent = {
  key: string;
  label: string;
  date: Day;
  cents: Decimal;
  reason: "scenario" | "missing" | "stale";
  accountName: string | null;
};

/** Margem (`api/src/finance/margin.ts`): menor saldo menos o piso, com o dia crítico. */
export type Margin = {
  ruleVersion: string;
  today: Day;
  horizon: Day;
  floor: Decimal;
  start: Decimal;
  end: Decimal;
  lowest: { date: Day; balance: Decimal };
  margin: Decimal;
  deficit: { amount: Decimal; date: Day } | null;
  excluded: ExcludedEvent[];
};

export type MarginEvent = {
  key: string;
  date: Day;
  originalDate: Day;
  cents: Decimal;
  label: string;
  kind: string;
  accountName: string | null;
  overdue: boolean;
};

export type MarginResult = { base: Margin; scenario: Margin | null; coverage: CoverageItem[]; upcoming: MarginEvent[] };

export type MarginScenario = {
  exclude?: string[];
  include?: string[];
  floor?: string;
  extra?: { date: Day; amount: string; negative: boolean; label?: string; accountId?: string | null }[];
};

export type Closing = {
  id: string;
  period: string;
  version: number;
  status: "preview" | "closed";
  cutoff: Day;
  ruleVersion: string;
  totals: Record<string, Decimal>;
  missing: ({ kind: "coverage"; subject: string; label: string; coveredUntil: Day | null } | { kind: "issue"; key: string; title: string })[];
  changes: { key: string; before: Decimal | null; after: Decimal | null; delta: Decimal }[];
  createdAt: Timestamp;
};

export type ConferenceLink = {
  id: string;
  kind: string;
  leftRef: string;
  rightRef: string;
  origin: "automatic" | "user";
  ruleVersion: string;
  active: boolean;
  /** O que foi ligado a quê, em uma linha; nulo para tipos sem descrição. */
  title: string | null;
  createdAt: Timestamp;
};

export type AuditEvent = {
  id: number;
  actor: "user" | "hynor";
  action: string;
  subject: string | null;
  ruleVersion: string | null;
  createdAt: Timestamp;
};

export type Conferencia = MarginResult & {
  summary: { linked: number; opened: number; resolved: number } | null;
  issues: ConferenceIssue[];
  closings: Closing[];
  links: ConferenceLink[];
};
