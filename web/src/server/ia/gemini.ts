import "server-only";
import { GoogleGenAI } from "@google/genai";
import { getConfig } from "@/server/config";

let cliente: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI | null {
  const cfg = getConfig();
  if (!cfg.geminiListo || !cfg.GEMINI_API_KEY) return null;
  if (cliente) return cliente;
  cliente = new GoogleGenAI({ apiKey: cfg.GEMINI_API_KEY });
  return cliente;
}

const CACHE_PING_MS = 60_000;
let cachePing: { ok: boolean; expira: number } | null = null;

/**
 * Comprueba que el modelo configurado existe y responde, sin gastar cuota
 * en cada visita a /api/salud: usa `models.get` (no genera contenido) y
 * cachea el resultado 60 s en memoria.
 */
export async function pingGemini(): Promise<boolean> {
  if (cachePing && cachePing.expira > Date.now()) return cachePing.ok;

  const ai = getGeminiClient();
  if (!ai) {
    cachePing = { ok: false, expira: Date.now() + CACHE_PING_MS };
    return false;
  }
  try {
    const cfg = getConfig();
    const modelo = cfg.GEMINI_MODEL || "gemini-3.5-flash-lite";
    await ai.models.get({ model: modelo });
    cachePing = { ok: true, expira: Date.now() + CACHE_PING_MS };
    return true;
  } catch {
    cachePing = { ok: false, expira: Date.now() + CACHE_PING_MS };
    return false;
  }
}
