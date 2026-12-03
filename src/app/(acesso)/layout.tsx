import { Logo } from "@/components/layout/Logo";

/**
 * Casca das telas de acesso: marca no topo e um card estreito no centro.
 * Sem header nem dock — antes do login nao ha para onde navegar.
 */
export default function AccessLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-10 px-6 py-12">
      <Logo className="h-10 w-auto" />
      <div className="w-full max-w-[420px]">{children}</div>
    </main>
  );
}
