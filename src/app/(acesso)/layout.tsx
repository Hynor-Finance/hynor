import { BrandPanel } from "@/components/auth/BrandPanel";
import { Logo } from "@/components/layout/Logo";

/**
 * Casca das telas de acesso: formulário à esquerda, painel da marca à direita.
 * Sem header nem dock — antes do login não há para onde navegar. Abaixo de
 * `lg` o painel sai e fica só o formulário.
 */
export default function AccessLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="grid min-h-dvh gap-6 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:p-6">
      <section className="flex items-center justify-center px-2 py-10 sm:px-8">
        <div className="w-full max-w-[420px]">
          <Logo className="h-9 w-auto" />
          {children}
        </div>
      </section>
      <BrandPanel className="hidden lg:flex" />
    </main>
  );
}
