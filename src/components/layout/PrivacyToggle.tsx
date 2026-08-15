"use client";

import { Eye, EyeOff } from "lucide-react";
import { useEffect } from "react";

import { usePrivacyStore } from "@/stores/privacy-store";

/**
 * Alterna o modo privacidade escrevendo `data-privacy` no elemento raiz — o
 * blur em si e uma regra CSS sobre `[data-sensitive]`, em `globals.css`.
 *
 * O estado vive no store persistido; este componente e o unico que o escreve
 * no DOM. Ele esta sempre montado, no header, entao o atributo acompanha o
 * store sem precisar de um efeito global separado.
 */
export function PrivacyToggle({ className }: { className?: string }) {
  const enabled = usePrivacyStore((state) => state.enabled);
  const toggle = usePrivacyStore((state) => state.toggle);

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
      aria-keyshortcuts="Meta+Shift+H"
      aria-label={enabled ? "Mostrar valores" : "Ocultar valores"}
      title={enabled ? "Mostrar valores (⌘⇧H)" : "Ocultar valores (⌘⇧H)"}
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
