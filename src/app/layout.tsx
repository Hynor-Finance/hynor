import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";

import { Dock } from "@/components/layout/Dock";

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
  title: "Madsen Capital",
  description: "Dashboard de gestao patrimonial.",
};

// O preto nao e um tema alternativo do produto: e a identidade dele.
export const viewport: Viewport = {
  themeColor: "#0a0a0a",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${inter.variable} antialiased`} data-privacy="off">
      <body className="min-h-dvh">
        <Providers>
          {children}

          {/*
            A dock mora no layout, nao na casca de cada pagina.
            Renderizada por rota, ela desmontava e remontava a cada navegacao,
            e o circulo indicador aparecia direto na posicao nova em vez de
            deslizar ate ela. No layout ela sobrevive a troca de pagina, que e
            o que permite a transicao acontecer.
          */}
          <Dock />
        </Providers>
      </body>
    </html>
  );
}
