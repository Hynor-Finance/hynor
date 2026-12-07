"use client";

import { Check, MonitorDown, RotateCcw } from "lucide-react";
import { useState } from "react";

import { Card } from "@/components/ui/Card";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useInstallApp } from "@/hooks/install-app";
import { cn } from "@/lib/cn";
import { useLayoutStore } from "@/stores/layout-store";
import { usePrivacyStore } from "@/stores/privacy-store";
import { useTargetAllocationStore } from "@/stores/target-allocation-store";
import { useThemeStore, type ThemeMode } from "@/stores/theme-store";

const THEME_OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: "light", label: "Claro" },
  { value: "dark", label: "Escuro" },
  { value: "system", label: "Sistema" },
];

/**
 * Interruptor.
 *
 * `role="switch"` com `aria-checked` em vez de checkbox estilizado: o leitor
 * de tela anuncia "ativado/desativado" em vez de "marcado", que e o que o
 * usuario ve na tela.
 */
function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={cn(
        "relative h-6 w-11 shrink-0 rounded-full border transition-colors",
        checked ? "border-up bg-up/25" : "border-border bg-surface-sunken",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "absolute top-0.5 size-4 rounded-full transition-[left] duration-[var(--duration-hover)]",
          checked ? "bg-up left-[22px]" : "bg-text-muted left-0.5",
        )}
      />
    </button>
  );
}

function Row({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-14 font-medium">{title}</p>
        <p className="text-13 text-text-muted mt-0.5">{description}</p>
      </div>
      {children}
    </div>
  );
}

const INSTALL_TEXT = {
  available: "Ícone na área de trabalho e janela própria, sem a barra do navegador.",
  installed: "O Hynor já está instalado neste aparelho. Abra pelo ícone.",
  dismissed: "Instalação cancelada. Para instalar depois, use o ícone de instalar na barra de endereço do navegador.",
  manual:
    "No Safari: Arquivo → Adicionar ao Dock. No Chrome e no Edge, use o ícone de instalar na barra de endereço; sem ele, o app já está instalado.",
} as const;

/** "Instalar app": abre o diálogo do próprio navegador, que cria o ícone. */
function InstallRow() {
  const { state, install } = useInstallApp();
  const [busy, setBusy] = useState(false);

  return (
    <Row title="App na área de trabalho" description={INSTALL_TEXT[state]}>
      {state === "available" ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void install().finally(() => setBusy(false));
          }}
          className={RESET_BUTTON}
        >
          <MonitorDown size={14} strokeWidth={2} aria-hidden />
          Instalar
        </button>
      ) : state === "installed" ? (
        <span className="text-13 text-text-muted flex shrink-0 items-center gap-1.5">
          <Check size={14} strokeWidth={2} aria-hidden className="text-up" />
          Instalado
        </span>
      ) : null}
    </Row>
  );
}

const RESET_BUTTON =
  "text-13 border-border bg-surface-sunken hover:border-focus press flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-4 font-medium";

/**
 * Preferencias do dispositivo.
 *
 * **Mexe de verdade nos tres stores persistidos** — privacidade, ordem do
 * bento e distribuicao-alvo. Uma tela de preferencias que so desenha
 * interruptores e pior que nao ter tela nenhuma: ensina que o produto mente.
 *
 * Sao preferencias **deste dispositivo**, nao da conta: e o que o
 * `localStorage` guarda hoje, e o texto diz isso em vez de deixar a promessa
 * implicita de que valem no celular tambem.
 */
export function PreferencesCard({ className }: { className?: string }) {
  const privacy = usePrivacyStore((state) => state.enabled);
  const togglePrivacy = usePrivacyStore((state) => state.toggle);
  const resetLayout = useLayoutStore((state) => state.reset);
  const resetTargets = useTargetAllocationStore((state) => state.reset);
  const theme = useThemeStore((state) => state.mode);
  const setTheme = useThemeStore((state) => state.setMode);

  return (
    <Card className={cn("flex flex-col", className)}>
      <h2 className="text-16 font-medium">Preferências deste dispositivo</h2>
      <p className="text-13 text-text-muted mt-1">
        Ficam salvas no navegador. Trocar de aparelho começa do padrão.
      </p>

      <div className="mt-6 flex flex-col gap-6">
        <Row title="Tema" description="Escuro petróleo, claro papel, ou o mesmo do sistema operacional.">
          <SegmentedControl label="Tema" options={THEME_OPTIONS} value={theme} onChange={setTheme} className="shrink-0" />
        </Row>

        <InstallRow />

        <Row
          title="Modo privacidade"
          description="Borra valores e percentuais de patrimônio. Atalho ⌘⇧H."
        >
          <Switch
            checked={privacy}
            onChange={togglePrivacy}
            label="Modo privacidade"
          />
        </Row>

        <Row
          title="Ordem do painel"
          description="Devolve os oito widgets do início, inclusive os ocultos, às posições e tamanhos originais."
        >
          {/* Ordem vazia: é reconciliada com o catálogo na leitura. */}
          <button type="button" onClick={resetLayout} className={RESET_BUTTON}>
            <RotateCcw size={14} strokeWidth={2} aria-hidden />
            Restaurar
          </button>
        </Row>

        <Row
          title="Distribuição da carteira"
          description="Volta às metas padrão de cada classe de ativo."
        >
          <button type="button" onClick={resetTargets} className={RESET_BUTTON}>
            <RotateCcw size={14} strokeWidth={2} aria-hidden />
            Restaurar
          </button>
        </Row>
      </div>
    </Card>
  );
}
