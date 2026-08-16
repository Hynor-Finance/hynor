"use client";

import { Plus } from "lucide-react";
import { useState } from "react";

import { HEADER_ACTION } from "@/components/layout/Header";
import { AddEntryModal } from "@/components/widgets/PositionsTable/AddEntryModal";

/**
 * Pill de header que abre o lancamento em branco.
 *
 * Existe para as paginas serem componentes de servidor: o modal precisa de
 * estado, e um wrapper de tres linhas evita transformar a pagina inteira em
 * componente de cliente so por causa do botao.
 */
export function AddEntryAction() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={HEADER_ACTION}>
        <span className="max-lg:sr-only">Adicionar lançamento</span>
        <Plus size={18} strokeWidth={2} aria-hidden />
      </button>

      <AddEntryModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}
