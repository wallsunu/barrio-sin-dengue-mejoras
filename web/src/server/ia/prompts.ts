import "server-only";
import { readFileSync } from "fs";
import path from "path";

let cacheAnalisis: string | null = null;

/**
 * Carga el prompt desde prompts/ sin reescribirlo en código.
 * Se queda con todo desde "## Instrucción de sistema" (incluido el esquema
 * JSON y los ejemplos): el modelo necesita ver los nombres de los campos y
 * los valores permitidos, así que no se recorta el bloque ```json```.
 */
export function promptAnalisisFoto(): string {
  if (cacheAnalisis) return cacheAnalisis;
  const candidatos = [
    path.join(process.cwd(), "prompts", "analisis_foto.md"),
    path.join(process.cwd(), "..", "prompts", "analisis_foto.md"),
  ];
  for (const p of candidatos) {
    try {
      const raw = readFileSync(/*turbopackIgnore: true*/ p, "utf8");
      const marcador = "## Instrucción de sistema";
      const idx = raw.indexOf(marcador);
      cacheAnalisis = (idx === -1 ? raw : raw.slice(idx + marcador.length)).trim();
      return cacheAnalisis;
    } catch {
      /* probar siguiente */
    }
  }
  throw new Error(
    "No se encontró prompts/analisis_foto.md. Colócalo en la raíz del repo.",
  );
}
