"use client";

import {
  CircleUser,
  CalendarDays,
  ChartColumn,
  Clock,
  CornerDownLeft,
  EyeOff,
  FileText,
  GraduationCap,
  ChartCandlestick,
  HandCoins,
  ListChecks,
  LayoutGrid,
  PieChart,
  ReceiptText,
  Search,
  SlidersHorizontal,
  Target,
  TrendingUp,
  Wallet,
  type LucideIcon,
  SunMoon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { cn } from "@/lib/cn";
import { usePrivacyStore } from "@/stores/privacy-store";
import { resolveTheme, useThemeStore } from "@/stores/theme-store";

type Command = {
  id: string;
  label: string;
  hint: string;
  icon: LucideIcon;
  /** Palavras extras que tambem encontram o item. */
  keywords?: string;
  run: { href: string } | { action: "privacy" | "theme" };
};

const COMMANDS: Command[] = [
  { id: "financas", label: "Finanças", hint: "Visão geral do mês", icon: LayoutGrid, keywords: "home painel resumo inicio financas", run: { href: "/financas" } },
  { id: "despesas", label: "Despesas", hint: "Despesas do mês, fixas como aluguel e energia", icon: ReceiptText, keywords: "gasto conta aluguel energia fixa recorrente pagar", run: { href: "/financas/despesas" } },
  { id: "receitas", label: "Receitas", hint: "Receitas do mês, fixas como salário", icon: ReceiptText, keywords: "salario entrada renda fixa receber", run: { href: "/financas/receitas" } },
  { id: "lancamentos", label: "Todos os lançamentos", hint: "Receitas, despesas, transferências e importação", icon: ReceiptText, keywords: "extrato despesa receita importar ofx csv exportar", run: { href: "/financas/lancamentos" } },
  { id: "contas", label: "Contas e cartões", hint: "Saldos, faturas, categorias e regras", icon: Wallet, keywords: "banco cartao credito fatura limite categoria conciliar", run: { href: "/financas/contas" } },
  { id: "agenda", label: "Agenda", hint: "Contas a pagar, a receber e assinaturas", icon: CalendarDays, keywords: "calendario vencimento recorrencia assinatura boleto", run: { href: "/financas/agenda" } },
  { id: "fluxo", label: "Fluxo de caixa", hint: "Saldo previsto e quanto dá para investir", icon: TrendingUp, keywords: "projecao previsao saldo capacidade aporte simular", run: { href: "/financas/fluxo" } },
  { id: "planejamento", label: "Planejamento", hint: "Orçamentos, metas, reserva e dívidas", icon: Target, keywords: "orcamento meta reserva emergencia divida financiamento", run: { href: "/financas/planejamento" } },
  { id: "relatorios-financas", label: "Relatórios das finanças", hint: "Indicadores, categorias e fechamento do mês", icon: ChartColumn, keywords: "indicadores poupanca patrimonio fechamento", run: { href: "/financas/relatorios" } },
  { id: "investimentos", label: "Investimentos", hint: "Painel da carteira com os widgets", icon: LayoutGrid, keywords: "home painel dashboard inicio investimentos", run: { href: "/investimentos" } },
  { id: "carteira", label: "Carteira", hint: "Posições, custo e resultado", icon: PieChart, keywords: "ativos posicoes", run: { href: "/investimentos/carteira" } },
  { id: "distribuicao", label: "Distribuição-alvo", hint: "Metas por classe de ativo", icon: SlidersHorizontal, keywords: "metas rebalancear configurar", run: { href: "/investimentos/carteira/distribuicao" } },
  { id: "historico", label: "Histórico", hint: "Lançamentos e importação", icon: Clock, keywords: "lancamentos extrato compras vendas importar csv", run: { href: "/investimentos/historico" } },
  { id: "proventos", label: "Proventos", hint: "Dividendos, JCP e agenda", icon: HandCoins, keywords: "dividendos jcp rendimentos agenda", run: { href: "/investimentos/proventos" } },
  { id: "relatorios", label: "Relatórios dos investimentos", hint: "Imposto de renda e arquivos", icon: FileText, keywords: "baixar exportar csv imposto renda darf declaracao", run: { href: "/investimentos/relatorios" } },
  { id: "terminal", label: "Terminal", hint: "Cotações, gráficos, altas e baixas e agenda do mercado", icon: ChartCandlestick, keywords: "mercado cotacao bolsa grafico acao ibovespa screener", run: { href: "/investimentos/terminal" } },
  { id: "educacao", label: "Educação", hint: "Glossário e modelos de distribuição", icon: GraduationCap, keywords: "aprender glossario termos modelos perfil", run: { href: "/investimentos/educacao" } },
  { id: "comecar", label: "Primeiros passos", hint: "2FA, carteira e metas", icon: ListChecks, keywords: "comecar inicio onboarding", run: { href: "/investimentos/comecar" } },
  { id: "relatorio-mes", label: "Relatório do mês", hint: "O que foi conferido e o assistente", icon: FileText, keywords: "resumo mensal fechamento previa assistente pergunta", run: { href: "/relatorio" } },
  { id: "perfil", label: "Perfil", hint: "Conta, segurança e preferências", icon: CircleUser, keywords: "conta senha 2fa seguranca preferencias", run: { href: "/perfil" } },
  { id: "privacidade", label: "Alternar modo privacidade", hint: "⌘⇧H", icon: EyeOff, keywords: "esconder valores borrar", run: { action: "privacy" } },
  { id: "tema", label: "Alternar tema claro/escuro", hint: "Perfil → Tema", icon: SunMoon, keywords: "tema claro escuro branco light dark aparencia", run: { action: "theme" } },
];

/** Sem acento e minusculo: "educacao" encontra "Educação". */
function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/**
 * Busca do header, tambem aberta por ⌘K / Ctrl+K de qualquer tela.
 *
 * Navega entre as rotas e dispara as acoes globais. `<dialog>` nativo, como os
 * outros modais do produto: foco preso e Esc sem codigo extra.
 */
export function CommandPalette({ className }: { className: string }) {
  const router = useRouter();
  const togglePrivacy = usePrivacyStore((state) => state.toggle);
  const setTheme = useThemeStore((state) => state.setMode);
  const ref = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const results = useMemo(() => {
    const needle = normalize(query.trim());
    if (!needle) return COMMANDS;
    return COMMANDS.filter((command) =>
      normalize(`${command.label} ${command.hint} ${command.keywords ?? ""}`).includes(needle),
    );
  }, [query]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      inputRef.current?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  function close() {
    setOpen(false);
    setQuery("");
    setActive(0);
  }

  function run(command: Command | undefined) {
    if (!command) return;
    close();
    if ("href" in command.run) router.push(command.run.href);
    else if (command.run.action === "theme") {
      // Alternar sai do "sistema": vira o oposto do que está na tela agora.
      setTheme(resolveTheme(useThemeStore.getState().mode) === "dark" ? "light" : "dark");
    } else togglePrivacy();
  }

  function onInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) => (current + step + results.length) % Math.max(results.length, 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      run(results[active]);
    }
  }

  return (
    <div className="group relative">
      <button
        type="button"
        aria-label="Buscar"
        aria-keyshortcuts="Meta+K Control+K"
        onClick={() => setOpen(true)}
        className={className}
      >
        <Search size={20} strokeWidth={1.75} aria-hidden />
      </button>

      <span
        aria-hidden
        className="text-11 text-text-muted bg-surface-dock border-border pointer-events-none absolute top-full left-1/2 z-10 mt-2 -translate-x-1/2 rounded-full border px-2.5 py-1 whitespace-nowrap opacity-0 transition-opacity group-hover:opacity-100"
      >
        ⌘K
      </span>

      <dialog
        ref={ref}
        onClose={close}
        aria-label="Buscar no Hynor"
        onClick={(event) => {
          // Clique no fundo escurecido fecha: o alvo e o proprio <dialog>.
          if (event.target === event.currentTarget) close();
        }}
        className="bg-surface-dock border-border text-text rounded-card drop-in mx-auto mt-[12vh] w-[min(560px,92vw)] border p-0 backdrop:bg-overlay backdrop:backdrop-blur-sm"
      >
        <div className="border-border flex items-center gap-3 border-b px-5">
          <Search size={18} strokeWidth={1.75} aria-hidden className="text-text-muted shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onInputKeyDown}
            placeholder="Ir para uma página ou ação…"
            aria-label="Buscar"
            role="combobox"
            aria-expanded
            aria-controls={listId}
            aria-activedescendant={results[active] ? `${listId}-${results[active].id}` : undefined}
            className="text-14 placeholder:text-text-faint h-14 min-w-0 flex-1 bg-transparent outline-none"
          />
          <kbd className="text-11 text-text-muted border-border rounded-full border px-2 py-0.5">Esc</kbd>
        </div>

        <ul id={listId} role="listbox" aria-label="Resultados" className="max-h-[50dvh] overflow-y-auto p-1.5">
          {results.length === 0 ? (
            <li className="text-13 text-text-muted px-4 py-6 text-center">
              Nada encontrado para “{query}”.
            </li>
          ) : (
            results.map((command, index) => (
              <li
                key={command.id}
                id={`${listId}-${command.id}`}
                role="option"
                aria-selected={index === active}
                onPointerMove={() => setActive(index)}
                onClick={() => run(command)}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-full px-3 py-2.5 transition-colors",
                  index === active ? "bg-surface text-text" : "text-text-muted",
                )}
              >
                <command.icon size={18} strokeWidth={1.75} aria-hidden className="shrink-0" />
                <span className="text-14 text-text font-medium">{command.label}</span>
                <span className="text-13 truncate">{command.hint}</span>
                {index === active && (
                  <CornerDownLeft size={14} strokeWidth={2} aria-hidden className="ml-auto shrink-0" />
                )}
              </li>
            ))
          )}
        </ul>
      </dialog>
    </div>
  );
}
