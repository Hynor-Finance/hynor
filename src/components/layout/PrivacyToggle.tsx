"use client";

import { Eye, EyeOff } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

/**
 * Alterna o modo privacidade escrevendo `data-privacy` no elemento raiz — o
 * blur em si e uma regra CSS sobre `[data-sensitive]`, em `globals.css`.
 *
 * Estado local por enquanto. Na Etapa 9 migra para o store Zustand com
 * persistencia, mantendo este mesmo efeito no DOM.
 */
export function PrivacyToggle({ className }: { className?: string }) {
  const [enabled, setEnabled] = useState(false);

  const toggle = useCallback(() => setEnabled((value) => !value), []);

  useEffect(() => {
    document.documentElement.dataset.privacy = enabled ? "on" : "off";
  }, [enabled]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      // ⌘ Shift H — `event.key` vem maiusculo porque Shift esta pressionado.
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === "h") {
        event.preventDefault();
        toggle();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggle]);

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={enabled}
      aria-label={enabled ? "Mostrar valores" : "Ocultar valores"}
      className={className}
    >
      {enabled ? (
        <EyeOff size={20} strokeWidth={1.75} aria-hidden />
      ) : (
        <Eye size={20} strokeWidth={1.75} aria-hidden />
      )}
    </button>
  );
}
