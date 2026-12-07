import type { MetadataRoute } from "next";

/**
 * Makes the dashboard installable: Chrome and Edge offer "Instalar Hynor" in the
 * address bar, and the app opens in its own window with a desktop/Dock icon.
 * Served without a session (the proxy skips paths with an extension), since the
 * browser fetches the manifest without cookies.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Hynor",
    short_name: "Hynor",
    description: "Seu painel de investimentos.",
    lang: "pt-BR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#002e36",
    theme_color: "#e8edf6",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
