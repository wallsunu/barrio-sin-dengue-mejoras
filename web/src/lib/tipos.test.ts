import { describe, expect, it } from "vitest";
import { transicionValida } from "./tipos";

describe("transicionValida (Panel de Autoridad v2)", () => {
  it("permite el flujo lineal completo", () => {
    expect(transicionValida("pendiente", "en_revision")).toBe(true);
    expect(transicionValida("en_revision", "en_intervencion")).toBe(true);
    expect(transicionValida("en_intervencion", "resuelto")).toBe(true);
  });

  it("permite derivar o descartar desde cualquier estado no terminal", () => {
    expect(transicionValida("pendiente", "derivado")).toBe(true);
    expect(transicionValida("en_revision", "derivado")).toBe(true);
    expect(transicionValida("en_intervencion", "descartado")).toBe(true);
  });

  it("rechaza saltarse pasos del flujo lineal", () => {
    expect(transicionValida("pendiente", "en_intervencion")).toBe(false);
    expect(transicionValida("pendiente", "resuelto")).toBe(false);
    expect(transicionValida("en_revision", "resuelto")).toBe(false);
  });

  it("no permite reabrir estados terminales", () => {
    expect(transicionValida("resuelto", "en_intervencion")).toBe(false);
    expect(transicionValida("derivado", "pendiente")).toBe(false);
    expect(transicionValida("descartado", "pendiente")).toBe(false);
  });
});
