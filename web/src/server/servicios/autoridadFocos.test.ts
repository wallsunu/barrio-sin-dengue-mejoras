import { randomUUID } from "crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { listarFocosAutoridad } from "./autoridadFocos";
import { memoriaFocos, memoriaRechazos, type FocoRow } from "@/server/repositorios/memoria";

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

describe("listarFocosAutoridad (Panel de Autoridad v2)", () => {
  beforeEach(() => {
    memoriaFocos.length = 0;
    memoriaRechazos.length = 0;
  });

  it("excluye los focos de vivienda (espacio='casa') del listado", async () => {
    const publico = fixtureFoco({ espacio: "publico" });
    const casa = fixtureFoco({ espacio: "casa" });
    // Relleno "descartado" para superar el umbral de siembra de demo (ver
    // nota en los tests de KPIs más abajo).
    memoriaFocos.push(
      publico,
      casa,
      fixtureFoco({ estado: "descartado" }),
      fixtureFoco({ estado: "descartado" }),
      fixtureFoco({ estado: "descartado" }),
      fixtureFoco({ estado: "descartado" }),
    );

    const data = await listarFocosAutoridad({ ubigeo: "150132" });

    expect(data.focos.some((f) => f.id === casa.id)).toBe(false);
    expect(data.focos.some((f) => f.id === publico.id)).toBe(true);
    expect(data.focos.every((f) => f.es_vivienda === false)).toBe(true);
  });

  it("calcula los KPIs de prioridad alta pendiente, en intervención y resueltos/derivados", async () => {
    memoriaFocos.push(
      fixtureFoco({ estado: "pendiente", semaforo: "alta" }),
      fixtureFoco({ estado: "pendiente", semaforo: "baja" }),
      fixtureFoco({ estado: "en_intervencion" }),
      fixtureFoco({ estado: "resuelto" }),
      fixtureFoco({ estado: "derivado", motivo_derivacion: "no_corresponde" }),
      // Relleno "descartado" para superar el umbral de siembra de datos de
      // demo (asegurarSemillasAutoridad siembra si hay menos de 6 focos).
      fixtureFoco({ estado: "descartado" }),
    );
    memoriaRechazos.push({
      dispositivo_id: "x",
      motivo: "borrosa",
      foto_hash: null,
      creado_en: new Date().toISOString(),
    });

    const data = await listarFocosAutoridad({ ubigeo: "150132" });

    expect(data.kpi.prioridad_alta_pendientes).toBe(1);
    expect(data.kpi.en_intervencion).toBe(1);
    expect(data.kpi.resueltos_derivados).toBe(2);
    expect(data.kpi.ruido_filtrado_ia).toBe(1);
  });

  it("respeta el override de prioridad_ajustada al ordenar y en el KPI", async () => {
    const ajustado = fixtureFoco({
      estado: "pendiente",
      semaforo: "baja",
      prioridad_ajustada: "alta",
    });
    // Relleno "descartado" para superar el umbral de siembra de demo (ver
    // nota en el test anterior).
    memoriaFocos.push(
      ajustado,
      fixtureFoco({ estado: "descartado" }),
      fixtureFoco({ estado: "descartado" }),
      fixtureFoco({ estado: "descartado" }),
      fixtureFoco({ estado: "descartado" }),
      fixtureFoco({ estado: "descartado" }),
    );

    const data = await listarFocosAutoridad({ ubigeo: "150132" });

    expect(data.focos[0].prioridad_etiqueta).toBe("alta");
    expect(data.kpi.prioridad_alta_pendientes).toBe(1);
  });

  it("soporta \"todos los distritos\" sin ubigeo", async () => {
    memoriaFocos.push(
      fixtureFoco({ ubigeo: "150132", distrito: "SAN JUAN DE LURIGANCHO" }),
      fixtureFoco({ ubigeo: "150140", distrito: "PUENTE PIEDRA" }),
    );
    const data = await listarFocosAutoridad({ ubigeo: "todos" });
    expect(data.focos.length).toBe(2);
  });
});
