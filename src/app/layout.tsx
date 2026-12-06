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

// O escuro petróleo é o padrão e a identidade; o claro é escolha em Perfil.
export const viewport: Viewport = {
  themeColor: "#061214",
  colorScheme: "dark light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // `suppressHydrationWarning`: o script abaixo escreve `data-theme` antes do React chegar.
    <html lang="pt-BR" className={`${inter.variable} antialiased`} data-privacy="off" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        {/* Teste de fonte: Satoshi pela CDN da Fontshare. Se ficar, passa a
            arquivo local em next/font/local para não depender de terceiro. */}
        <link rel="preconnect" href="https://api.fontshare.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://api.fontshare.com/v2/css?f[]=satoshi@1&display=swap"
        />
      </head>
      <body className="min-h-dvh">
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}
