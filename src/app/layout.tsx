import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";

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

// O escuro petróleo da Hynor nao e um tema alternativo: e a identidade do produto.
export const viewport: Viewport = {
  themeColor: "#061214",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${inter.variable} antialiased`} data-privacy="off">
      <body className="min-h-dvh">
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}
