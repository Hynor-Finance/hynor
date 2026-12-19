"use client";

import { useMutation } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, Mail, UserRound } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { http } from "@/lib/api/http";

import { ACCESS_BUTTON, Field, FormError } from "./form";

const PRIVACY = "https://usehynor.com/privacidade/";

const COPY = {
  personal: {
    title: "Lista do Hynor Cloud",
    text: "O Cloud abre primeiro para um grupo pequeno. Deixe o e-mail para saber os preços antes e ser chamado no beta.",
    purpose: "avisar sobre o lançamento e o beta do Hynor Cloud",
    note: "Quer usar Finanças, Investimentos ou os dois? (opcional)",
  },
  business: {
    title: "Interesse no Hynor Business",
    text: "Estamos desenvolvendo rotinas para organizar documentos, cobranças e aprovações da sua empresa. Avisamos quando abrir.",
    purpose: "avisar quando o Hynor Business abrir",
    note: "O que a sua empresa mais precisa organizar? (opcional)",
  },
} as const;

/**
 * Lista de interesse (F7): beta do Cloud e pré-cadastro do Business. Pública,
 * com a finalidade dita antes do envio; a API responde igual se o e-mail já
 * estava na lista.
 */
export function InterestForm() {
  const params = useSearchParams();
  const product = params.get("produto") === "business" ? "business" : "personal";
  const copy = COPY[product];

  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [agree, setAgree] = useState(false);

  const send = useMutation({
    mutationFn: () =>
      http<{ ok: true }>("/interest", {
        body: { email, name: name.trim() || undefined, product, note: note.trim() || undefined, agree: true },
      }),
  });

  if (send.isSuccess) {
    return (
      <div role="status">
        <CheckCircle2 className="text-up mt-12" size={36} strokeWidth={1.75} aria-hidden />
        <h1 className="text-34 mt-4 font-semibold">Pronto, você está na lista.</h1>
        <p className="text-14 text-text-muted mt-2">Vamos escrever para {email} só para {copy.purpose}.</p>
        <a href="https://usehynor.com" className={`${ACCESS_BUTTON} mt-8`}>
          Voltar ao site
        </a>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-34 mt-12 font-semibold">{copy.title}</h1>
      <p className="text-14 text-text-muted mt-2">{copy.text}</p>

      <form
        className="mt-8 flex flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (email && agree) send.mutate();
        }}
      >
        <Field
          label="E-mail"
          icon={Mail}
          placeholder="voce@exemplo.com"
          type="email"
          autoComplete="email"
          required
          autoFocus
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <Field label="Seu nome (opcional)" icon={UserRound} autoComplete="name" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
        <Field label={copy.note} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
        <label className="text-13 text-text-muted flex items-start gap-3">
          <input type="checkbox" className="mt-0.5 size-4 shrink-0" checked={agree} onChange={(event) => setAgree(event.target.checked)} required />
          <span>
            Podem usar este e-mail só para {copy.purpose}. Peço a remoção quando quiser. Detalhes na{" "}
            <a href={PRIVACY} target="_blank" rel="noreferrer" className="text-text underline underline-offset-4">
              Política de privacidade
            </a>
            .
          </span>
        </label>
        <FormError error={send.error} />
        <button type="submit" disabled={!email || !agree || send.isPending} className={ACCESS_BUTTON}>
          {send.isPending ? "Enviando…" : "Entrar na lista"}
          <ArrowRight size={16} strokeWidth={2.25} aria-hidden />
        </button>
      </form>

      <p className="text-14 text-text-muted mt-6">
        Já tem conta?{" "}
        <Link href="/entrar" className="text-text font-medium underline-offset-4 hover:underline">
          Entrar
        </Link>
      </p>
    </div>
  );
}
