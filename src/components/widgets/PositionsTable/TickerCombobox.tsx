"use client";

import { Search } from "lucide-react";
import { useEffect, useState } from "react";

import { useTickerSearch } from "@/hooks/queries";
import { ASSET_CLASS_LABEL } from "@/lib/asset-classes";
import { cn } from "@/lib/cn";
import type { AssetClass, AssetOption, TickerSuggestion } from "@/types/domain";

/** O valor só "assenta" depois de uma pausa na digitação — uma busca por pausa, não por tecla. */
export function useDebounced<T>(value: T, delay: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}

/** Maiúsculas sem acento: "itau" acha "Itaú". */
const fold = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();

export type TickerChoice = { symbol: string; name: string; assetClass: AssetClass; owned: boolean };

type Option = TickerChoice & { market?: TickerSuggestion["market"] };

/**
 * Campo de ativo com sugestões.
 *
 * Primeiro o que já está na carteira, depois o que a busca acha nas fontes
 * gratuitas (B3, EUA, cripto) — com nome, classe e mercado, para escolher
 * `ITSA4` e não `ITSA3` por engano. Texto livre continua valendo: um ticker
 * que a busca não conhece entra do mesmo jeito.
 *
 * Padrão ARIA de combobox com lista: o foco fica no campo, as setas movem a
 * opção ativa (`aria-activedescendant`), Enter escolhe, Esc fecha.
 */
export function TickerCombobox({
  id,
  value,
  onChange,
  onPick,
  wallet: allWallet,
  describedBy,
  assetClass,
  search: searchEnabled = true,
  placeholder = "Ticker ou nome: ITSA4, Itaúsa, BTC…",
}: {
  id: string;
  value: string;
  onChange: (text: string) => void;
  onPick: (choice: TickerChoice) => void;
  wallet: AssetOption[];
  describedBy?: string;
  /** Só sugere ativos deste tipo — o escolhido antes, no formulário. */
  assetClass?: AssetClass;
  /** `false` para tipos sem cotação (Tesouro, renda fixa…): só a carteira sugere. */
  search?: boolean;
  placeholder?: string;
}) {
  const wallet = assetClass ? allWallet.filter((asset) => asset.assetClass === assetClass) : allWallet;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const query = useDebounced(value.trim(), 250);
  const search = useTickerSearch(searchEnabled ? query : "", assetClass === "treasury" ? "treasury" : undefined);
  const listId = `${id}-list`;

  const text = fold(value.trim());
  const held = new Set(wallet.map((asset) => asset.symbol));
  const owned: Option[] = text
    ? wallet
        .filter((asset) => asset.symbol.includes(text) || fold(asset.name).includes(text))
        .slice(0, 5)
        .map((asset) => ({ symbol: asset.symbol, name: asset.name, assetClass: asset.assetClass, owned: true }))
    : wallet.slice(0, 5).map((asset) => ({ symbol: asset.symbol, name: asset.name, assetClass: asset.assetClass, owned: true }));
  const found: Option[] =
    searchEnabled && text.length >= 2 && query.length >= 2
      ? (search.data ?? [])
          .filter((item) => !assetClass || item.assetClass === assetClass)
          .filter((item) => !owned.some((asset) => asset.symbol === item.symbol))
          .slice(0, 8)
          // A busca pode trazer um ativo da carteira que o filtro acima não pegou.
          .map((item) => ({ ...item, owned: held.has(item.symbol) }))
      : [];
  const options = [...owned, ...found];

  // Busca ainda não respondeu ao texto atual (debounce ou rede).
  const searching = searchEnabled && text.length >= 2 && (query !== value.trim() || search.isFetching);
  const nothing = searchEnabled && text.length >= 2 && !searching && options.length === 0;
  const expanded = open && (options.length > 0 || searching || nothing);
  const current = Math.min(active, Math.max(options.length - 1, 0));

  function pick(option: Option) {
    onPick(option);
    setOpen(false);
  }

  return (
    <div className="relative">
      <input
        id={id}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-activedescendant={expanded && options.length ? `${listId}-${current}` : undefined}
        aria-describedby={describedBy}
        value={value}
        autoComplete="off"
        spellCheck={false}
        placeholder={placeholder}
        onChange={(event) => {
          onChange(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
            setActive((index) => Math.min(index + 1, options.length - 1));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((index) => Math.max(index - 1, 0));
          } else if (event.key === "Enter" && expanded && options[current]) {
            event.preventDefault();
            pick(options[current]!);
          } else if (event.key === "Escape" && expanded) {
            // Fecha a lista sem fechar o modal.
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
          }
        }}
        className={cn(
          "text-14 border-border bg-surface-sunken focus-visible:border-focus h-11 w-full rounded-full border px-4 transition-colors outline-none placeholder:normal-case",
          searchEnabled && "uppercase",
        )}
      />

      <ul
        id={listId}
        role="listbox"
        aria-label="Sugestões de ativo"
        hidden={!expanded}
        className="bg-surface-dock border-border shadow-tooltip absolute top-full left-0 z-20 mt-2 max-h-72 w-[min(28rem,calc(92vw-3rem))] overflow-y-auto rounded-2xl border p-1.5"
      >
        {options.map((option, index) => (
          <li
            key={`${option.owned ? "w" : "s"}-${option.symbol}`}
            id={`${listId}-${index}`}
            role="option"
            aria-selected={index === current}
            // `mousedown` e não `click`: o `blur` do campo fecharia a lista antes do clique chegar.
            onMouseDown={(event) => {
              event.preventDefault();
              pick(option);
            }}
            onMouseEnter={() => setActive(index)}
            className={cn(
              "flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2",
              index === current && "bg-surface-sunken",
            )}
          >
            <span className="min-w-0 flex-1">
              <span className="text-14 block font-medium">{option.symbol}</span>
              <span className="text-12 text-text-muted block truncate">{option.name}</span>
            </span>
            <span className="text-12 text-text-muted shrink-0 text-right">
              {option.owned ? "Na carteira" : option.market}
              <span className="block">{ASSET_CLASS_LABEL[option.assetClass]}</span>
            </span>
          </li>
        ))}
        {searching && (
          <li role="presentation" className="text-13 text-text-muted flex items-center gap-2 px-3 py-2">
            <Search size={14} strokeWidth={2} aria-hidden />
            Buscando…
          </li>
        )}
        {nothing && (
          <li role="presentation" className="text-13 text-text-muted px-3 py-2">
            Nenhum ativo deste tipo encontrado. Dá para lançar mesmo assim, com o código como está.
          </li>
        )}
      </ul>
    </div>
  );
}
