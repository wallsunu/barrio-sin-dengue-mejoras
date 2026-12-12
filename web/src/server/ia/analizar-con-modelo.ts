import "server-only";
import { Type, type Schema } from "@google/genai";
import { getConfig } from "@/server/config";
import { getGeminiClient } from "@/server/ia/gemini";
import { promptAnalisisFoto } from "@/server/ia/prompts";
import { AnalisisSchema, type Analisis } from "@/lib/tipos";
import { PESO_CONFIANZA, PESO_RIESGO } from "@/lib/prioridad";
import { aplicarGuardrails } from "@/server/ia/guardrails";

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
 * el que tiene `AnalisisSchema` en lib/tipos.ts (visual grounding, B2): primero
 * la validez, luego lo observable en la imagen, después la clasificación y al
 * final riesgo/confianza/recomendación. Si se reordena allí, actualizar
 * también aquí y en `prompts/analisis_foto.md`.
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
        "captura_o_meme",
        "objeto_irrelevante",
        "angulo_sin_boca_visible",
      ],
    },
    estado_recipiente: {
      type: Type.STRING,
      nullable: true,
      enum: [
        "con_agua_limpia_o_estancada",
        "vacio_destapado",
        "vacio_tapado",
        "seco_boca_arriba",
        "no_se_puede_determinar",
      ],
    },
    agua_visible: { type: Type.STRING, enum: ["si", "no", "no_se_puede_determinar"] },
    senales_visuales: {
      type: Type.ARRAY,
      items: {
        type: Type.STRING,
        enum: [
          "paredes_con_restos_organicos",
          "agua_turbia_o_verdosa",
          "vegetacion_o_musgo",
          "acumulacion_de_basura",
          "sin_senales_particulares",
        ],
      },
    },
    posible_organismo_visible: {
      type: Type.STRING,
      enum: ["ninguno_visible", "posibles_larvas_o_pupas", "no_se_puede_determinar"],
    },
    tiene_tapa: {
      type: Type.STRING,
      enum: ["si", "no", "no_aplica", "no_se_puede_determinar"],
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
    nivel_confianza: { type: Type.STRING, enum: ["alta", "media", "baja"] },
    nivel_riesgo: {
      type: Type.STRING,
      nullable: true,
      enum: ["alto", "medio", "bajo"],
    },
    recomendacion_inmediata: { type: Type.STRING },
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
    explicacion: { type: Type.STRING },
  },
  propertyOrdering: [
    "es_valida",
    "motivo_rechazo",
    "estado_recipiente",
    "agua_visible",
    "senales_visuales",
    "posible_organismo_visible",
    "tiene_tapa",
    "tipo_recipiente",
    "nivel_confianza",
    "nivel_riesgo",
    "recomendacion_inmediata",
    "accion_recomendada",
    "explicacion",
  ],
  required: [
    "es_valida",
    "motivo_rechazo",
    "estado_recipiente",
    "agua_visible",
    "posible_organismo_visible",
    "tiene_tapa",
    "tipo_recipiente",
    "nivel_confianza",
    "nivel_riesgo",
    "recomendacion_inmediata",
    "accion_recomendada",
    "explicacion",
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
      // confianza_ia es legado (compatibilidad con la columna numérica de
      // Supabase y datos semilla): se deriva de nivel_riesgo/nivel_confianza,
      // el modelo ya no la decide por separado.
      const conConfianzaDerivada: Analisis = {
        ...parsed.data,
        confianza_ia: parsed.data.nivel_riesgo
          ? PESO_RIESGO[parsed.data.nivel_riesgo] * PESO_CONFIANZA[parsed.data.nivel_confianza]
          : 0,
      };
      const { analisis, violado } = aplicarGuardrails(conConfianzaDerivada);
      console.info(
        JSON.stringify({
          evento: "intento_modelo",
          modelo: intento.modelo,
          intento: numeroIntento,
          ok: true,
          respaldo: intento.respaldo,
          variante,
          guardrail_activado: violado,
        }),
      );
      return {
        analisis,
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
    estado_recipiente: null,
    agua_visible: "no_se_puede_determinar",
    senales_visuales: [],
    posible_organismo_visible: "no_se_puede_determinar",
    tiene_tapa: "no_se_puede_determinar",
    tipo_recipiente: null,
    nivel_confianza: "baja",
    nivel_riesgo: null,
    recomendacion_inmediata:
      "No pudimos analizar tu foto. Inténtalo de nuevo o elige el tipo a mano.",
    accion_recomendada: null,
    explicacion:
      "No pudimos analizar tu foto en este momento. Puedes intentarlo de nuevo o elegir el tipo de recipiente a mano.",
    confianza_ia: 0,
    origen_analisis: "ia",
  };
}
