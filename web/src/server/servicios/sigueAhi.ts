import "server-only";
import { randomUUID } from "crypto";
import { buscarCasos } from "@/lib/casos";
import { calcularPrioridad } from "@/lib/prioridad";
import type { Analisis, NivelConfianzaId, NivelRiesgoId } from "@/lib/tipos";
import {
  actualizarFoco,
  insertarConfirmacion,
  obtenerFoco,
  subirFotoConfirmacion,
} from "@/server/repositorios/focos";

export async function confirmarSigueAhi(args: {
  foco_id: string;
  dispositivo_id: string;
  // D1: foto adicional opcional, con las mismas reglas de privacidad que
  // un reporte nuevo (solo focos públicos llegan hasta aquí).
  foto?: Buffer | null;
}) {
  const foco = await obtenerFoco(args.foco_id);
  if (!foco) {
    throw Object.assign(new Error("No encontramos ese foco."), {
      codigo: "FOCO_NO_ENCONTRADO",
      status: 404,
    });
  }

  const confirmacion_id = randomUUID();
  let foto_path: string | null = null;
  if (args.foto && args.foto.byteLength > 0) {
    foto_path = await subirFotoConfirmacion(
      foco.id,
      confirmacion_id,
      args.foto,
    );
  }

  const res = await insertarConfirmacion({
    id: confirmacion_id,
    foco_id: args.foco_id,
    dispositivo_id: args.dispositivo_id,
    foto_path,
  });
  if (res === "duplicado") {
    throw Object.assign(
      new Error("Ya confirmaste que este foco sigue ahí."),
      { codigo: "YA_CONFIRMADO", status: 409 },
    );
  }

  const confirmaciones = foco.confirmaciones + 1;
  const casos =
    foco.departamento && foco.provincia && foco.distrito
      ? buscarCasos(foco.departamento, foco.provincia, foco.distrito)
      : null;
  const dias = Math.max(
    0,
    (Date.now() - new Date(foco.creado_en).getTime()) / (24 * 3600 * 1000),
  );
  const analisis: Pick<
    Analisis,
    "nivel_riesgo" | "nivel_confianza" | "posible_organismo_visible"
  > = {
    nivel_riesgo: (foco.nivel_riesgo as NivelRiesgoId | null) ?? null,
    nivel_confianza: (foco.nivel_confianza as NivelConfianzaId) ?? "media",
    posible_organismo_visible: "no_se_puede_determinar",
  };
  const desglose = calcularPrioridad({
    analisis,
    confirmaciones,
    incidenciaX100mil: casos?.incidencia_x100mil,
    diasDesdeUltimoReporte: dias,
  });

  const actualizado = await actualizarFoco(foco.id, {
    confirmaciones,
    prioridad: desglose.prioridad,
    semaforo: desglose.semaforo,
    desglose_prioridad: desglose,
  });

  return { foco: actualizado };
}
