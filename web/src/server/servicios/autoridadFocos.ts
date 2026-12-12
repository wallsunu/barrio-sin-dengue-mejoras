import "server-only";
import { buscarCasos } from "@/lib/casos";
import { listarDistritos } from "@/lib/distritos";
import { autoridadSanitariaDe } from "@/lib/jurisdiccion";
import { scoreCerteza } from "@/lib/prioridad";
import type { NivelConfianzaId, SemaforoNivel } from "@/lib/tipos";
import {
  contarRechazos,
  listarFocosPorDistritoNombre,
  listarFocosPorUbigeo,
  listarHistorial,
  listarReportesDeFoco,
  listarTodosLosFocosPublicos,
  urlFirmada,
} from "@/server/repositorios/autoridad";
import { obtenerFoco } from "@/server/repositorios/focos";
import { asegurarSemillasAutoridad } from "@/server/servicios/semillasDemo";
import type { FocoRow } from "@/server/repositorios/memoria";

function inicioSemana(): Date {
  const d = new Date();
  const day = d.getDay(); // 0 domingo
  const diff = day === 0 ? 6 : day - 1;
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - diff);
  return d;
}

/** Prioridad visible para la autoridad (v2): el override manda si existe. */
function prioridadEtiqueta(f: FocoRow): SemaforoNivel {
  return f.prioridad_ajustada ?? f.semaforo;
}

export async function listarFocosAutoridad(args: {
  ubigeo?: string;
  departamento?: string;
  provincia?: string;
  distrito?: string;
}) {
  let focos: FocoRow[] = [];
  let meta = {
    ubigeo: args.ubigeo ?? "",
    departamento: args.departamento ?? "",
    provincia: args.provincia ?? "",
    distrito: args.distrito ?? "",
  };
  let todosLosDistritos = false;

  if (args.ubigeo === "todos") {
    todosLosDistritos = true;
    meta = { ubigeo: "todos", departamento: "", provincia: "", distrito: "" };
    focos = await listarTodosLosFocosPublicos();
  } else if (args.ubigeo) {
    const geo = listarDistritos().find((d) => d.ubigeo === args.ubigeo);
    if (geo) {
      meta = {
        ubigeo: geo.ubigeo,
        departamento: geo.departamento,
        provincia: geo.provincia,
        distrito: geo.distrito,
      };
    }
    await asegurarSemillasAutoridad(meta);
    focos = await listarFocosPorUbigeo(args.ubigeo);
  } else if (args.departamento && args.provincia && args.distrito) {
    const geo = listarDistritos().find(
      (d) =>
        d.departamento.toUpperCase() === args.departamento!.toUpperCase() &&
        d.provincia.toUpperCase() === args.provincia!.toUpperCase() &&
        d.distrito.toUpperCase() === args.distrito!.toUpperCase(),
    );
    meta = {
      ubigeo: geo?.ubigeo ?? "",
      departamento: args.departamento,
      provincia: args.provincia,
      distrito: args.distrito,
    };
    if (meta.ubigeo) await asegurarSemillasAutoridad(meta);
    focos = await listarFocosPorDistritoNombre({
      departamento: args.departamento,
      provincia: args.provincia,
      distrito: args.distrito,
    });
  } else {
    throw Object.assign(
      new Error("Elige un distrito (ubigeo o nombres), o \"todos\"."),
      { codigo: "SIN_JURISDICCION", status: 400 },
    );
  }

  const desde = inicioSemana().toISOString();
  const kpi = {
    // Punto 5 del Panel de Autoridad v2 (reemplaza al KPI v1 "pendientes"):
    prioridad_alta_pendientes: focos.filter(
      (f) => f.estado === "pendiente" && prioridadEtiqueta(f) === "alta",
    ).length,
    en_intervencion: focos.filter((f) => f.estado === "en_intervencion")
      .length,
    resueltos_derivados: focos.filter(
      (f) =>
        (f.estado === "resuelto" || f.estado === "derivado") &&
        f.actualizado_en >= desde,
    ).length,
    ruido_filtrado_ia: await contarRechazos(),
  };

  const casos = todosLosDistritos
    ? null
    : buscarCasos(meta.departamento, meta.provincia, meta.distrito);

  const diris =
    !todosLosDistritos && meta.departamento && meta.distrito
      ? autoridadSanitariaDe(meta.departamento, meta.distrito)
      : null;

  const conFotos = await Promise.all(
    focos.map(async (f) => {
      const reportes = await listarReportesDeFoco(f.id);
      const fotoPaths = reportes
        .map((r) => r.foto_path)
        .filter(Boolean) as string[];
      const fotos = (
        await Promise.all(fotoPaths.map((p) => urlFirmada(p)))
      ).filter(Boolean) as string[];
      return {
        ...f,
        es_vivienda: false as const,
        fotos_firmadas: fotos,
        prioridad_etiqueta: prioridadEtiqueta(f),
        score_certeza: scoreCerteza({
          confianza_ia: f.confianza_ia,
          nivel_confianza: f.nivel_confianza as NivelConfianzaId,
        }),
      };
    }),
  );

  // Orden por defecto (punto 2): prioridad, luego score, luego confirmaciones.
  const ORDEN_PRIORIDAD: Record<SemaforoNivel, number> = {
    alta: 2,
    media: 1,
    baja: 0,
  };
  conFotos.sort((a, b) => {
    const porPrioridad =
      ORDEN_PRIORIDAD[b.prioridad_etiqueta] - ORDEN_PRIORIDAD[a.prioridad_etiqueta];
    if (porPrioridad !== 0) return porPrioridad;
    const porScore = b.score_certeza - a.score_certeza;
    if (porScore !== 0) return porScore;
    return b.confirmaciones - a.confirmaciones;
  });

  return {
    jurisdiccion: { ...meta, diris },
    kpi,
    casos: casos
      ? {
          casos: casos.casos,
          incidencia: casos.incidencia_x100mil,
          fallecidos: casos.fallecidos,
          fecha_corte: casos.fecha_corte,
        }
      : { casos: 0, incidencia: null, fallecidos: 0, fecha_corte: null },
    focos: conFotos,
  };
}

export async function detalleFocoAutoridad(id: string) {
  const foco = await obtenerFoco(id);
  if (!foco || foco.espacio === "casa") {
    // Privacidad (punto 8): un foco de vivienda nunca se expone al panel de
    // autoridad, ni siquiera por id directo.
    throw Object.assign(new Error("No encontramos ese foco."), {
      codigo: "FOCO_NO_ENCONTRADO",
      status: 404,
    });
  }
  const reportes = await listarReportesDeFoco(id);
  const historial = await listarHistorial(id);
  const fotos = (
    await Promise.all(
      reportes
        .map((r) => r.foto_path)
        .filter(Boolean)
        .map((p) => urlFirmada(p as string)),
    )
  ).filter(Boolean) as string[];
  const fotoDespues = await urlFirmada(
    foco.foto_cierre_path ?? foco.foto_despues_path,
  );
  const diris =
    foco.departamento && foco.distrito
      ? autoridadSanitariaDe(foco.departamento, foco.distrito)
      : null;

  return {
    foco: {
      ...foco,
      es_vivienda: false as const,
      fotos_firmadas: fotos,
      foto_despues_firmada: fotoDespues,
      prioridad_etiqueta: prioridadEtiqueta(foco),
      score_certeza: scoreCerteza({
        confianza_ia: foco.confianza_ia,
        nivel_confianza: foco.nivel_confianza as NivelConfianzaId,
      }),
      diris,
    },
    reportes: reportes.map((r) => ({
      id: r.id,
      creado_en: r.creado_en,
      analisis: r.analisis,
      consentimiento: r.consentimiento,
    })),
    historial,
  };
}
