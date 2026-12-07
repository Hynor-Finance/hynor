import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";

import { THEME_BOOT_SCRIPT } from "@/stores/theme-store";

import { Providers } from "./providers";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
  // Sem `weight`: carrega a fonte variavel, que cobre o 300 do numero do
  // gauge e o 600 dos numeros protagonistas com um unico arquivo.
});

export const metadata: Metadata = {
  title: "Hynor",
  description: "Dashboard de gestao patrimonial.",
};

// O claro é o padrão; o escuro petróleo é escolha em Perfil.
export const viewport: Viewport = {
  themeColor: "#e8edf6",
  colorScheme: "light dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // `suppressHydrationWarning`: o script abaixo escreve `data-theme` antes do React chegar.
    <html lang="pt-BR" className={`${inter.variable} antialiased`} data-privacy="off" data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        {/* Satoshi da própria instalação: começa a baixar junto com o HTML. */}
        <link rel="preload" href="/fonts/Satoshi-Variable.woff2" as="font" type="font/woff2" crossOrigin="" />
      </head>
      <body className="min-h-dvh">
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}
