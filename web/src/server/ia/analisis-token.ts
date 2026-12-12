import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import { getConfig } from "@/server/config";
import { AnalisisSchema, type Analisis } from "@/lib/tipos";

const DURACION_MS = 15 * 60 * 1000;

type Payload = {
  foto_hash: string;
  analisis: Analisis;
  exp: number;
};

function firmar(cuerpo: string): string {
  return createHmac("sha256", getConfig().analisisSecret)
    .update(cuerpo)
    .digest("base64url");
}

/**
 * Firma el análisis verificado por el servidor (foto_hash + análisis +
 * expiración de 15 min) para que /api/reportes lo pueda confiar sin
 * depender de lo que el navegador diga que analizó.
 */
export function firmarAnalisis(fotoHash: string, analisis: Analisis): string {
  const payload: Payload = {
    foto_hash: fotoHash,
    analisis,
    exp: Date.now() + DURACION_MS,
  };
  const cuerpo = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${cuerpo}.${firmar(cuerpo)}`;
}

/**
 * Verifica el token de análisis. Devuelve null si falta, está mal formado,
 * la firma no corresponde, expiró o el análisis ya no es válido contra el
 * esquema actual.
 */
export function verificarAnalisisToken(
  token: string,
): { fotoHash: string; analisis: Analisis } | null {
  const partes = token.split(".");
  if (partes.length !== 2) return null;
  const [cuerpo, firma] = partes;
  if (!cuerpo || !firma) return null;

  const esperada = firmar(cuerpo);
  const bufFirma = Buffer.from(firma);
  const bufEsperada = Buffer.from(esperada);
  if (bufFirma.length !== bufEsperada.length) return null;
  if (!timingSafeEqual(bufFirma, bufEsperada)) return null;

  let payload: Payload;
  try {
    payload = JSON.parse(Buffer.from(cuerpo, "base64url").toString("utf8"));
  } catch {
    return null;
  }

  if (typeof payload.exp !== "number" || payload.exp < Date.now()) return null;
  if (typeof payload.foto_hash !== "string" || !payload.foto_hash) return null;

  const parsed = AnalisisSchema.safeParse(payload.analisis);
  if (!parsed.success) return null;
  // Un token nunca respalda un análisis inválido o manual: esos no se firman.
  if (!parsed.data.es_valida || parsed.data.origen_analisis !== "ia") return null;

  return { fotoHash: payload.foto_hash, analisis: parsed.data };
}
