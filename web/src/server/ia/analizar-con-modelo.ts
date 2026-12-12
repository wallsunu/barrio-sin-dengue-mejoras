import "server-only";
import { Type, type Schema } from "@google/genai";
import { getConfig } from "@/server/config";
import { getGeminiClient } from "@/server/ia/gemini";
import { promptAnalisisFoto } from "@/server/ia/prompts";
import { AnalisisSchema, type Analisis } from "@/lib/tipos";

function parsearJsonModelo(texto: string): unknown {
  const limpio = texto
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "");
  return JSON.parse(limpio);
}

function esGemma(modelo: string): boolean {
  return modelo.toLowerCase().startsWith("gemma");
}

/**
 * Esquema plano para `responseSchema` de Gemini. El orden de propiedades es
 * el que hoy tiene `AnalisisSchema` en lib/tipos.ts (visual grounding).
 * Si Bloque B reordena los campos del análisis, este orden debe actualizarse
 * junto con el prompt para que coincidan.
 */
const ESQUEMA_ANALISIS: Schema = {
  type: Type.OBJECT,
  properties: {
    es_valida: { type: Type.BOOLEAN },
    motivo_rechazo: {
      type: Type.STRING,
      nullable: true,
      enum: [
        "borrosa",
        "oscura",
        "no_relacionada",
        "persona_en_primer_plano",
        "sin_recipiente_visible",
      ],
    },
    tipo_recipiente: {
      type: Type.STRING,
      nullable: true,
      enum: [
        "tanque_cisterna",
        "balde_bidon_cilindro",
        "llanta",
        "botella_lata_envase",
        "florero",
        "bebedero_animales",
        "planta_acuatica_bambu",
        "maceta_plato",
        "canaleta_techo",
        "piscina_armable",
        "inservibles_acumulados",
        "charco_agua_estancada",
        "otro",
      ],
    },
    agua_visible: { type: Type.STRING, enum: ["si", "no", "no_se_puede_determinar"] },
    tiene_tapa: {
      type: Type.STRING,
      enum: ["si", "no", "no_aplica", "no_se_puede_determinar"],
    },
    larvas_visibles: {
      type: Type.STRING,
      enum: ["si", "no", "no_se_puede_determinar"],
    },
    confianza_ia: { type: Type.NUMBER },
    explicacion: { type: Type.STRING },
    accion_recomendada: {
      type: Type.STRING,
      nullable: true,
      enum: [
        "escobillar_lavar_y_tapar",
        "tapar",
        "voltear",
        "eliminar",
        "cambiar_por_arena_humeda",
        "cambiar_agua_diario",
        "reportar_a_autoridad",
      ],
    },
  },
  propertyOrdering: [
    "es_valida",
    "motivo_rechazo",
    "tipo_recipiente",
    "agua_visible",
    "tiene_tapa",
    "larvas_visibles",
    "confianza_ia",
    "explicacion",
    "accion_recomendada",
  ],
  required: [
    "es_valida",
    "motivo_rechazo",
    "tipo_recipiente",
    "agua_visible",
    "tiene_tapa",
    "larvas_visibles",
    "confianza_ia",
    "explicacion",
    "accion_recomendada",
  ],
};

type ResultadoLlamada = { texto: string; variante: "system" | "texto_usuario" };

async function llamarModelo(
  modelo: string,
  imagenBase64: string,
  mime: string,
  espacio: "publico" | "casa",
  abortSignal: AbortSignal,
): Promise<ResultadoLlamada> {
  const ai = getGeminiClient();
  if (!ai) throw new Error("GEMINI_API_KEY no configurada");

  const prompt = promptAnalisisFoto();
  const textoContexto = `Analiza esta foto. Contexto: espacio=${espacio}.`;
  const imagen = { inlineData: { mimeType: mime, data: imagenBase64 } };

  if (esGemma(modelo)) {
    // Gemma: sin responseMimeType/responseSchema (no todos los modelos Gemma
    // los soportan). Primero con systemInstruction; si el modelo la rechaza
    // (p. ej. error 400), reintenta con el prompt como primer texto del usuario.
    try {
      const res = await ai.models.generateContent({
        model: modelo,
        contents: [
          { role: "user", parts: [{ text: textoContexto }, imagen] },
        ],
        config: { systemInstruction: prompt, temperature: 0.2, abortSignal },
      });
      const texto = res.text;
      if (!texto) throw new Error("El modelo no devolvió texto");
      return { texto, variante: "system" };
    } catch (e) {
      const esError400 =
        e instanceof Error && /400|invalid|unsupported/i.test(e.message);
      if (!esError400) throw e;
      const res = await ai.models.generateContent({
        model: modelo,
        contents: [
          {
            role: "user",
            parts: [{ text: `${prompt}\n\n${textoContexto}` }, imagen],
          },
        ],
        config: { temperature: 0.2, abortSignal },
      });
      const texto = res.text;
      if (!texto) throw new Error("El modelo no devolvió texto");
      return { texto, variante: "texto_usuario" };
    }
  }

  const res = await ai.models.generateContent({
    model: modelo,
    contents: [{ role: "user", parts: [{ text: textoContexto }, imagen] }],
    config: {
      systemInstruction: prompt,
      responseMimeType: "application/json",
      responseSchema: ESQUEMA_ANALISIS,
      temperature: 0.2,
      abortSignal,
    },
  });
  const texto = res.text;
  if (!texto) throw new Error("El modelo no devolvió texto");
  return { texto, variante: "system" };
}

const PRESUPUESTO_TOTAL_MS = 25_000;

export async function analizarConReintentos(args: {
  imagenBase64: string;
  mime: string;
  espacio: "publico" | "casa";
  presupuestoMs?: number;
}): Promise<{ analisis: Analisis; modelo: string; desde_respaldo: boolean }> {
  const cfg = getConfig();
  const primario = cfg.GEMMA_MODEL || cfg.GEMINI_MODEL;
  const respaldo = cfg.GEMINI_MODEL;

  const intentos: { modelo: string; respaldo: boolean }[] = [
    { modelo: primario, respaldo: false },
    { modelo: primario, respaldo: false },
  ];
  if (respaldo && respaldo !== primario) {
    intentos.push({ modelo: respaldo, respaldo: true });
  }

  const limite = Date.now() + (args.presupuestoMs ?? PRESUPUESTO_TOTAL_MS);
  let ultimoError: unknown;
  let numeroIntento = 0;
  for (const intento of intentos) {
    numeroIntento += 1;
    const restanteMs = limite - Date.now();
    if (restanteMs <= 0) {
      ultimoError = new Error("Se agotó el tiempo límite para analizar la foto");
      console.info(
        JSON.stringify({
          evento: "intento_modelo",
          modelo: intento.modelo,
          intento: numeroIntento,
          ok: false,
          respaldo: intento.respaldo,
          motivo_fallo: "tiempo_agotado",
        }),
      );
      break;
    }
    try {
      const { texto, variante } = await llamarModelo(
        intento.modelo,
        args.imagenBase64,
        args.mime,
        args.espacio,
        AbortSignal.timeout(restanteMs),
      );
      const json = parsearJsonModelo(texto);
      const parsed = AnalisisSchema.safeParse(json);
      if (!parsed.success) {
        ultimoError = parsed.error;
        console.info(
          JSON.stringify({
            evento: "intento_modelo",
            modelo: intento.modelo,
            intento: numeroIntento,
            ok: false,
            respaldo: intento.respaldo,
            variante,
            motivo_fallo: "json_no_valido",
          }),
        );
        continue;
      }
      console.info(
        JSON.stringify({
          evento: "intento_modelo",
          modelo: intento.modelo,
          intento: numeroIntento,
          ok: true,
          respaldo: intento.respaldo,
          variante,
        }),
      );
      return {
        analisis: parsed.data,
        modelo: intento.modelo,
        desde_respaldo: intento.respaldo,
      };
    } catch (e) {
      ultimoError = e;
      console.info(
        JSON.stringify({
          evento: "intento_modelo",
          modelo: intento.modelo,
          intento: numeroIntento,
          ok: false,
          respaldo: intento.respaldo,
          motivo_fallo: e instanceof Error ? e.message : "desconocido",
        }),
      );
    }
  }

  throw ultimoError instanceof Error
    ? ultimoError
    : new Error("No se pudo validar el análisis de la foto");
}

/**
 * Respaldo honesto: no hay modelo disponible o todos los intentos fallaron.
 * Nunca inventa un análisis de la foto real (ni recipiente, ni agua, ni confianza).
 */
export function analisisRespaldoDeterminista(): Analisis {
  return {
    es_valida: false,
    motivo_rechazo: "no_se_pudo_analizar",
    tipo_recipiente: null,
    agua_visible: "no_se_puede_determinar",
    tiene_tapa: "no_se_puede_determinar",
    larvas_visibles: "no_se_puede_determinar",
    confianza_ia: 0,
    explicacion:
      "No pudimos analizar tu foto en este momento. Puedes intentarlo de nuevo o elegir el tipo de recipiente a mano.",
    accion_recomendada: null,
    origen_analisis: "ia",
  };
}
