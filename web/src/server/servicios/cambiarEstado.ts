import "server-only";
import { actualizarFoco, obtenerFoco } from "@/server/repositorios/focos";
import {
  guardarFotoDespuesMemoria,
  insertarHistorial,
} from "@/server/repositorios/autoridad";
import { transicionValida } from "@/lib/tipos";
import type {
  MotivoDerivacionId,
  SemaforoNivel,
  UnidadMunicipalId,
} from "@/lib/tipos";
import type { FocoRow } from "@/server/repositorios/memoria";

export type EstadoNuevo = FocoRow["estado"];

export async function cambiarEstadoFoco(args: {
  foco_id: string;
  estado_nuevo: EstadoNuevo;
  nota?: string | null;
  autoridad?: string | null;
  foto_despues?: Buffer | null;
  // Panel de Autoridad v2 (C0): override editable y datos de cierre/derivación.
  unidad_municipal?: UnidadMunicipalId | null;
  prioridad_ajustada?: SemaforoNivel | null;
  motivo_derivacion?: MotivoDerivacionId | null;
}): Promise<FocoRow> {
  const foco = await obtenerFoco(args.foco_id);
  if (!foco) {
    throw Object.assign(new Error("No encontramos ese foco."), {
      codigo: "FOCO_NO_ENCONTRADO",
      status: 404,
    });
  }

  if (!transicionValida(foco.estado, args.estado_nuevo)) {
    throw Object.assign(
      new Error(
        `No se puede pasar de "${foco.estado}" a "${args.estado_nuevo}". ` +
          "El flujo es lineal: pendiente → en revisión → en intervención → resuelto, " +
          "o derivar/descartar desde cualquier estado no terminal.",
      ),
      { codigo: "TRANSICION_INVALIDA", status: 409 },
    );
  }

  if (args.estado_nuevo === "derivado" && !args.motivo_derivacion) {
    throw Object.assign(
      new Error("Para derivar un foco elige el motivo."),
      { codigo: "MOTIVO_DERIVACION_OBLIGATORIO", status: 400 },
    );
  }

  if (args.estado_nuevo === "descartado") {
    const nota = args.nota?.trim();
    if (!nota) {
      throw Object.assign(
        new Error("Para descartar un foco escribe una nota con el motivo."),
        { codigo: "NOTA_OBLIGATORIA", status: 400 },
      );
    }
  }

  // Punto 4: la foto del cierre es opcional, nunca bloquea marcar "resuelto".
  let foto_despues_path = foco.foto_despues_path;
  let foto_cierre_path = foco.foto_cierre_path;
  if (args.foto_despues && args.foto_despues.byteLength > 0) {
    const path = await guardarFotoDespuesMemoria(foco.id, args.foto_despues);
    foto_despues_path = path;
    foto_cierre_path = path;
  }

  const nota_cierre =
    args.estado_nuevo === "resuelto" || args.estado_nuevo === "derivado"
      ? args.nota?.trim() || foco.nota_cierre
      : foco.nota_cierre;

  const unidad_municipal = args.unidad_municipal ?? foco.unidad_municipal;
  const prioridad_ajustada = args.prioridad_ajustada ?? foco.prioridad_ajustada;
  const ajustado_por_autoridad =
    foco.ajustado_por_autoridad ||
    (args.unidad_municipal != null && args.unidad_municipal !== foco.unidad_municipal) ||
    (args.prioridad_ajustada != null &&
      args.prioridad_ajustada !== (foco.prioridad_ajustada ?? foco.semaforo));

  await insertarHistorial({
    foco_id: foco.id,
    estado_anterior: foco.estado,
    estado_nuevo: args.estado_nuevo,
    nota: args.nota?.trim() || null,
    autoridad: args.autoridad ?? "Autoridad (demo)",
  });

  return actualizarFoco(foco.id, {
    estado: args.estado_nuevo,
    foto_despues_path,
    foto_cierre_path,
    nota_cierre,
    unidad_municipal,
    prioridad_ajustada,
    ajustado_por_autoridad,
    motivo_derivacion:
      args.estado_nuevo === "derivado"
        ? args.motivo_derivacion ?? foco.motivo_derivacion
        : foco.motivo_derivacion,
  });
}
