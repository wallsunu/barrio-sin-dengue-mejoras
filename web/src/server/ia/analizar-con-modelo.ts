import "server-only";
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

async function llamarModelo(
  modelo: string,
  imagenBase64: string,
  mime: string,
  espacio: "publico" | "casa",
): Promise<string> {
  const ai = getGeminiClient();
  if (!ai) throw new Error("GEMINI_API_KEY no configurada");

  const system = promptAnalisisFoto();
  const res = await ai.models.generateContent({
    model: modelo,
    contents: [
      {
        role: "user",
        parts: [
          { text: `Analiza esta foto. Contexto: espacio=${espacio}.` },
          {
            inlineData: {
              mimeType: mime,
              data: imagenBase64,
            },
          },
        ],
      },
    ],
    config: {
      systemInstruction: system,
      responseMimeType: "application/json",
      temperature: 0.2,
    },
  });

  const texto = res.text;
  if (!texto) throw new Error("El modelo no devolvió texto");
  return texto;
}

export async function analizarConReintentos(args: {
  imagenBase64: string;
  mime: string;
  espacio: "publico" | "casa";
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

  let ultimoError: unknown;
  for (const intento of intentos) {
    try {
      const texto = await llamarModelo(
        intento.modelo,
        args.imagenBase64,
        args.mime,
        args.espacio,
      );
      const json = parsearJsonModelo(texto);
      const parsed = AnalisisSchema.safeParse(json);
      if (!parsed.success) {
        ultimoError = parsed.error;
        continue;
      }
      return {
        analisis: parsed.data,
        modelo: intento.modelo,
        desde_respaldo: intento.respaldo,
      };
    } catch (e) {
      ultimoError = e;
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
