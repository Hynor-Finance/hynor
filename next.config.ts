import type { NextConfig } from "next";

/**
 * Security headers for the dashboard's own pages. The API sets its own (helmet)
 * and `/api` is left alone here, so a response never carries two policies.
 *
 * CSP: everything from this origin, plus the Satoshi font from Fontshare (its
 * license forbids shipping the file in this repository). Scripts keep
 * `'unsafe-inline'` because Next inlines the hydration payload and the theme
 * boot script; external script origins, plugins, framing, `<base>` and form
 * targets stay closed. Development needs `'unsafe-eval'` for React's tooling,
 * so the policy only applies to production builds.
 */
const isProduction = process.env.NODE_ENV === "production";

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://api.fontshare.com",
  "font-src 'self' https://cdn.fontshare.com",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const SECURITY_HEADERS = [
  ...(isProduction ? [{ key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY }] : []),
  // Old browsers that ignore `frame-ancestors`.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
  // Ignored over plain http (LAN installs); behind HTTPS it pins the browser to it.
  { key: "Strict-Transport-Security", value: "max-age=15552000" },
];

const nextConfig: NextConfig = {
  // O indicador de rota do dev aparece sobre a dock e polui as capturas usadas
  // para conferir fidelidade ao mockup. Erros de compilacao continuam visiveis.
  devIndicators: false,

  // Self-contained server for the Docker image: `server.js` plus only the
  // node_modules it actually imports. See `Dockerfile`.
  output: "standalone",

  // Nothing about the framework in the response headers.
  poweredByHeader: false,

  async headers() {
    return [{ source: "/((?!api/).*)", headers: SECURITY_HEADERS }];
  },
};

export default nextConfig;
