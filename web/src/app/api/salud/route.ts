import { NextResponse, connection } from "next/server";
import { getConfig } from "@/server/config";
import { getSupabase } from "@/lib/supabase";
import { pingGemini } from "@/server/ia/gemini";
import { ok } from "@/lib/api";

export async function GET() {
  // Con cacheComponents, un GET sin datos de runtime se prerenderiza en
  // build. /api/salud debe reflejar el estado real en cada visita.
  await connection();

  const cfg = getConfig();
  let supabaseOk = false;

  if (cfg.supabaseListo) {
    try {
      const sb = getSupabase();
      if (sb) {
        const { error } = await sb.from("focos").select("id").limit(1);
        if (!error) {
          supabaseOk = true;
        } else {
          // Conexión válida aunque la tabla aún no exista
          supabaseOk = !/Invalid API key|Failed to fetch|ENOTFOUND|JWT/i.test(
            error.message,
          );
        }
      }
    } catch {
      supabaseOk = false;
    }
  }

  let geminiOk = false;
  if (cfg.geminiListo) {
    geminiOk = await pingGemini();
  }

  return NextResponse.json(
    ok({
      app: "barrio-sin-dengue",
      supabase: { configurado: cfg.supabaseListo, responde: supabaseOk },
      gemini: {
        configurado: cfg.geminiListo,
        responde: geminiOk,
        modelo_primario: cfg.GEMMA_MODEL || cfg.GEMINI_MODEL,
        modelo_respaldo: cfg.GEMINI_MODEL,
      },
      persistencia: cfg.supabaseListo ? "supabase" : "memoria",
      fecha_corte_casos: cfg.NEXT_PUBLIC_FECHA_CORTE_CASOS,
    }),
  );
}
