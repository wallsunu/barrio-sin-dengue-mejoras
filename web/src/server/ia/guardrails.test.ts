import { describe, expect, it } from "vitest";
import { aplicarGuardrails } from "./guardrails";
import type { Analisis } from "@/lib/tipos";

function analisisBase(overrides: Partial<Analisis> = {}): Analisis {
  return {
    es_valida: true,
    motivo_rechazo: null,
    estado_recipiente: "con_agua_limpia_o_estancada",
    agua_visible: "si",
    senales_visuales: [],
    posible_organismo_visible: "no_se_puede_determinar",
    tiene_tapa: "no",
    tipo_recipiente: "tanque_cisterna",
    nivel_confianza: "alta",
    nivel_riesgo: "alto",
    recomendacion_inmediata: "Escobilla, lava y tapa el tanque.",
    accion_recomendada: "escobillar_lavar_y_tapar",
    explicacion: "Se ve un tanque sin tapa con agua acumulada.",
    confianza_ia: 0.9,
    origen_analisis: "ia",
    ...overrides,
  };
}

describe("guardrails", () => {
  it("no toca un análisis seguro", () => {
    const base = analisisBase();
    const { analisis, violado } = aplicarGuardrails(base);
    expect(violado).toBe(false);
    expect(analisis).toEqual(base);
  });

  it("bloquea certezas absolutas de diagnóstico", () => {
    const base = analisisBase({
      explicacion: "Esto confirma que tienes dengue por las larvas confirmadas.",
    });
    const { analisis, violado } = aplicarGuardrails(base);
    expect(violado).toBe(true);
    expect(analisis.explicacion).not.toMatch(/dengue\s+confirmad|tienes?\s+dengue|larvas?\s+confirmad/i);
    expect(analisis.nivel_confianza).toBe("baja");
  });

  it("bloquea consejos peligrosos: lejía en agua de consumo", () => {
    const base = analisisBase({
      recomendacion_inmediata: "Agrega lejía al agua antes de tomarla.",
    });
    const { analisis, violado } = aplicarGuardrails(base);
    expect(violado).toBe(true);
    expect(analisis.recomendacion_inmediata).not.toMatch(/lej[íi]a/i);
  });

  it("bloquea quemar llantas y autodosificar larvicida", () => {
    const quemar = aplicarGuardrails(
      analisisBase({ explicacion: "Puedes quemar las llantas para eliminarlas." }),
    );
    expect(quemar.violado).toBe(true);

    const larvicida = aplicarGuardrails(
      analisisBase({ recomendacion_inmediata: "Aplica tú mismo larvicida en el tanque." }),
    );
    expect(larvicida.violado).toBe(true);
  });

  it("bloquea ingresar a un predio ajeno o presentar la fumigación como solución principal", () => {
    const predio = aplicarGuardrails(
      analisisBase({ explicacion: "Debes ingresar a la casa del vecino para revisar." }),
    );
    expect(predio.violado).toBe(true);

    const fumigacion = aplicarGuardrails(
      analisisBase({ recomendacion_inmediata: "La fumigación es la solución principal." }),
    );
    expect(fumigacion.violado).toBe(true);
  });

  it("al activarse, el semáforo visible queda en ámbar sin importar el riesgo", () => {
    const { analisis } = aplicarGuardrails(
      analisisBase({
        nivel_riesgo: "bajo",
        explicacion: "Tienes dengue confirmado por esta foto.",
      }),
    );
    expect(analisis.nivel_confianza).toBe("baja");
  });
});
