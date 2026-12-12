import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { cambiarEstadoFoco } from "./cambiarEstado";
import { memoriaFocos, memoriaHistorial, type FocoRow } from "@/server/repositorios/memoria";

function fixtureFoco(partial: Partial<FocoRow> = {}): FocoRow {
  return {
    id: randomUUID(),
    lat: -12.05,
    lng: -77.05,
    ubigeo: "150132",
    departamento: "LIMA",
    provincia: "LIMA",
    distrito: "SAN JUAN DE LURIGANCHO",
    espacio: "publico",
    visible_en_mapa: true,
    tipo_recipiente: "balde_bidon_cilindro",
    accion_recomendada: "reportar_a_autoridad",
    confianza_ia: 0.6,
    explicacion_ia: null,
    confirmaciones: 0,
    prioridad: 0.5,
    semaforo: "media",
    nivel_riesgo: "medio",
    nivel_confianza: "media",
    semaforo_matriz: "media",
    desglose_prioridad: null,
    estado: "pendiente",
    foto_despues_path: null,
    unidad_municipal: null,
    prioridad_ajustada: null,
    ajustado_por_autoridad: false,
    motivo_derivacion: null,
    nota_cierre: null,
    foto_cierre_path: null,
    es_demo: false,
    creado_en: new Date().toISOString(),
    actualizado_en: new Date().toISOString(),
    ...partial,
  };
}

describe("cambiarEstadoFoco (Panel de Autoridad v2)", () => {
  beforeEach(() => {
    memoriaFocos.length = 0;
    memoriaHistorial.length = 0;
  });

  it("permite una transición válida del flujo lineal", async () => {
    const foco = fixtureFoco();
    memoriaFocos.push(foco);
    const actualizado = await cambiarEstadoFoco({
      foco_id: foco.id,
      estado_nuevo: "en_revision",
    });
    expect(actualizado.estado).toBe("en_revision");
  });

  it("rechaza una transición que se salta pasos", async () => {
    const foco = fixtureFoco();
    memoriaFocos.push(foco);
    await expect(
      cambiarEstadoFoco({ foco_id: foco.id, estado_nuevo: "resuelto" }),
    ).rejects.toMatchObject({ codigo: "TRANSICION_INVALIDA" });
  });

  it("marca 'resuelto' sin foto, sin bloquear (punto 4)", async () => {
    const foco = fixtureFoco({ estado: "en_intervencion" });
    memoriaFocos.push(foco);
    const actualizado = await cambiarEstadoFoco({
      foco_id: foco.id,
      estado_nuevo: "resuelto",
      nota: "Se vació y lavó el recipiente.",
    });
    expect(actualizado.estado).toBe("resuelto");
    expect(actualizado.foto_despues_path).toBeNull();
    expect(actualizado.nota_cierre).toBe("Se vació y lavó el recipiente.");
  });

  it("exige motivo_derivacion al derivar", async () => {
    const foco = fixtureFoco();
    memoriaFocos.push(foco);
    await expect(
      cambiarEstadoFoco({ foco_id: foco.id, estado_nuevo: "derivado" }),
    ).rejects.toMatchObject({ codigo: "MOTIVO_DERIVACION_OBLIGATORIO" });
  });

  it("deriva con motivo y lo guarda", async () => {
    const foco = fixtureFoco();
    memoriaFocos.push(foco);
    const actualizado = await cambiarEstadoFoco({
      foco_id: foco.id,
      estado_nuevo: "derivado",
      motivo_derivacion: "sedapal",
    });
    expect(actualizado.estado).toBe("derivado");
    expect(actualizado.motivo_derivacion).toBe("sedapal");
  });

  it("marca 'Ajustado por autoridad' cuando se cambia el override", async () => {
    const foco = fixtureFoco({ semaforo: "media", unidad_municipal: null });
    memoriaFocos.push(foco);
    const actualizado = await cambiarEstadoFoco({
      foco_id: foco.id,
      estado_nuevo: "en_revision",
      prioridad_ajustada: "alta",
      unidad_municipal: "fiscalizacion",
    });
    expect(actualizado.ajustado_por_autoridad).toBe(true);
    expect(actualizado.prioridad_ajustada).toBe("alta");
    expect(actualizado.unidad_municipal).toBe("fiscalizacion");
  });

  it("no marca 'Ajustado por autoridad' si no se cambió nada del override", async () => {
    const foco = fixtureFoco();
    memoriaFocos.push(foco);
    const actualizado = await cambiarEstadoFoco({
      foco_id: foco.id,
      estado_nuevo: "en_revision",
    });
    expect(actualizado.ajustado_por_autoridad).toBe(false);
  });
});
