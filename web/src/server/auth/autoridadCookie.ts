import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import { getConfig } from "@/server/config";

export const COOKIE_AUTORIDAD = "bsd_autoridad";
const DURACION_MS = 12 * 3600 * 1000;

function firmar(cuerpo: string): string {
  return createHmac("sha256", getConfig().analisisSecret).update(cuerpo).digest("base64url");
}

/** Cookie firmada que acredita que se ingresó el código de autoridad (C2). */
export function firmarCookieAutoridad(): string {
  const exp = Date.now() + DURACION_MS;
  const cuerpo = Buffer.from(JSON.stringify({ exp })).toString("base64url");
  return `${cuerpo}.${firmar(cuerpo)}`;
}

export function verificarCookieAutoridad(valor: string | undefined | null): boolean {
  if (!valor) return false;
  const partes = valor.split(".");
  if (partes.length !== 2) return false;
  const [cuerpo, firma] = partes;
  const esperada = firmar(cuerpo);
  const bufFirma = Buffer.from(firma);
  const bufEsperada = Buffer.from(esperada);
  if (bufFirma.length !== bufEsperada.length) return false;
  if (!timingSafeEqual(bufFirma, bufEsperada)) return false;
  try {
    const payload = JSON.parse(Buffer.from(cuerpo, "base64url").toString("utf8"));
    return typeof payload.exp === "number" && payload.exp > Date.now();
  } catch {
    return false;
  }
}

export function codigoValido(codigo: string): boolean {
  const esperado = getConfig().AUTORIDAD_CODIGO;
  if (!esperado) return false;
  const a = Buffer.from(codigo);
  const b = Buffer.from(esperado);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
