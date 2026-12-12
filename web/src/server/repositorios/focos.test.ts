import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { listarFocosPublicosCercanos } from "./focos";
import { memoriaFocos, type FocoRow } from "./memoria";

function fixtureFoco(partial: Partial<FocoRow>): FocoRow {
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
    ...partial,
  };
}

// 1 grado de latitud ≈ 111 km, así que 0.0009° ≈ 100 m.
function desplazarLat(lat: number, metros: number): number {
  return lat + metros / 111_000;
}

describe("listarFocosPublicosCercanos (D1)", () => {
  beforeEach(() => {
    memoriaFocos.length = 0;
  });

  it("solo devuelve focos dentro del radio pedido", async () => {
    const cerca = fixtureFoco({ lat: desplazarLat(-12.05, 100) });
    const lejos = fixtureFoco({ lat: desplazarLat(-12.05, 500) });
    memoriaFocos.push(cerca, lejos);

    const resultado = await listarFocosPublicosCercanos({
      lat: -12.05,
      lng: -77.05,
      radioMetros: 180,
    });

    expect(resultado.map((f) => f.id)).toEqual([cerca.id]);
  });

  it("acepta radios de 150 a 200 m", async () => {
    const a145 = fixtureFoco({ lat: desplazarLat(-12.05, 145) });
    memoriaFocos.push(a145);

    expect(
      (
        await listarFocosPublicosCercanos({
          lat: -12.05,
          lng: -77.05,
          radioMetros: 150,
        })
      ).length,
    ).toBe(1);
    expect(
      (
        await listarFocosPublicosCercanos({
          lat: -12.05,
          lng: -77.05,
          radioMetros: 200,
        })
      ).length,
    ).toBe(1);
  });

  it("nunca devuelve focos de vivienda, aunque estén muy cerca", async () => {
    const casa = fixtureFoco({
      espacio: "casa",
      lat: desplazarLat(-12.05, 5),
    });
    memoriaFocos.push(casa);

    const resultado = await listarFocosPublicosCercanos({
      lat: -12.05,
      lng: -77.05,
      radioMetros: 200,
    });

    expect(resultado).toEqual([]);
  });

  it("excluye focos resueltos o descartados", async () => {
    const resuelto = fixtureFoco({
      estado: "resuelto",
      lat: desplazarLat(-12.05, 50),
    });
    const descartado = fixtureFoco({
      estado: "descartado",
      lat: desplazarLat(-12.05, 50),
    });
    memoriaFocos.push(resuelto, descartado);

    const resultado = await listarFocosPublicosCercanos({
      lat: -12.05,
      lng: -77.05,
      radioMetros: 200,
    });

    expect(resultado).toEqual([]);
  });
});
