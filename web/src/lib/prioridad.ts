import type { Analisis, NivelConfianzaId, NivelRiesgoId, SemaforoNivel } from "./tipos";

export const PESOS = {
  ia: 0.5,
  vecinos: 0.2,
  incidencia: 0.2,
  recencia: 0.1,
} as const;

export const UMBRALES_SEMAFORO = {
  alta: 0.6,
  media: 0.35,
} as const;

/** Pesos del riesgo entomológico (B1), usados por `factorIa`. */
export const PESO_RIESGO: Record<NivelRiesgoId, number> = {
  alto: 1,
  medio: 0.6,
  bajo: 0.3,
};

/** Pesos de la certeza visual de la IA (B1), separados del riesgo. */
export const PESO_CONFIANZA: Record<NivelConfianzaId, number> = {
  alta: 1,
  media: 0.7,
  baja: 0.4,
};

/**
 * Matriz de semáforo (B1): el riesgo entomológico y la confianza visual se
 * combinan en una tabla fija, documentada y testeada, en vez de un solo
 * número de confianza. Baja confianza nunca sube a "roja" por sí sola, y
 * nunca se vuelve "verde": en el peor caso queda en "ámbar" (ver tests).
 */
export const MATRIZ_SEMAFORO: Record<NivelRiesgoId, Record<NivelConfianzaId, SemaforoNivel>> = {
  alto: { alta: "alta", media: "alta", baja: "media" },
  medio: { alta: "media", media: "media", baja: "media" },
  bajo: { alta: "baja", media: "baja", baja: "media" },
};

export function semaforoMatriz(
  riesgo: NivelRiesgoId,
  confianza: NivelConfianzaId,
): SemaforoNivel {
  return MATRIZ_SEMAFORO[riesgo][confianza];
}

const ORDEN_SEMAFORO: SemaforoNivel[] = ["baja", "media", "alta"];

/**
 * Combina el semáforo de la matriz (riesgo × confianza) con el de la
 * prioridad numérica (vecinos, incidencia, recencia). La prioridad numérica
 * solo puede **subir** el semáforo, nunca bajarlo (B1).
 */
export function combinarSemaforos(
  matriz: SemaforoNivel,
  numerico: SemaforoNivel,
): SemaforoNivel {
  return ORDEN_SEMAFORO.indexOf(numerico) > ORDEN_SEMAFORO.indexOf(matriz)
    ? numerico
    : matriz;
}

export type DesglosePrioridad = {
  ia: number;
  vecinos: number;
  incidencia: number;
  recencia: number;
  bonus_larvas: number;
  pesos: typeof PESOS;
  prioridad: number;
  semaforo_matriz: SemaforoNivel;
  semaforo: SemaforoNivel;
};

/**
 * Factor de riesgo de la IA para la prioridad (B1): usa el riesgo
 * entomológico y la certeza visual, no solo un número de confianza suelto.
 */
export function factorIa(
  analisis: Pick<Analisis, "nivel_riesgo" | "nivel_confianza">,
): number {
  if (!analisis.nivel_riesgo) return 0;
  return PESO_RIESGO[analisis.nivel_riesgo] * PESO_CONFIANZA[analisis.nivel_confianza];
}

export function factorVecinos(confirmaciones: number): number {
  return Math.min(confirmaciones / 5, 1);
}

export function factorIncidencia(incidenciaX100mil: number | null | undefined): number {
  if (incidenciaX100mil == null || Number.isNaN(incidenciaX100mil)) return 0.3;
  return Math.min(incidenciaX100mil / 1000, 1);
}

export function factorRecencia(diasDesdeUltimoReporte: number): number {
  return Math.max(0, 1 - diasDesdeUltimoReporte / 14);
}

/**
 * Score de certeza visual (0-100, Panel de Autoridad v2): combina
 * `confianza_ia` (numérico 0-1, legado) con `nivel_confianza` (B1), sin
 * mezclarlo con el riesgo entomológico ni con la prioridad. Es un promedio
 * simple de ambas lecturas; decisión documentada en el PR, ajustable si la
 * autoridad lo pide.
 */
export function scoreCerteza(args: {
  confianza_ia: number;
  nivel_confianza: NivelConfianzaId;
}): number {
  const porConfianzaIa = Math.round(args.confianza_ia * 100);
  const porNivel = Math.round(PESO_CONFIANZA[args.nivel_confianza] * 100);
  return Math.round((porConfianzaIa + porNivel) / 2);
}

export function semaforoDePrioridad(prioridad: number): SemaforoNivel {
  if (prioridad >= UMBRALES_SEMAFORO.alta) return "alta";
  if (prioridad >= UMBRALES_SEMAFORO.media) return "media";
  return "baja";
}

export function calcularPrioridad(args: {
  analisis: Pick<Analisis, "nivel_riesgo" | "nivel_confianza" | "posible_organismo_visible">;
  confirmaciones: number;
  incidenciaX100mil: number | null | undefined;
  diasDesdeUltimoReporte: number;
}): DesglosePrioridad {
  const ia = factorIa(args.analisis);
  const vecinos = factorVecinos(args.confirmaciones);
  const incidencia = factorIncidencia(args.incidenciaX100mil);
  const recencia = factorRecencia(args.diasDesdeUltimoReporte);
  const bonus_larvas =
    args.analisis.posible_organismo_visible === "posibles_larvas_o_pupas" ? 0.1 : 0;

  let prioridad =
    PESOS.ia * ia +
    PESOS.vecinos * vecinos +
    PESOS.incidencia * incidencia +
    PESOS.recencia * recencia +
    bonus_larvas;

  prioridad = Math.min(1, Math.max(0, prioridad));

  const semaforo_matriz = args.analisis.nivel_riesgo
    ? semaforoMatriz(args.analisis.nivel_riesgo, args.analisis.nivel_confianza)
    : "media";
  const semaforo = combinarSemaforos(semaforo_matriz, semaforoDePrioridad(prioridad));

  return {
    ia,
    vecinos,
    incidencia,
    recencia,
    bonus_larvas,
    pesos: PESOS,
    prioridad,
    semaforo_matriz,
    semaforo,
  };
}
