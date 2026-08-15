"use client";

import { ArrowDownLeft, ArrowUpRight, Plus, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { useAddWalletEntry, useAssetCatalog } from "@/hooks/queries";
import { ASSET_CLASS_LABEL } from "@/lib/asset-classes";
import { cn } from "@/lib/cn";
import { formatCurrency, parseAmount, toCents } from "@/lib/format";
import type { AssetClass, EntryType } from "@/types/domain";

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

export type EntryPreset = {
  assetClass: AssetClass;
  symbol: string;
};

/**
 * Formulario de lancamento.
 *
 * Registra o que ja aconteceu na corretora — nao envia ordem, nao executa
 * nada. O resultado nao e aplicado a mao na carteira: o lancamento vai para a
 * origem e a carteira e invalidada, porque quantidade e preco medio saem do
 * conjunto de todos os lancamentos, e refazer essa conta aqui manteria duas
 * verdades.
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

  const [type, setType] = useState<EntryType>("buy");
  const [assetClass, setAssetClass] = useState<AssetClass>(preset?.assetClass ?? "stocks");
  const [symbol, setSymbol] = useState(preset?.symbol ?? "");
  const [date, setDate] = useState(today);
  const [quantity, setQuantity] = useState("1");
  const [price, setPrice] = useState("");
  const [fees, setFees] = useState("");

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const assets = (catalog.data ?? []).filter((asset) => asset.assetClass === assetClass);
  const classes = [...new Set((catalog.data ?? []).map((asset) => asset.assetClass))];

  const quantityValue = parseAmount(quantity);
  const priceValue = parseAmount(price);
  const feesValue = parseAmount(fees) ?? "0";

  /**
   * Total em centavos inteiros. Custos entram no que se paga na compra e saem
   * do que se recebe na venda — em ambos os casos, contra o investidor.
   */
  const totalCents =
    quantityValue && priceValue
      ? Math.round(Number(quantityValue) * toCents(priceValue)) +
        (type === "buy" ? toCents(feesValue) : -toCents(feesValue))
      : 0;

  const valid = Boolean(symbol && quantityValue && Number(quantityValue) > 0 && priceValue);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!valid || !quantityValue || !priceValue) return;

    mutation.mutate(
      { type, symbol, assetClass, date, quantity: quantityValue, price: priceValue, fees: feesValue },
      { onSuccess: onClose },
    );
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
          Dois botões com `aria-pressed`, não um `<SegmentedControl>`: aqui a
          escolha muda o sentido do lançamento, e merece o peso de dois alvos
          grandes com a cor da direção.
        */}
        <div
          role="group"
          aria-label="Tipo de lançamento"
          className="border-border bg-surface-sunken grid grid-cols-2 gap-1 rounded-full border p-1"
        >
          {(
            [
              { value: "buy", label: "Compra", icon: ArrowDownLeft, tone: "text-up bg-up/10" },
              { value: "sell", label: "Venda", icon: ArrowUpRight, tone: "text-down bg-down/10" },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={type === option.value}
              onClick={() => setType(option.value)}
              className={cn(
                "text-14 flex h-10 items-center justify-center gap-2 rounded-full font-medium transition-colors",
                type === option.value ? option.tone : "text-text-muted hover:text-text",
              )}
            >
              <option.icon size={16} strokeWidth={2} aria-hidden />
              {option.label}
            </button>
          ))}
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <div>
            <label className={LABEL} htmlFor={`${titleId}-class`}>
              Tipo de ativo
            </label>
            <select
              id={`${titleId}-class`}
              value={assetClass}
              onChange={(event) => {
                setAssetClass(event.target.value as AssetClass);
                // Trocar a classe invalida o ativo escolhido antes dela.
                setSymbol("");
              }}
              className={FIELD}
            >
              {classes.map((option) => (
                <option key={option} value={option}>
                  {ASSET_CLASS_LABEL[option]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={LABEL} htmlFor={`${titleId}-symbol`}>
              Ativo
            </label>
            <select
              id={`${titleId}-symbol`}
              value={symbol}
              onChange={(event) => {
                setSymbol(event.target.value);
                /*
                  Sugere a cotação como preço, mas só enquanto o campo estiver
                  vazio: quem já digitou um preço registrou uma compra antiga, e
                  sobrescrever isso apagaria o dado certo.
                */
                const chosen = assets.find((asset) => asset.symbol === event.target.value);
                if (chosen && price === "") setPrice(chosen.lastPrice.replace(".", ","));
              }}
              className={FIELD}
            >
              <option value="" disabled>
                {catalog.isPending ? "Carregando…" : "Selecionar"}
              </option>
              {assets.map((asset) => (
                <option key={asset.symbol} value={asset.symbol}>
                  {asset.symbol} — {asset.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={LABEL} htmlFor={`${titleId}-date`}>
              Data da transação
            </label>
            <input
              id={`${titleId}-date`}
              type="date"
              value={date}
              max={today()}
              onChange={(event) => setDate(event.target.value)}
              className={FIELD}
            />
          </div>

          <div>
            <label className={LABEL} htmlFor={`${titleId}-quantity`}>
              Quantidade
            </label>
            <input
              id={`${titleId}-quantity`}
              inputMode="decimal"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              className={FIELD}
            />
          </div>

          <MoneyField
            id={`${titleId}-price`}
            label="Preço"
            value={price}
            onChange={setPrice}
            placeholder="0,00"
          />

          <MoneyField
            id={`${titleId}-fees`}
            label="Outros custos"
            hint="(opcional)"
            value={fees}
            onChange={setFees}
            placeholder="0,00"
          />
        </div>

        <p className="border-border bg-surface-sunken rounded-card mt-6 flex items-center justify-between gap-4 border px-4 py-3">
          <span className="text-14 font-medium">Valor total</span>
          <span data-sensitive className="text-16 font-semibold">
            {formatCurrency(totalCents / 100)}
          </span>
        </p>

        {mutation.isError && (
          <p role="alert" className="text-13 text-down mt-4">
            Não foi possível registrar o lançamento. Tente novamente.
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
            disabled={!valid || mutation.isPending}
            className="text-14 bg-text text-bg flex h-11 items-center gap-2 rounded-full px-5 font-medium transition-opacity disabled:opacity-40"
          >
            <Plus size={16} strokeWidth={2.5} aria-hidden />
            {mutation.isPending ? "Registrando…" : "Adicionar lançamento"}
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
}: {
  id: string;
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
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
          className="text-14 h-full w-full bg-transparent px-4 outline-none"
        />
      </div>
    </div>
  );
}
