"use client";

import { ArrowDownLeft, ArrowUpRight, Plus, Split, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { errorMessage } from "@/components/auth/form";
import { TickerCombobox, useDebounced } from "@/components/widgets/PositionsTable/TickerCombobox";
import {
  AccountPicker,
  DepositFields,
  NEW_ACCOUNT,
  OpenAccountFields,
  useDepositForm,
  useOpenAccountForm,
} from "@/components/widgets/PositionsTable/CashFields";
import { ApplicationFields, RedemptionFields, useApplicationForm, useRedemptionForm } from "@/components/widgets/PositionsTable/FixedIncomeFields";
import { useAddWalletEntry, useAssetCatalog, useFundLookup, usePriceOn, useTreasuryTax } from "@/hooks/queries";
import { ASSET_CLASS_LABEL } from "@/lib/asset-classes";
import { cn } from "@/lib/cn";
import { centsToDecimal, divideToQuantity, formatCurrency, formatQuantity, multiplyToCents, parseAmount } from "@/lib/format";
import type { AssetClass, EntryType, NewWalletEntry, PriceOnDate } from "@/types/domain";

const FIELD =
  "text-14 border-border bg-surface-sunken focus-visible:border-focus h-11 w-full rounded-full border px-4 outline-none transition-colors";
const LABEL = "text-13 text-text-muted mb-2 block";

/** Hoje em `AAAA-MM-DD`, no fuso do usuário — nunca a data UTC. */
function today(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * Mesma normalização da API: maiúsculas, `PETR4F` (fracionário) é `PETR4`, e
 * um CNPJ digitado de qualquer jeito vira `00.000.000/0000-00`.
 */
function normalizeSymbol(raw: string): string {
  const symbol = raw.trim().toUpperCase().replace(/\s+/g, " ");
  if (/^\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}$/.test(symbol)) {
    const d = symbol.replace(/\D/g, "");
    return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
  }
  return /^[A-Z]{4}\d{1,2}F$/.test(symbol) ? symbol.slice(0, -1) : symbol;
}

/** Comparação exata de decimais em texto, sem passar por float. */
function exceeds(quantity: string, held: string): boolean {
  const scale = (value: string) => {
    const [whole = "0", fraction = ""] = value.split(".");
    return BigInt(whole + fraction.padEnd(8, "0").slice(0, 8));
  };
  return scale(quantity) > scale(held);
}

/** `"2026-11-27"` → `"27/11/2026"`. */
function brDate(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;
}

/** Decimal da API (`"13.63"`) no formato do campo (`"13,63"`). */
function toField(decimal: string): string {
  return decimal.replace(".", ",");
}

/** O que dizer sob o preço, conforme a cotação respondeu. */
function priceNote(quote: PriceOnDate | undefined, requested: string, filled: boolean): string | null {
  if (!quote) return null;
  if (quote.available) {
    const day =
      quote.source === "cvm"
        ? `Cota de ${brDate(quote.date)}, informada à CVM`
        : quote.source === "tesouro"
          ? `Preço do título em ${brDate(quote.date)}, pelo Tesouro`
          : quote.date === requested
          ? `Fechamento de ${brDate(quote.date)}`
          : `Último pregão até a data: ${brDate(quote.date)}`;
    const usd = quote.usd ? ` (US$ ${toField(quote.usd.price)} × PTAX ${toField(quote.usd.rate)})` : "";
    return filled ? `${day}${usd}. Ajuste para o preço que você pagou.` : `${day}${usd}: R$ ${toField(quote.price)}.`;
  }
  switch (quote.reason) {
    case "no-source":
      return "Sem cotação gratuita para esta classe. Informe o preço.";
    case "not-found":
      return "Cotação não encontrada para este ativo. Informe o preço.";
    case "too-old":
      return "Sem cota gratuita tão antiga (cripto: só o último ano; fundos: desde 2021). Informe o preço.";
    case "error":
      return "Não foi possível buscar a cotação agora. Informe o preço.";
    default:
      return null;
  }
}

/**
 * Tipos de ativo na ordem em que um investidor brasileiro pensa neles, com
 * rótulo curto para caber em chip. A escolha vem antes do ativo: filtra as
 * sugestões e define a classe de um ativo novo.
 */
const ASSET_TYPES: { value: AssetClass; label: string; placeholder: string }[] = [
  { value: "stocks", label: "Ação", placeholder: "Ticker ou nome: ITSA4, Itaúsa…" },
  { value: "reit", label: "FII", placeholder: "Ticker ou nome: MXRF11, Maxi Renda…" },
  { value: "etf", label: "ETF", placeholder: "Ticker ou nome: BOVA11, IVVB11…" },
  { value: "bdr", label: "BDR", placeholder: "Ticker: AAPL34, MSFT34…" },
  { value: "stocks-us", label: "Stocks", placeholder: "Ticker ou nome: AAPL, Apple…" },
  { value: "reits-us", label: "REITs", placeholder: "Ticker ou nome: O, Realty Income…" },
  { value: "crypto", label: "Cripto", placeholder: "Sigla ou nome: BTC, Ethereum…" },
  { value: "treasury", label: "Tesouro", placeholder: "Título: Selic 2029, IPCA+ 2035…" },
  { value: "fixed", label: "Renda fixa", placeholder: "Aplicação na carteira: CDB, LCI…" },
  { value: "funds", label: "Fundos", placeholder: "CNPJ do fundo: 00.000.000/0000-00" },
  { value: "pension", label: "Previdência", placeholder: "CNPJ do fundo do plano (PGBL/VGBL)" },
  { value: "cash", label: "Caixa", placeholder: "" },
  { value: "other", label: "Outros", placeholder: "Código ou nome do ativo…" },
];

/** Classes sem cotação em fonte gratuita: o ativo é texto livre, sem busca. */
const UNQUOTED: ReadonlySet<AssetClass> = new Set(["fixed", "other"]);

/**
 * Fundos e previdência: o ativo é o CNPJ, a cota vem do informe diário da
 * CVM, e lança-se por valor — ninguém sabe de cabeça quantas cotas comprou.
 */
const FUNDS: ReadonlySet<AssetClass> = new Set(["funds", "pension"]);

const TYPES = [
  { value: "buy", label: "Compra", icon: ArrowDownLeft, tone: "text-up bg-up/10" },
  { value: "sell", label: "Venda", icon: ArrowUpRight, tone: "text-down bg-down/10" },
  { value: "split", label: "Desdobramento", icon: Split, tone: "text-text bg-surface" },
] as const;

export type EntryPreset = {
  assetClass: AssetClass;
  symbol: string;
  /** Tipo inicial; sem ele, compra. */
  type?: EntryType;
};

/**
 * Formulario de lancamento.
 *
 * Registra o que ja aconteceu na corretora — nao envia ordem, nao executa
 * nada. O resultado nao e aplicado a mao na carteira: o lancamento vai para a
 * API e a carteira e invalidada, porque quantidade e preco medio saem do
 * conjunto de todos os lancamentos, e refazer essa conta aqui manteria duas
 * verdades. Pelo mesmo motivo, quem decide se uma venda cabe na posicao e a
 * API; o aviso daqui so poupa uma ida e volta.
 *
 * O ativo e texto livre: qualquer ticker entra. A busca sugere ativos reais
 * com nome e classe; escolher um preenche os dois. O preco vem sugerido pelo
 * fechamento da data — so enquanto o campo nao foi tocado: quem digitou um
 * preco sabe quanto pagou, e a cotacao nao pode passar por cima disso.
 *
 * `<dialog>` nativo, como o modal do heatmap: foco preso, Esc para fechar e
 * `inert` no resto da pagina sem uma linha de codigo.
 *
 * **Quem monta este componente passa `key`**, derivada do preset. Reaplicar o
 * preset por efeito exigiria `setState` dentro de `useEffect`, que dispara
 * renders em cascata; remontar da chave devolve o formulario zerado e ja
 * configurado, sem efeito nenhum.
 */
export function AddEntryModal({
  open,
  onClose,
  preset,
}: {
  open: boolean;
  onClose: () => void;
  preset?: EntryPreset;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const catalog = useAssetCatalog();
  const mutation = useAddWalletEntry();

  const [type, setType] = useState<EntryType>(preset?.type ?? "buy");
  const [symbolText, setSymbolText] = useState(preset?.symbol ?? "");
  const [newClass, setNewClass] = useState<AssetClass>(preset?.assetClass ?? "stocks");
  const [name, setName] = useState("");
  const [date, setDate] = useState(today);
  const [quantity, setQuantity] = useState("");
  const [price, setPrice] = useState("");
  /** Enquanto `false`, o campo mostra o fechamento sugerido em vez de `price`. */
  const [priceTouched, setPriceTouched] = useState(false);
  const [fees, setFees] = useState("");
  /** Fundos: o valor aplicado ou resgatado; as cotas saem dele. */
  const [amount, setAmount] = useState("");
  /** Fundos, na venda: resgatar todas as cotas, sem depender de arredondamento. */
  const [sellAll, setSellAll] = useState(false);
  const [ratioFrom, setRatioFrom] = useState("1");
  const [ratioTo, setRatioTo] = useState("2");
  /** Caixa: a conta escolhida (id do ativo) ou `NEW_ACCOUNT`; `null` = a sugerida. */
  const [cashPick, setCashPick] = useState<string | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const symbol = normalizeSymbol(symbolText);
  const known = (catalog.data ?? []).find((asset) => asset.symbol === symbol);
  const typeInfo = ASSET_TYPES.find((option) => option.value === newClass) ?? ASSET_TYPES[0]!;
  const isNew = symbol !== "" && !known && catalog.isSuccess;
  const assetClass = known?.assetClass ?? newClass;

  /*
    A cotação é pedida para o ticker já assentado — não a cada letra — e para
    a classe que ele terá: a do ativo na carteira ou a escolhida.
  */
  const settledSymbol = useDebounced(symbol, 400);
  const quote = usePriceOn(settledSymbol, assetClass, date, type !== "split" && settledSymbol === symbol);
  const quoted = quote.data?.available ? quote.data.price : null;
  const suggested = quoted ?? (known && /[1-9]/.test(known.lastPrice) ? known.lastPrice : null);
  const shownPrice = priceTouched ? price : suggested ? toField(suggested) : "";
  const note = type === "split" || !symbol ? null : quote.isFetching ? "Buscando o fechamento…" : priceNote(quote.data, date, !priceTouched);

  const fundMode = FUNDS.has(assetClass) && type !== "split";
  const fundLookup = useFundLookup(settledSymbol, FUNDS.has(assetClass) && settledSymbol === symbol);
  const fundName = fundLookup.data?.fund?.name ?? null;

  const priceValue = parseAmount(shownPrice);
  const amountValue = parseAmount(amount);
  const quantityValue = fundMode
    ? type === "sell" && sellAll && known
      ? known.quantity
      : amountValue && priceValue && /[1-9]/.test(priceValue)
        ? divideToQuantity(amountValue, priceValue)
        : null
    : parseAmount(quantity);
  const feesValue = parseAmount(fees) ?? "0";
  // Tesouro: a venda retém IR regressivo, compra a compra. A API calcula; o campo de custos recebe se a pessoa quiser.
  const treasurySale = type === "sell" && known?.assetClass === "treasury";
  const from = Number(ratioFrom);
  const to = Number(ratioTo);

  /*
    Renda fixa bancária não se negocia por quantidade e preço: aplica-se um
    valor com uma taxa, e resgata-se um valor pela curva. Os dois modos trocam
    os campos e o envio; o resto do formulário (tipo, data) é o mesmo.
  */
  const applying = type === "buy" && newClass === "fixed";

  /*
    Caixa e reserva: escolhe-se a conta, não um ticker. Na compra, deposita-se
    numa conta existente ou abre-se outra; na venda, saca-se pela curva, com
    os mesmos campos do resgate da renda fixa.
  */
  const cashMode = newClass === "cash" && type !== "split";
  const cashAccounts = (catalog.data ?? []).filter((asset) => asset.assetClass === "cash");
  const presetAccount = cashAccounts.find((asset) => asset.symbol === preset?.symbol);
  const cashAccount =
    cashPick ?? presetAccount?.id ?? (type === "sell" || cashAccounts.length > 0 ? (cashAccounts[0]?.id ?? "") : NEW_ACCOUNT);
  const pickedAccount = cashAccounts.find((asset) => asset.id === cashAccount);
  const opening = cashMode && type === "buy" && cashAccount === NEW_ACCOUNT;
  const depositing = cashMode && type === "buy" && Boolean(pickedAccount);
  const withdrawing = cashMode && type === "sell" && Boolean(pickedAccount);

  const redeeming = withdrawing || (!cashMode && type === "sell" && Boolean(known?.fixedIncome));
  const application = useApplicationForm(date);
  const redemption = useRedemptionForm(withdrawing ? pickedAccount!.id : redeeming ? known!.id : null, date);
  const openAccount = useOpenAccountForm(date);
  const depositForm = useDepositForm(depositing ? pickedAccount!.id : null, date);

  const tooMuch = type === "sell" && known && quantityValue ? exceeds(quantityValue, known.quantity) : false;
  const treasuryTax = useTreasuryTax(
    { symbol, date, quantity: quantityValue, price: priceValue },
    treasurySale && !tooMuch && settledSymbol === symbol,
  );

  /**
   * Total em centavos, exato. Custos entram no que se paga na compra e saem
   * do que se recebe na venda — em ambos os casos, contra o investidor.
   */
  const feesCents = multiplyToCents(feesValue, "1");
  const totalCents =
    quantityValue && priceValue
      ? multiplyToCents(quantityValue, priceValue) + (type === "buy" ? feesCents : -feesCents)
      : 0n;

  const validRatio = Number.isInteger(from) && Number.isInteger(to) && from > 0 && to > 0 && from !== to;
  const valid =
    symbol !== "" &&
    (type === "split"
      ? Boolean(known) && validRatio
      : Boolean(quantityValue && /[1-9]/.test(quantityValue) && priceValue && /[1-9]/.test(priceValue)));

  const canSubmit = applying
    ? application.valid
    : redeeming
      ? redemption.valid
      : opening
        ? openAccount.valid
        : depositing
          ? depositForm.valid
          : cashMode
            ? false
            : valid;
  const pending =
    mutation.isPending ||
    application.mutation.isPending ||
    redemption.mutation.isPending ||
    openAccount.mutation.isPending ||
    depositForm.mutation.isPending;
  const failure = applying
    ? application.mutation.error
    : redeeming
      ? redemption.mutation.error
      : opening
        ? openAccount.mutation.error
        : depositing
          ? depositForm.mutation.error
          : mutation.error;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (applying) return application.submit(onClose);
    if (redeeming) return redemption.submit(onClose);
    if (opening) return openAccount.submit(onClose);
    if (depositing) return depositForm.submit(onClose);
    if (cashMode) return;
    if (!valid) return;

    const typedName = name.trim() || (fundMode && fundName ? fundName : "");
    const base = { symbol, assetClass, date, name: isNew && typedName ? typedName : undefined };
    const entry: NewWalletEntry =
      type === "split"
        ? { ...base, type, ratio: { from, to } }
        : { ...base, type, quantity: quantityValue!, price: priceValue!, fees: feesValue };

    mutation.mutate(entry, {
      onSuccess: () => {
        setQuantity("");
        setAmount("");
        setSellAll(false);
        setPrice("");
        setPriceTouched(false);
        setFees("");
        onClose();
      },
    });
  }

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby={titleId}
      // `m-auto`: o reset do Tailwind zera a margem que centraliza o dialog.
      className="bg-surface border-border text-text rounded-card m-auto w-[min(620px,92vw)] border p-0 backdrop:bg-black/70 backdrop:backdrop-blur-sm"
    >
      <div className="border-border flex items-center justify-between gap-4 border-b px-6 py-4">
        <h2 id={titleId} className="text-16 font-medium">
          Adicionar lançamento
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="text-text-muted hover:text-text grid size-9 shrink-0 place-items-center rounded-full transition-colors"
        >
          <X size={18} strokeWidth={2} aria-hidden />
        </button>
      </div>

      <form onSubmit={submit} className="px-6 py-5">
        {/*
          Botões com `aria-pressed`, não um `<SegmentedControl>`: aqui a
          escolha muda o sentido do lançamento, e merece o peso de alvos
          grandes com a cor da direção.
        */}
        <div
          role="group"
          aria-label="Tipo de lançamento"
          className="border-border bg-surface-sunken grid grid-cols-3 gap-1 rounded-full border p-1"
        >
          {TYPES.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={type === option.value}
              onClick={() => {
                setType(option.value);
                mutation.reset();
              }}
              className={cn(
                "text-14 flex h-10 items-center justify-center gap-2 rounded-full font-medium transition-colors",
                type === option.value ? option.tone : "text-text-muted hover:text-text",
              )}
            >
              <option.icon size={16} strokeWidth={2} aria-hidden />
              <span className="max-sm:sr-only">{option.label}</span>
            </button>
          ))}
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <fieldset className="sm:col-span-2">
            <legend className={LABEL}>Tipo de ativo</legend>
            <div className="flex flex-wrap gap-2">
              {ASSET_TYPES.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={newClass === option.value}
                  title={ASSET_CLASS_LABEL[option.value]}
                  onClick={() => {
                    setNewClass(option.value);
                    mutation.reset();
                    // O ativo digitado era de outro tipo: recomeça do zero.
                    if (known && known.assetClass !== option.value) setSymbolText("");
                  }}
                  className={cn(
                    "text-13 h-9 rounded-full border px-3.5 font-medium transition-colors",
                    newClass === option.value
                      ? "border-text bg-text text-bg"
                      : "border-border bg-surface-sunken text-text-muted hover:text-text hover:border-focus",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </fieldset>

          {cashMode && (
            <AccountPicker
              accounts={cashAccounts}
              value={cashAccount}
              onChange={setCashPick}
              allowNew={type === "buy"}
              labelClass={LABEL}
            />
          )}

          <div hidden={applying || cashMode}>
            <label className={LABEL} htmlFor={`${titleId}-symbol`}>
              {FUNDS.has(newClass)
                ? `CNPJ do fundo · ${ASSET_CLASS_LABEL[newClass]}`
                : UNQUOTED.has(newClass)
                  ? "Ativo"
                  : `Ativo · ${ASSET_CLASS_LABEL[newClass]}`}
            </label>
            <TickerCombobox
              id={`${titleId}-symbol`}
              value={symbolText}
              assetClass={newClass}
              search={!UNQUOTED.has(newClass) && !FUNDS.has(newClass)}
              placeholder={typeInfo.placeholder}
              wallet={catalog.data ?? []}
              describedBy={`${titleId}-symbol-hint`}
              onChange={(text) => {
                setSymbolText(text);
                mutation.reset();
              }}
              onPick={(choice) => {
                setSymbolText(choice.symbol);
                mutation.reset();
                // Ativo novo: o nome vem da busca. Os da carteira já têm o seu.
                if (!choice.owned) setName(choice.name);
                setNewClass(choice.assetClass);
              }}
            />
            <p id={`${titleId}-symbol-hint`} className="text-12 text-text-muted mt-2 min-h-4">
              {known ? (
                <span className="tabular-nums">
                  {known.name} · {ASSET_CLASS_LABEL[known.assetClass]} · na carteira:{" "}
                  <span data-sensitive>{formatQuantity(known.quantity)}</span>
                </span>
              ) : isNew && FUNDS.has(newClass) && type === "buy" ? (
                fundLookup.isFetching ? (
                  "Buscando no cadastro da CVM…"
                ) : fundLookup.data?.fund ? (
                  `${fundLookup.data.fund.name}${fundLookup.data.fund.status === "Cancelado" ? " · cancelado na CVM" : ""}`
                ) : fundLookup.data && !fundLookup.data.available ? (
                  "A CVM não respondeu agora; o nome fica como você escrever."
                ) : fundLookup.data ? (
                  <span className="text-down">CNPJ não encontrado no cadastro da CVM. Confira os dígitos.</span>
                ) : (
                  "O CNPJ está no extrato do fundo ou do plano de previdência."
                )
              ) : isNew ? (
                type === "buy" ? (
                  `Ativo novo, lançado como ${ASSET_CLASS_LABEL[newClass]}.`
                ) : (
                  <span className="text-down">Ativo fora da carteira. Registre a compra primeiro.</span>
                )
              ) : null}
            </p>
          </div>

          {/* Na aplicação, a data desce para o lado do emissor, abaixo do produto. */}
          <div className={cn(applying && "sm:order-1")}>
            <label className={LABEL} htmlFor={`${titleId}-date`}>
              {type === "split"
                ? "Data do desdobramento"
                : applying
                  ? "Data da aplicação"
                  : opening
                    ? "Data de abertura"
                    : depositing
                      ? "Data do depósito"
                      : withdrawing
                        ? "Data do saque"
                        : redeeming
                          ? "Data do resgate"
                          : "Data da transação"}
            </label>
            <input
              id={`${titleId}-date`}
              type="date"
              value={date}
              max={today()}
              onChange={(event) => setDate(event.target.value)}
              className={cn(FIELD, "tabular-nums")}
            />
          </div>

          {isNew && type === "buy" && !applying && !cashMode && (
            <>
              <div className="sm:col-span-2">
                <label className={cn(LABEL, "flex items-baseline justify-between gap-2")} htmlFor={`${titleId}-name`}>
                  Nome
                  <span className="text-12 text-text-faint">(opcional)</span>
                </label>
                <input
                  id={`${titleId}-name`}
                  value={name}
                  maxLength={120}
                  placeholder={fundMode ? (fundName ?? "Nome do fundo") : symbol || "Petrobras PN"}
                  onChange={(event) => setName(event.target.value)}
                  className={FIELD}
                />
              </div>
            </>
          )}

          {applying ? (
            <ApplicationFields form={application} idPrefix={titleId} labelClass={LABEL} fieldClass={FIELD} />
          ) : opening ? (
            <OpenAccountFields form={openAccount} idPrefix={titleId} labelClass={LABEL} fieldClass={FIELD} />
          ) : depositing ? (
            <DepositFields form={depositForm} account={pickedAccount} idPrefix={titleId} labelClass={LABEL} />
          ) : withdrawing || (!cashMode && redeeming) ? (
            <RedemptionFields form={redemption} idPrefix={titleId} labelClass={LABEL} />
          ) : cashMode ? null : type === "split" ? (
            <fieldset className="sm:col-span-2">
              <legend className={LABEL}>Proporção</legend>
              <div className="flex items-center gap-3">
                <input
                  aria-label="Ações antes"
                  inputMode="numeric"
                  value={ratioFrom}
                  onChange={(event) => setRatioFrom(event.target.value.replace(/\D/g, ""))}
                  className={cn(FIELD, "w-24 text-center tabular-nums")}
                />
                <span className="text-14 text-text-muted">para</span>
                <input
                  aria-label="Ações depois"
                  inputMode="numeric"
                  value={ratioTo}
                  onChange={(event) => setRatioTo(event.target.value.replace(/\D/g, ""))}
                  className={cn(FIELD, "w-24 text-center tabular-nums")}
                />
              </div>
              <p className="text-12 text-text-muted mt-2">
                {validRatio
                  ? to > from
                    ? `Desdobramento: cada ${from} vira ${to}. A quantidade sobe e o preço médio cai na mesma proporção; o custo não muda.`
                    : `Grupamento: cada ${from} vira ${to}. A quantidade cai e o preço médio sobe; o custo não muda.`
                  : "Informe dois números inteiros diferentes, como 1 para 2."}
              </p>
            </fieldset>
          ) : (
            <>
              {fundMode ? (
                <div>
                  {type === "sell" && sellAll && known ? (
                    <>
                      <p className={LABEL}>Valor resgatado</p>
                      <p className="text-14 border-border bg-surface-sunken flex h-11 items-center rounded-full border px-4 tabular-nums">
                        Todas as cotas ({formatQuantity(known.quantity)})
                      </p>
                    </>
                  ) : (
                    <MoneyField
                      id={`${titleId}-amount`}
                      label={type === "buy" ? "Valor aplicado" : "Valor resgatado (bruto)"}
                      value={amount}
                      onChange={(text) => {
                        setAmount(text);
                        mutation.reset();
                      }}
                      placeholder="0,00"
                      note={
                        quantityValue ? (
                          <span className={cn(tooMuch && "text-down")}>
                            {tooMuch ? "Mais cotas do que a posição: " : "≈ "}
                            <span data-sensitive>{formatQuantity(quantityValue)}</span> cotas
                          </span>
                        ) : undefined
                      }
                    />
                  )}
                  {type === "sell" && known && (
                    <button
                      type="button"
                      aria-pressed={sellAll}
                      onClick={() => setSellAll((value) => !value)}
                      className="text-12 text-text mt-2 underline underline-offset-2"
                    >
                      {sellAll ? "Informar um valor" : "Resgatar tudo"}
                    </button>
                  )}
                </div>
              ) : (
              <div>
                <label className={LABEL} htmlFor={`${titleId}-quantity`}>
                  Quantidade
                </label>
                <input
                  id={`${titleId}-quantity`}
                  inputMode="decimal"
                  value={quantity}
                  placeholder="100"
                  onChange={(event) => setQuantity(event.target.value)}
                  aria-invalid={tooMuch || undefined}
                  aria-describedby={tooMuch ? `${titleId}-quantity-hint` : undefined}
                  className={cn(FIELD, "tabular-nums", tooMuch && "border-down")}
                />
                {tooMuch && known && (
                  <p id={`${titleId}-quantity-hint`} className="text-12 text-down mt-2 tabular-nums">
                    Maior que a posição atual ({formatQuantity(known.quantity)}).
                  </p>
                )}
              </div>
              )}

              <MoneyField
                id={`${titleId}-price`}
                label={fundMode ? "Valor da cota" : "Preço"}
                value={shownPrice}
                onChange={(text) => {
                  setPrice(text);
                  setPriceTouched(true);
                }}
                placeholder="0,00"
                note={
                  note && (
                    <>
                      {note}
                      {priceTouched && quoted && (
                        <>
                          {" "}
                          <button
                            type="button"
                            onClick={() => setPriceTouched(false)}
                            className="text-text underline underline-offset-2"
                          >
                            Usar este preço
                          </button>
                        </>
                      )}
                    </>
                  )
                }
              />

              <MoneyField
                id={`${titleId}-fees`}
                label={(fundMode || treasurySale) && type === "sell" ? "IR retido e custos" : "Outros custos"}
                hint="(opcional)"
                value={fees}
                onChange={setFees}
                placeholder="0,00"
                note={
                  treasurySale && treasuryTax.data ? (
                    <>
                      IR estimado: <span data-sensitive>{formatCurrency(treasuryTax.data.incomeTax)}</span>
                      {" · "}
                      <button
                        type="button"
                        onClick={() => setFees(toField(treasuryTax.data.incomeTax))}
                        className="text-text underline underline-offset-2"
                      >
                        usar
                      </button>
                    </>
                  ) : undefined
                }
              />
            </>
          )}
        </div>

        {type !== "split" && !applying && !redeeming && !cashMode && (
          <p className="border-border bg-surface-sunken rounded-card mt-6 flex items-center justify-between gap-4 border px-4 py-3">
            <span className="text-14 font-medium">{type === "buy" ? "Valor pago" : "Valor recebido"}</span>
            <span data-sensitive className="text-16 font-semibold tabular-nums">
              {formatCurrency(centsToDecimal(totalCents))}
            </span>
          </p>
        )}

        {failure && (
          <p role="alert" className="text-13 text-down mt-4">
            {errorMessage(failure)}
          </p>
        )}

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="text-14 text-text-muted hover:text-text h-11 rounded-full px-5 font-medium transition-colors"
          >
            Cancelar
          </button>

          {/*
            Branco cheio: é a ação mais forte da tela, o mesmo peso que o CTA
            do card de proteção tem no mockup.
          */}
          <button
            type="submit"
            disabled={!canSubmit || pending}
            className="text-14 bg-text text-bg flex h-11 items-center gap-2 rounded-full px-5 font-medium press hover:opacity-90 disabled:opacity-40"
          >
            <Plus size={16} strokeWidth={2.5} aria-hidden />
            {pending
              ? "Registrando…"
              : applying
                ? "Registrar aplicação"
                : opening
                  ? "Abrir conta"
                  : depositing
                    ? "Registrar depósito"
                    : withdrawing
                      ? "Registrar saque"
                      : redeeming
                        ? "Registrar resgate"
                        : "Adicionar lançamento"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function MoneyField({
  id,
  label,
  hint,
  value,
  onChange,
  placeholder,
  note,
}: {
  id: string;
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** Linha sob o campo, ligada a ele por `aria-describedby`. */
  note?: React.ReactNode;
}) {
  return (
    <div>
      <label className={cn(LABEL, "flex items-baseline justify-between gap-2")} htmlFor={id}>
        {label}
        {hint && <span className="text-12 text-text-faint">{hint}</span>}
      </label>
      <div className="border-border bg-surface-sunken focus-within:border-focus flex h-11 items-center overflow-hidden rounded-full border transition-colors">
        <span className="text-13 text-text-muted border-border bg-surface grid h-full place-items-center border-r px-3.5">
          R$
        </span>
        <input
          id={id}
          inputMode="decimal"
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
          aria-describedby={note ? `${id}-note` : undefined}
          className="text-14 h-full w-full bg-transparent px-4 tabular-nums outline-none"
        />
      </div>
      {note && (
        <p id={`${id}-note`} aria-live="polite" className="text-12 text-text-muted mt-2 tabular-nums">
          {note}
        </p>
      )}
    </div>
  );
}
