import { NextResponse } from "next/server";
import { z } from "zod";
import { fail, ok } from "@/lib/api";
import { AnalisisSchema, RIESGO_BASE_POR_TIPO, type Analisis } from "@/lib/tipos";
import { crearReporte } from "@/server/servicios/crearReporte";
import { verificarAnalisisToken } from "@/server/ia/analisis-token";

const BodyMeta = z.object({
  reporte_id: z.string().uuid(),
  dispositivo_id: z.string().min(8).max(80),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  espacio: z.enum(["publico", "casa"]),
  // El servidor nunca confía en este campo para decidir confianza_ia,
  // semáforo o acción: solo lo usa para saber si el origen es "manual" (A1)
  // o "ia" (en cuyo caso exige analisis_token, ver A5).
  analisis: AnalisisSchema,
  analisis_token: z.string().optional().nullable(),
  foto_hash: z.string().optional().nullable(),
  consentimiento: z
    .object({
      opcion: z.enum(["A", "B"]),
      acepto: z.boolean(),
      fecha: z.string(),
      texto_version: z.string(),
    })
    .optional()
    .nullable(),
});

const ANALISIS_NO_VERIFICADO = {
  codigo: "ANALISIS_NO_VERIFICADO",
  mensaje:
    "Tu análisis no se pudo verificar. Vuelve a analizar la foto e inténtalo de nuevo.",
} as const;

/**
 * Decide qué análisis usar para crear el reporte, sin confiar en el que
 * mandó el navegador: el origen "ia" exige un analisis_token firmado por
 * /api/analizar; el origen "manual" (A1) no lo necesita, pero el servidor
 * reconstruye el análisis desde cero y solo toma el tipo de recipiente que
 * eligió el vecino.
 */
function resolverAnalisisConfiable(
  meta: z.infer<typeof BodyMeta>,
): Analisis | null {
  if (meta.analisis.origen_analisis === "manual") {
    if (!meta.analisis.tipo_recipiente) return null;
    return {
      es_valida: true,
      motivo_rechazo: null,
      estado_recipiente: "no_se_puede_determinar",
      agua_visible: "no_se_puede_determinar",
      senales_visuales: [],
      posible_organismo_visible: "no_se_puede_determinar",
      tiene_tapa: "no_se_puede_determinar",
      tipo_recipiente: meta.analisis.tipo_recipiente,
      // Sin verificación de IA: confianza siempre baja (B1), así la matriz de
      // semáforo nunca lo deja en "verde".
      nivel_confianza: "baja",
      nivel_riesgo: RIESGO_BASE_POR_TIPO[meta.analisis.tipo_recipiente],
      recomendacion_inmediata: "Revisa la acción del Minsa para este tipo de recipiente.",
      accion_recomendada: "reportar_a_autoridad",
      explicacion:
        "Elegiste el tipo de recipiente a mano, sin verificación de la IA.",
      confianza_ia: 0,
      origen_analisis: "manual",
    };
  }

  if (!meta.analisis_token) return null;
  const verificado = verificarAnalisisToken(meta.analisis_token);
  if (!verificado) return null;
  if (meta.foto_hash && verificado.fotoHash !== meta.foto_hash) return null;
  return verificado.analisis;
}

export async function POST(req: Request) {
  try {
    const contentType = req.headers.get("content-type") ?? "";
    let meta: z.infer<typeof BodyMeta>;
    let foto: Buffer | null = null;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const analisisRaw = form.get("analisis");
      const consentimientoRaw = form.get("consentimiento");
      meta = BodyMeta.parse({
        reporte_id: form.get("reporte_id"),
        dispositivo_id: form.get("dispositivo_id"),
        lat: form.get("lat"),
        lng: form.get("lng"),
        espacio: form.get("espacio"),
        analisis:
          typeof analisisRaw === "string" ? JSON.parse(analisisRaw) : analisisRaw,
        analisis_token: form.get("analisis_token") || null,
        foto_hash: form.get("foto_hash") || null,
        consentimiento:
          typeof consentimientoRaw === "string" && consentimientoRaw
            ? JSON.parse(consentimientoRaw)
            : null,
      });
      const archivo = form.get("foto");
      if (archivo instanceof File && archivo.size > 0) {
        foto = Buffer.from(await archivo.arrayBuffer());
      }
    } else {
      const json = await req.json();
      meta = BodyMeta.parse(json);
    }

    if (meta.espacio === "casa" && meta.consentimiento?.opcion === "A") {
      return NextResponse.json(
        ok({
          no_guardado: true as const,
          mensaje:
            "Tu foto no se guardó. Solo tú viste este análisis.",
        }),
      );
    }

    const analisisConfiable = resolverAnalisisConfiable(meta);
    if (!analisisConfiable) {
      return NextResponse.json(
        fail(ANALISIS_NO_VERIFICADO.codigo, ANALISIS_NO_VERIFICADO.mensaje),
        { status: 409 },
      );
    }

    const data = await crearReporte({
      ...meta,
      analisis: analisisConfiable,
      foto,
      foto_hash: meta.foto_hash ?? null,
      consentimiento: meta.consentimiento ?? null,
    });

    return NextResponse.json(ok(data));
  } catch (e) {
    const err = e as {
      codigo?: string;
      status?: number;
      message?: string;
      issues?: unknown;
    };
    if (err instanceof z.ZodError || err.issues) {
      return NextResponse.json(
        fail("DATOS_INVALIDOS", "Revisa los datos del reporte."),
        { status: 400 },
      );
    }
    return NextResponse.json(
      fail(
        err.codigo ?? "ERROR_REPORTE",
        err.message ?? "No pudimos guardar el reporte. Inténtalo de nuevo.",
      ),
      { status: err.status ?? 500 },
    );
  }
}
