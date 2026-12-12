import { describe, expect, it } from "vitest";
import {
  PESOS,
  UMBRALES_SEMAFORO,
  calcularPrioridad,
  combinarSemaforos,
  semaforoDePrioridad,
  semaforoMatriz,
} from "./prioridad";

describe("prioridad", () => {
  it("los pesos suman 1", () => {
    const suma = PESOS.ia + PESOS.vecinos + PESOS.incidencia + PESOS.recencia;
    expect(suma).toBeCloseTo(1, 5);
  });

  it("aplica umbrales del semáforo", () => {
    expect(semaforoDePrioridad(UMBRALES_SEMAFORO.alta)).toBe("alta");
    expect(semaforoDePrioridad(UMBRALES_SEMAFORO.media)).toBe("media");
    expect(semaforoDePrioridad(0.1)).toBe("baja");
  });

  it("suma bonus por posibles larvas/pupas con tope 1", () => {
    const d = calcularPrioridad({
      analisis: {
        nivel_riesgo: "alto",
        nivel_confianza: "alta",
        posible_organismo_visible: "posibles_larvas_o_pupas",
      },
      confirmaciones: 5,
      incidenciaX100mil: 2000,
      diasDesdeUltimoReporte: 0,
    });
    expect(d.bonus_larvas).toBe(0.1);
    expect(d.prioridad).toBeLessThanOrEqual(1);
    expect(d.semaforo).toBe("alta");
  });

  describe("matriz de semáforo (riesgo × confianza)", () => {
    it("riesgo alto nunca baja de ámbar", () => {
      expect(semaforoMatriz("alto", "alta")).toBe("alta");
      expect(semaforoMatriz("alto", "media")).toBe("alta");
      expect(semaforoMatriz("alto", "baja")).toBe("media");
    });

    it("riesgo medio siempre es ámbar", () => {
      expect(semaforoMatriz("medio", "alta")).toBe("media");
      expect(semaforoMatriz("medio", "media")).toBe("media");
      expect(semaforoMatriz("medio", "baja")).toBe("media");
    });

    it("riesgo bajo nunca pasa de ámbar cuando la confianza es baja", () => {
      expect(semaforoMatriz("bajo", "alta")).toBe("baja");
      expect(semaforoMatriz("bajo", "media")).toBe("baja");
      expect(semaforoMatriz("bajo", "baja")).toBe("media");
    });
  });

  describe("combinarSemaforos", () => {
    it("la prioridad numérica puede subir el semáforo", () => {
      expect(combinarSemaforos("media", "alta")).toBe("alta");
    });

    it("la prioridad numérica nunca baja el semáforo de la matriz", () => {
      expect(combinarSemaforos("alta", "baja")).toBe("alta");
      expect(combinarSemaforos("media", "baja")).toBe("media");
    });

    it("se queda igual si coinciden", () => {
      expect(combinarSemaforos("media", "media")).toBe("media");
    });
  });

  describe("calcularPrioridad con reporte manual (sin verificación de IA)", () => {
    it("nunca es verde: la baja confianza mantiene el semáforo en ámbar o más", () => {
      const d = calcularPrioridad({
        analisis: {
          nivel_riesgo: "bajo",
          nivel_confianza: "baja",
          posible_organismo_visible: "no_se_puede_determinar",
        },
        confirmaciones: 0,
        incidenciaX100mil: 0,
        diasDesdeUltimoReporte: 10,
      });
      expect(d.semaforo).not.toBe("baja");
    });
  });
});
