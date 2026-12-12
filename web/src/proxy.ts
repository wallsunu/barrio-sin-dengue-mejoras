import { NextResponse, type NextRequest } from "next/server";
import { getConfig } from "@/server/config";
import { COOKIE_AUTORIDAD, verificarCookieAutoridad } from "@/server/auth/autoridadCookie";

/**
 * Protege /autoridad/* y /api/autoridad/* con un código compartido (C2).
 * Las rutas quedan abiertas si AUTORIDAD_CODIGO no está definido, para no
 * romper la demo cuando aún no se configuró.
 */
export function proxy(request: NextRequest) {
  const cfg = getConfig();
  if (!cfg.autoridadProtegida) return NextResponse.next();

  const { pathname } = request.nextUrl;
  if (pathname === "/autoridad/ingresar" || pathname === "/api/autoridad/ingresar") {
    return NextResponse.next();
  }

  const cookie = request.cookies.get(COOKIE_AUTORIDAD)?.value;
  if (verificarCookieAutoridad(cookie)) return NextResponse.next();

  if (pathname.startsWith("/api/autoridad")) {
    return NextResponse.json(
      { ok: false, error: { codigo: "NO_AUTORIZADO", mensaje: "Ingresa el código de autoridad." } },
      { status: 401 },
    );
  }

  const url = new URL("/autoridad/ingresar", request.url);
  url.searchParams.set("destino", pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/autoridad/:path*", "/api/autoridad/:path*"],
};
