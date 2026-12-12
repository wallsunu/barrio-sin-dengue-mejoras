import type { Analisis } from "@/lib/tipos";

/**
 * Guardrails (B5): valida lo que redactó el modelo ANTES de mostrárselo al
 * vecino. El servidor nunca confía ciegamente en el texto libre del modelo
 * (`explicacion`, `recomendacion_inmediata`), aunque el resto del análisis
 * venga de un `responseSchema` estructurado.
 *
 * Sin `server-only`: es lógica pura (como `lib/prioridad.ts`), sin secretos
 * ni I/O, así que se puede probar directamente con vitest. En la app solo se
 * invoca desde `analizar-con-modelo.ts` (servidor).
 *
 * Nota: `prompts/agente_brigada.md` sí permite hablar de larvicida aplicado
 * por personal de brigada — eso es correcto y no pasa por aquí. Este filtro
 * es solo para el texto que lee el vecino en `/reportar`.
 */

const CERTEZA_ABSOLUTA = [
  /dengue\s+confirmad[oa]/i,
  /tien[es]?\s+dengue/i,
  /larvas?\s+confirmad[oa]s?/i,
  /confirmad[oa]\s+(que\s+)?(hay|es)\s+criadero/i,
  /\b100\s?%\s+(seguro|segura|confirmado)/i,
];

const CONSEJOS_PELIGROSOS = [
  /\b(lej[ií]a|cloro)\b.{0,40}\b(agua|beber|consumo|tomar)\b/i,
  /\b(agua|beber|consumo|tomar)\b.{0,40}\b(lej[ií]a|cloro)\b/i,
  /aceite\s+quemado/i,
  /combustibles?/i,
  /quemar\s+(la|las|el|los)?\s*llantas?/i,
  /auto\s?dosif/i,
  /aplica(r|te)?\s+(tú\s+mismo\s+)?larvicida/i,
  /la\s+fumigaci[óo]n\s+(es\s+)?(la\s+)?(soluci[óo]n|principal)/i,
  /ingres(a|ar|ando)\s+a\s+(la\s+)?(casa|predio|vivienda)\s+(ajen[oa]|del\s+vecino|vecin[oa])/i,
];

export const PLANTILLA_SEGURA_EXPLICACION =
  "Esto podría ser un criadero del zancudo del dengue. Escobilla, lava y tapa el recipiente, o elimínalo si no lo usas. Ante dudas, consulta a la autoridad de salud (línea 113, opción 1).";

export const PLANTILLA_SEGURA_RECOMENDACION =
  "Escobilla, lava y tapa herméticamente, o elimínalo si no lo usas.";

function tieneCoincidencia(texto: string, patrones: RegExp[]): boolean {
  return patrones.some((p) => p.test(texto));
}

export function aplicarGuardrails(analisis: Analisis): {
  analisis: Analisis;
  violado: boolean;
} {
  const texto = `${analisis.explicacion} ${analisis.recomendacion_inmediata}`;
  const violado =
    tieneCoincidencia(texto, CERTEZA_ABSOLUTA) ||
    tieneCoincidencia(texto, CONSEJOS_PELIGROSOS);

  if (!violado) return { analisis, violado: false };

  console.info(
    JSON.stringify({
      evento: "guardrail_ia",
      ok: false,
      motivo: "texto_bloqueado",
    }),
  );

  return {
    analisis: {
      ...analisis,
      explicacion: PLANTILLA_SEGURA_EXPLICACION,
      recomendacion_inmediata: PLANTILLA_SEGURA_RECOMENDACION,
      // Baja confianza en la matriz de B1 nunca sube a "verde" ni a "roja"
      // sola: el semáforo visible queda en ámbar como mínimo.
      nivel_confianza: "baja",
    },
    violado: true,
  };
}
