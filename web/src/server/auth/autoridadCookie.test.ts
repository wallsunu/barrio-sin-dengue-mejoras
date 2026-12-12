import { describe, expect, it, vi, beforeEach } from "vitest";

describe("autoridadCookie", () => {
  beforeEach(() => {
    vi.resetModules();
    process.env.ANALISIS_SECRET = "secreto-de-prueba-suficientemente-largo";
    process.env.AUTORIDAD_CODIGO = "clave-123";
  });

  it("firma y verifica una cookie válida", async () => {
    const { firmarCookieAutoridad, verificarCookieAutoridad } = await import("./autoridadCookie");
    const cookie = firmarCookieAutoridad();
    expect(verificarCookieAutoridad(cookie)).toBe(true);
  });

  it("rechaza una cookie manipulada", async () => {
    const { firmarCookieAutoridad, verificarCookieAutoridad } = await import("./autoridadCookie");
    const cookie = firmarCookieAutoridad();
    expect(verificarCookieAutoridad(cookie + "x")).toBe(false);
  });

  it("rechaza valores vacíos o mal formados", async () => {
    const { verificarCookieAutoridad } = await import("./autoridadCookie");
    expect(verificarCookieAutoridad(undefined)).toBe(false);
    expect(verificarCookieAutoridad("")).toBe(false);
    expect(verificarCookieAutoridad("sin-punto")).toBe(false);
  });

  it("valida el código de acceso de forma exacta", async () => {
    const { codigoValido } = await import("./autoridadCookie");
    expect(codigoValido("clave-123")).toBe(true);
    expect(codigoValido("otra")).toBe(false);
  });

  it("codigoValido es false si no hay AUTORIDAD_CODIGO configurado", async () => {
    delete process.env.AUTORIDAD_CODIGO;
    const { codigoValido } = await import("./autoridadCookie");
    expect(codigoValido("cualquiera")).toBe(false);
  });
});
