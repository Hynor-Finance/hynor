import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // O indicador de rota do dev aparece sobre a dock e polui as capturas usadas
  // para conferir fidelidade ao mockup. Erros de compilacao continuam visiveis.
  devIndicators: false,

  // Self-contained server for the Docker image: `server.js` plus only the
  // node_modules it actually imports. See `Dockerfile`.
  output: "standalone",
};

export default nextConfig;
