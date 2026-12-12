import "server-only";
import { randomUUID } from "crypto";
import { getConfig } from "@/server/config";
import { encontrarFocoDuplicado } from "@/lib/agrupacion";
import { buscarCasos } from "@/lib/casos";
import { distritoPorPunto } from "@/lib/distritos";
import {
  municipalidadDe,
  autoridadSanitariaDe,
} from "@/lib/jurisdiccion";
import { calcularPrioridad } from "@/lib/prioridad";
import type { Analisis, TipoEspacio } from "@/lib/tipos";
import {
  actualizarFoco,
  contarReportesHoy,
  insertarFoco,
  insertarReporte,
  listarFocosCercanos,
  obtenerReportePorId,
} from "@/server/repositorios/focos";
import type { FocoRow } from "@/server/repositorios/memoria";
import { getSupabase } from "@/lib/supabase";

export type Consentimiento = {
  opcion: "A" | "B";
  acepto: boolean;
  fecha: string;
  texto_version: string;
};

export async function crearReporte(args: {
  reporte_id: string;
  analisis: Analisis;
  lat: number;
  lng: number;
  espacio: TipoEspacio;
  dispositivo_id: string;
  consentimiento?: Consentimiento | null;
  foto?: Buffer | null;
  foto_hash?: string | null;
}): Promise<{
  foco: FocoRow;
  autoridad: { municipalidad: string; sanitaria: string | null };
  agrupado: boolean;
  mensaje: string;
}> {
  if (!args.analisis.es_valida) {
    throw Object.assign(
      new Error("Esta foto no es válida para reportar. Toma otra."),
      { codigo: "FOTO_INVALIDA", status: 400 },
    );
  }
  if (!args.analisis.tipo_recipiente || !args.analisis.accion_recomendada) {
    throw Object.assign(
      new Error("Falta el tipo de recipiente o la acción recomendada."),
      { codigo: "ANALISIS_INCOMPLETO", status: 400 },
    );
  }

  // Casa opción A: no guardar nada
  if (
    args.espacio === "casa" &&
    args.consentimiento?.opcion === "A"
  ) {
    throw Object.assign(
      new Error(
        "Elegiste solo recomendaciones: tu foto no se guarda y no se crea reporte.",
      ),
      { codigo: "CASA_OPCION_A", status: 400 },
    );
  }

  const existente = await obtenerReportePorId(args.reporte_id);
  if (existente) {
    const foco = await (
      await import("@/server/repositorios/focos")
    ).obtenerFoco(existente.foco_id);
    if (!foco) {
      throw Object.assign(new Error("Reporte huérfano."), {
        codigo: "REPORTE_HUERFANO",
        status: 500,
      });
    }
    return armarRespuesta(foco, false);
  }

  const cfg = getConfig();
  const hoy = await contarReportesHoy(args.dispositivo_id);
  if (hoy >= cfg.LIMITE_REPORTES_DIA) {
    throw Object.assign(
      new Error(
        `Ya enviaste ${cfg.LIMITE_REPORTES_DIA} reportes en 24 horas. Vuelve mañana.`,
      ),
      { codigo: "LIMITE_DIARIO", status: 429 },
    );
  }

  const geo = distritoPorPunto(args.lat, args.lng);
  const casos = geo
    ? buscarCasos(geo.departamento, geo.provincia, geo.distrito)
    : null;

  const cercanos = await listarFocosCercanos({
    lat: args.lat,
    lng: args.lng,
    espacio: args.espacio,
  });
  const dupRef = encontrarFocoDuplicado(
    { lat: args.lat, lng: args.lng, espacio: args.espacio },
    cercanos,
  );
  const dup = dupRef
    ? cercanos.find((f) => f.id === dupRef.id) ?? null
    : null;

  const ahora = new Date().toISOString();
  let foco: FocoRow;
  let agrupado = false;

  if (dup) {
    agrupado = true;
    const confirmaciones = dup.confirmaciones + 1;
    const desglose = calcularPrioridad({
      analisis: args.analisis,
      confirmaciones,
      incidenciaX100mil: casos?.incidencia_x100mil,
      diasDesdeUltimoReporte: 0,
    });
    // Un reporte manual siempre tiene nivel_confianza="baja" (B1), así que la
    // matriz de semáforo nunca lo deja en "baja" (verde): queda en ámbar o más.
    foco = await actualizarFoco(dup.id, {
      confirmaciones,
      prioridad: desglose.prioridad,
      semaforo: desglose.semaforo,
      semaforo_matriz: desglose.semaforo_matriz,
      nivel_riesgo: args.analisis.nivel_riesgo,
      nivel_confianza: args.analisis.nivel_confianza,
      desglose_prioridad: desglose,
      confianza_ia: args.analisis.confianza_ia,
      explicacion_ia: args.analisis.explicacion,
      tipo_recipiente: args.analisis.tipo_recipiente,
      accion_recomendada: args.analisis.accion_recomendada,
    });
  } else {
    const desglose = calcularPrioridad({
      analisis: args.analisis,
      confirmaciones: 0,
      incidenciaX100mil: casos?.incidencia_x100mil,
      diasDesdeUltimoReporte: 0,
    });
    // casa B: visible_en_mapa = false; público = true
    const visible_en_mapa = args.espacio === "publico";

    foco = await insertarFoco({
      id: randomUUID(),
      lat: args.lat,
      lng: args.lng,
      ubigeo: geo?.ubigeo ?? null,
      departamento: geo?.departamento ?? null,
      provincia: geo?.provincia ?? null,
      distrito: geo?.distrito ?? null,
      espacio: args.espacio,
      visible_en_mapa,
      tipo_recipiente: args.analisis.tipo_recipiente,
      accion_recomendada: args.analisis.accion_recomendada,
      confianza_ia: args.analisis.confianza_ia,
      explicacion_ia: args.analisis.explicacion,
      confirmaciones: 0,
      prioridad: desglose.prioridad,
      semaforo: desglose.semaforo,
      semaforo_matriz: desglose.semaforo_matriz,
      nivel_riesgo: args.analisis.nivel_riesgo,
      nivel_confianza: args.analisis.nivel_confianza,
      desglose_prioridad: desglose,
      estado: "pendiente",
      foto_despues_path: null,
      unidad_municipal: null,
      prioridad_ajustada: null,
      ajustado_por_autoridad: false,
      motivo_derivacion: null,
      nota_cierre: null,
      foto_cierre_path: null,
      es_demo: false,
      creado_en: ahora,
      actualizado_en: ahora,
    });
  }

  let foto_path: string | null = null;
  if (args.foto && args.foto.byteLength > 0 && args.espacio !== "casa") {
    foto_path = await subirFotoSiPuede(foco.id, args.reporte_id, args.foto);
  } else if (
    args.foto &&
    args.espacio === "casa" &&
    args.consentimiento?.opcion === "B"
  ) {
    foto_path = await subirFotoSiPuede(foco.id, args.reporte_id, args.foto);
  }

  await insertarReporte({
    id: args.reporte_id,
    foco_id: foco.id,
    dispositivo_id: args.dispositivo_id,
    foto_path,
    foto_hash: args.foto_hash ?? null,
    analisis: args.analisis,
    consentimiento: args.consentimiento ?? null,
    es_demo: false,
    creado_en: ahora,
  });

  return armarRespuesta(foco, agrupado);
}

function armarRespuesta(foco: FocoRow, agrupado: boolean) {
  const distrito = foco.distrito ?? "tu distrito";
  const municipalidad = municipalidadDe(distrito);
  const sanitaria = foco.departamento
    ? autoridadSanitariaDe(foco.departamento, distrito)
    : null;
  return {
    foco,
    autoridad: { municipalidad, sanitaria },
    agrupado,
    mensaje: `Tu reporte llegó a la ${municipalidad}.`,
  };
}

async function subirFotoSiPuede(
  focoId: string,
  reporteId: string,
  foto: Buffer,
): Promise<string | null> {
  const sb = getSupabase();
  if (!sb) return `memoria/${focoId}/${reporteId}.jpg`;
  const path = `reportes/${focoId}/${reporteId}.jpg`;
  const { error } = await sb.storage.from("fotos").upload(path, foto, {
    contentType: "image/jpeg",
    upsert: true,
  });
  if (error) {
    console.info(
      JSON.stringify({
        evento: "upload_foto",
        ok: false,
        error: error.message,
      }),
    );
    return null;
  }
  return path;
}
