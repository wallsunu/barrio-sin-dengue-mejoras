import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { confirmarSigueAhi } from "./sigueAhi";
import {
  memoriaConfirmaciones,
  memoriaFocos,
  type FocoRow,
} from "@/server/repositorios/memoria";

function fixtureFoco(): FocoRow {
  return {
    id: randomUUID(),
    lat: -12.05,
    lng: -77.05,
    ubigeo: null,
    departamento: null,
    provincia: null,
    distrito: null,
    espacio: "publico",
    visible_en_mapa: true,
    tipo_recipiente: "balde",
    accion_recomendada: "reportar_a_autoridad",
    confianza_ia: 0.8,
    explicacion_ia: null,
    confirmaciones: 0,
    prioridad: 1,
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
  };
}

describe("confirmarSigueAhi (D1)", () => {
  beforeEach(() => {
    memoriaFocos.length = 0;
    memoriaConfirmaciones.length = 0;
  });

  it("confirma sin foto adicional", async () => {
    const foco = fixtureFoco();
    memoriaFocos.push(foco);

    const { foco: actualizado } = await confirmarSigueAhi({
      foco_id: foco.id,
      dispositivo_id: "dispositivo-1",
    });

    expect(actualizado.confirmaciones).toBe(1);
    expect(memoriaConfirmaciones).toHaveLength(1);
    expect(memoriaConfirmaciones[0].foto_path).toBeNull();
  });

  it("acepta una foto adicional opcional y guarda su ruta", async () => {
    const foco = fixtureFoco();
    memoriaFocos.push(foco);

    await confirmarSigueAhi({
      foco_id: foco.id,
      dispositivo_id: "dispositivo-2",
      foto: Buffer.from("foto-de-prueba"),
    });

    expect(memoriaConfirmaciones).toHaveLength(1);
    expect(memoriaConfirmaciones[0].foto_path).not.toBeNull();
  });

  it("sigue rechazando el doble +1 del mismo dispositivo", async () => {
    const foco = fixtureFoco();
    memoriaFocos.push(foco);

    await confirmarSigueAhi({
      foco_id: foco.id,
      dispositivo_id: "dispositivo-3",
    });

    await expect(
      confirmarSigueAhi({
        foco_id: foco.id,
        dispositivo_id: "dispositivo-3",
      }),
    ).rejects.toMatchObject({ codigo: "YA_CONFIRMADO" });
  });
});
