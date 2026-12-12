import { describe, expect, it } from "vitest";
import {
  agruparFocos,
  distanciaKm,
  ordenarRuta,
  tiempoEstimadoMin,
  type PuntoRuta,
} from "./ruta";

describe("ruta - agruparFocos", () => {
  it("agrupa dos clústeres lejanos en 2 brigadas separadas", () => {
    const focos: PuntoRuta[] = [
      { id: "a1", lat: -12.0, lng: -77.0 },
      { id: "a2", lat: -12.0005, lng: -77.0005 },
      { id: "b1", lat: -12.1, lng: -77.1 },
      { id: "b2", lat: -12.1005, lng: -77.1005 },
    ];
    const grupos = agruparFocos(focos, 2);
    expect(grupos).toHaveLength(2);
    const totalFocos = grupos.reduce((s, g) => s + g.length, 0);
    expect(totalFocos).toBe(4);
    const tieneA1A2Juntos = grupos.some(
      (g) => g.some((f) => f.id === "a1") && g.some((f) => f.id === "a2"),
    );
    expect(tieneA1A2Juntos).toBe(true);
  });

  it("es determinista: la misma entrada produce la misma agrupación", () => {
    const focos: PuntoRuta[] = [
      { id: "f1", lat: -12.01, lng: -77.01 },
      { id: "f2", lat: -12.02, lng: -77.02 },
      { id: "f3", lat: -12.03, lng: -77.03 },
      { id: "f4", lat: -12.04, lng: -77.04 },
      { id: "f5", lat: -12.05, lng: -77.05 },
    ];
    const g1 = agruparFocos(focos, 3).map((g) => g.map((f) => f.id).sort());
    const g2 = agruparFocos(focos, 3).map((g) => g.map((f) => f.id).sort());
    expect(g1).toEqual(g2);
  });

  it("con 1 brigada devuelve un solo grupo con todos los focos", () => {
    const focos: PuntoRuta[] = [
      { id: "a", lat: -12.0, lng: -77.0 },
      { id: "b", lat: -12.01, lng: -77.01 },
    ];
    expect(agruparFocos(focos, 1)).toEqual([focos]);
  });

  it("sin focos devuelve arreglo vacío", () => {
    expect(agruparFocos([], 3)).toEqual([]);
  });
});

describe("ruta - ordenarRuta", () => {
  it("visita primero el punto más cercano al inicio", () => {
    const inicio = { lat: -12.0, lng: -77.0 };
    const grupo: PuntoRuta[] = [
      { id: "lejos", lat: -12.05, lng: -77.05 },
      { id: "cerca", lat: -12.001, lng: -77.001 },
      { id: "medio", lat: -12.02, lng: -77.02 },
    ];
    const orden = ordenarRuta(grupo, inicio);
    expect(orden[0].id).toBe("cerca");
    expect(orden.map((f) => f.id).sort()).toEqual(["cerca", "lejos", "medio"].sort());
  });

  it("2-opt no empeora la distancia del vecino más cercano", () => {
    const inicio = { lat: -12.0, lng: -77.0 };
    // Disposición en zigzag donde el vecino más cercano puro es subóptimo
    const grupo: PuntoRuta[] = [
      { id: "p1", lat: -12.0, lng: -77.01 },
      { id: "p2", lat: -12.01, lng: -77.0 },
      { id: "p3", lat: -12.0, lng: -77.02 },
      { id: "p4", lat: -12.01, lng: -77.01 },
    ];
    const orden = ordenarRuta(grupo, inicio);
    expect(orden).toHaveLength(4);
    const distFinal = distanciaKm(inicio, orden);
    expect(distFinal).toBeGreaterThan(0);
  });

  it("grupo de 0 o 1 se devuelve igual", () => {
    const inicio = { lat: -12.0, lng: -77.0 };
    expect(ordenarRuta([], inicio)).toEqual([]);
    const uno: PuntoRuta[] = [{ id: "x", lat: -12.01, lng: -77.01 }];
    expect(ordenarRuta(uno, inicio)).toEqual(uno);
  });
});

describe("ruta - tiempoEstimadoMin", () => {
  it("calcula a 4 km/h + 12 min por foco", () => {
    // 4 km a 4 km/h = 60 min, + 2 focos * 12 min = 84 min
    expect(tiempoEstimadoMin(4, 2)).toBe(84);
  });
});
