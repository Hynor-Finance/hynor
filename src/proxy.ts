import { NextResponse, type NextRequest } from "next/server";

/**
 * Porta de entrada do dashboard.
 *
 * 1. `/api/*` segue para a API (container `api` no Compose). Navegador e API
 *    ficam na mesma origem: o cookie de sessao nunca cruza dominios, e so o
 *    dashboard precisa de porta publicada.
 * 2. Sem cookie de sessao, qualquer pagina manda para `/entrar`. E so um
 *    filtro barato — quem decide se a sessao vale e a API, a cada leitura
 *    (ver `SessionWatch`).
 *
 * `API_INTERNAL_URL` e lida em tempo de execucao: a mesma imagem serve
 * qualquer instalacao.
 */

const SESSION_COOKIE = "mc_session";
const ACCESS_PAGES = new Set(["/entrar", "/configurar", "/criar-conta"]);

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (pathname.startsWith("/api/")) {
    const target = new URL(pathname + search, process.env.API_INTERNAL_URL ?? "http://localhost:4000");
    return NextResponse.rewrite(target);
  }

  if (!request.cookies.has(SESSION_COOKIE) && !ACCESS_PAGES.has(pathname)) {
    const login = new URL("/entrar", request.url);
    if (pathname !== "/") login.searchParams.set("next", pathname + search);
    return NextResponse.redirect(login);
  }

  return NextResponse.next();
}

export const config = {
  // Tudo, menos estaticos do Next e arquivos com extensao (favicon, imagens).
  matcher: ["/((?!_next/static|_next/image|.*\\.[a-zA-Z0-9]+$).*)"],
};
