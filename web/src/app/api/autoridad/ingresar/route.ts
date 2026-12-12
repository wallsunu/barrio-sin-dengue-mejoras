import { NextResponse } from "next/server";
import { z } from "zod";
import { fail, ok } from "@/lib/api";
import { codigoValido, firmarCookieAutoridad, COOKIE_AUTORIDAD } from "@/server/auth/autoridadCookie";

const Entrada = z.object({ codigo: z.string().min(1) });

export async function POST(req: Request) {
  let body: z.infer<typeof Entrada>;
  try {
    body = Entrada.parse(await req.json());
  } catch {
    return NextResponse.json(fail("ENTRADA_INVALIDA", "Ingresa el código."), { status: 400 });
  }

  if (!codigoValido(body.codigo)) {
    return NextResponse.json(fail("CODIGO_INCORRECTO", "El código no es correcto."), {
      status: 401,
    });
  }

  const res = NextResponse.json(ok({ ingreso: true }));
  res.cookies.set(COOKIE_AUTORIDAD, firmarCookieAutoridad(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 12 * 3600,
  });
  return res;
}
